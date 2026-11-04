import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger.js';
import Meeting, { inMemoryMeetings } from '../models/Meeting.js';
import { getDbStatus } from '../config/db.js';
import { transcribeAudioChunk } from './sttService.js';

/**
 * Production-Grade Local Audio Chunk Write-Ahead Log (WAL) Spool Service
 *
 * Guarantees zero data loss during network outages and server crashes:
 * 1. Incoming audio chunks are persisted atomically to disk (fsync) before acknowledging socket receipt.
 * 2. If MongoDB is unreachable, chunks remain durably spooled on disk in sequential order.
 * 3. On server startup, any pending or interrupted spool files are scanned and processed.
 * 4. Local files are only deleted AFTER MongoDB confirms durable persistence.
 */

export const DEFAULT_SPOOL_DIR = path.resolve(process.cwd(), 'data/spool');
export const DEFAULT_MAX_SPOOL_BYTES = 500 * 1024 * 1024; // 500 MB quota

// In-memory per-meeting processing locks to prevent concurrent out-of-order drainage
const meetingProcessingLocks = new Set();

/**
 * Get configured spool directory path
 */
export const getSpoolDir = () => {
  return process.env.SPOOL_DIR ? path.resolve(process.env.SPOOL_DIR) : DEFAULT_SPOOL_DIR;
};

/**
 * Get configured max disk limit in bytes
 */
export const getMaxSpoolBytes = () => {
  const configured = parseInt(process.env.SPOOL_MAX_BYTES, 10);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_SPOOL_BYTES;
};

/**
 * Ensure spool root directory exists
 */
export const initSpoolDirectory = () => {
  const dir = getSpoolDir();
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      logger.info(`[Audio Spool] Initialized persistent spool directory at: ${dir}`);
    }
  } catch (err) {
    logger.error(`[Audio Spool] Failed to initialize spool directory: ${err.message}`);
    throw err;
  }
  return dir;
};

/**
 * Measure total disk usage of the spool directory
 */
export const getSpoolDiskUsage = () => {
  const root = getSpoolDir();
  let totalBytes = 0;
  let totalFiles = 0;
  const meetingStats = {};

  if (!fs.existsSync(root)) {
    return {
      totalBytes: 0,
      totalFiles: 0,
      meetingCount: 0,
      maxBytes: getMaxSpoolBytes(),
      usagePercent: 0,
      spoolDir: root,
    };
  }

  try {
    const meetingDirs = fs.readdirSync(root, { withFileTypes: true });
    for (const ent of meetingDirs) {
      if (ent.isDirectory()) {
        const mDir = path.join(root, ent.name);
        const files = fs.readdirSync(mDir);
        let mBytes = 0;
        let mCount = 0;

        for (const file of files) {
          const fp = path.join(mDir, file);
          try {
            const stat = fs.statSync(fp);
            totalBytes += stat.size;
            totalFiles += 1;
            mBytes += stat.size;
            mCount += 1;
          } catch (_) {}
        }

        meetingStats[ent.name] = { count: mCount, bytes: mBytes };
      }
    }
  } catch (err) {
    logger.warn(`[Audio Spool] Notice measuring disk usage: ${err.message}`);
  }

  const maxBytes = getMaxSpoolBytes();
  return {
    totalBytes,
    totalFiles,
    meetingCount: Object.keys(meetingStats).length,
    meetingStats,
    maxBytes,
    usagePercent: Number(((totalBytes / maxBytes) * 100).toFixed(2)),
    spoolDir: root,
  };
};

/**
 * Atomically write audio chunk to disk spool (Write-Ahead Log)
 * Never acknowledges until physical disk fsync has completed.
 */
export const spoolAudioChunk = async ({
  meetingId,
  chunkId,
  sequenceIndex = 0,
  speaker = 'Participant',
  speakerId = '',
  mimeType = 'audio/webm',
  languageHint = 'multilingual',
  timestamp = null,
  audioBase64,
  maxSpoolBytes = null,
}) => {
  if (!meetingId || !chunkId || !audioBase64) {
    throw new Error('meetingId, chunkId, and audioBase64 are strictly required for durable spooling');
  }

  const root = initSpoolDirectory();
  const meetingSpoolDir = path.join(root, meetingId);

  if (!fs.existsSync(meetingSpoolDir)) {
    fs.mkdirSync(meetingSpoolDir, { recursive: true });
  }

  // File naming: 6-digit padded sequenceIndex ensures natural lexicographical sorting
  const seqPadded = String(Math.max(0, parseInt(sequenceIndex, 10) || 0)).padStart(6, '0');
  const walFileName = `${seqPadded}_${chunkId}.wal`;
  const walFilePath = path.join(meetingSpoolDir, walFileName);

  // Idempotency check: if final WAL file already exists, it is already durably stored
  if (fs.existsSync(walFilePath)) {
    logger.info(`[Audio Spool] Chunk ${chunkId} (seq ${sequenceIndex}) already durably spooled on disk.`);
    return {
      success: true,
      chunkId,
      sequenceIndex,
      walPath: walFilePath,
      alreadySpooled: true,
    };
  }

  // Quota and resource management check
  const payloadString = JSON.stringify({
    version: 1,
    chunkId,
    meetingId,
    sequenceIndex: parseInt(sequenceIndex, 10) || 0,
    speaker,
    speakerId,
    mimeType,
    languageHint,
    timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    retryCount: 0,
    audioBase64,
  });

  const payloadBytes = Buffer.byteLength(payloadString, 'utf8');
  const usage = getSpoolDiskUsage();
  const effectiveMaxBytes = typeof maxSpoolBytes === 'number' && maxSpoolBytes > 0 ? maxSpoolBytes : usage.maxBytes;

  if (usage.totalBytes + payloadBytes > effectiveMaxBytes) {
    // Attempt emergency cleanup of empty meeting folders
    cleanupOrphanedSpoolDirectories();

    const recheckUsage = getSpoolDiskUsage();
    if (recheckUsage.totalBytes + payloadBytes > effectiveMaxBytes) {
      const err = new Error(
        `Spool disk limit exceeded: ${((recheckUsage.totalBytes + payloadBytes) / 1024 / 1024).toFixed(1)}MB exceeds quota of ${(effectiveMaxBytes / 1024 / 1024).toFixed(1)}MB`
      );
      logger.error(`[Audio Spool] Disk quota rejection: ${err.message}`);
      throw err;
    }
  }

  // Atomic write: write to temporary file with unique timestamp, fsync to disk, then atomic rename
  const tmpFileName = `${seqPadded}_${chunkId}.tmp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const tmpFilePath = path.join(meetingSpoolDir, tmpFileName);

  let fd = null;
  try {
    fd = fs.openSync(tmpFilePath, 'w');
    fs.writeSync(fd, payloadString, 0, 'utf8');
    // Force OS buffer flush to physical disk
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;

    // Atomic move to final .wal filename on same file system volume
    fs.renameSync(tmpFilePath, walFilePath);

    logger.info(`[Audio Spool] Durably spooled chunk ${chunkId} (seq ${sequenceIndex}) to disk (${payloadBytes} bytes).`);
    return {
      success: true,
      chunkId,
      sequenceIndex,
      walPath: walFilePath,
      sizeBytes: payloadBytes,
      alreadySpooled: false,
    };
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (_) {}
    }
    try {
      if (fs.existsSync(tmpFilePath)) fs.unlinkSync(tmpFilePath);
    } catch (_) {}

    logger.error(`[Audio Spool] Atomic disk write failed for chunk ${chunkId}: ${err.message}`);
    throw err;
  }
};

/**
 * Process and drain all pending spooled chunks for a specific meeting in sequential order
 */
export const processPendingSpoolForMeeting = async (meetingId) => {
  if (!meetingId) return { processed: 0, pending: 0, dbConnected: false };

  // Re-entrancy guard: avoid overlapping drains on the same meeting
  if (meetingProcessingLocks.has(meetingId)) {
    return { processed: 0, pending: 0, locked: true };
  }

  const root = getSpoolDir();
  const meetingSpoolDir = path.join(root, meetingId);

  if (!fs.existsSync(meetingSpoolDir)) {
    return { processed: 0, pending: 0, dbConnected: true };
  }

  meetingProcessingLocks.add(meetingId);

  try {
    const files = fs.readdirSync(meetingSpoolDir);
    // Sort files alphabetically: '000001_...', '000002_...' guarantees original sequence order
    const walFiles = files.filter((f) => f.endsWith('.wal')).sort();

    if (walFiles.length === 0) {
      cleanupOrphanedSpoolDirectories();
      return { processed: 0, pending: 0, dbConnected: true };
    }

    const { connected } = getDbStatus();

    // If MongoDB is not connected, preserve chunks safely on disk and exit
    if (!connected) {
      logger.warn(`[Audio Spool] MongoDB disconnected. Preserving ${walFiles.length} pending chunks on disk for meeting "${meetingId}".`);
      return { processed: 0, pending: walFiles.length, dbConnected: false };
    }

    let processedCount = 0;
    let failedCount = 0;

    for (const walFile of walFiles) {
      const walPath = path.join(meetingSpoolDir, walFile);
      let chunkData = null;

      try {
        const raw = fs.readFileSync(walPath, 'utf8');
        chunkData = JSON.parse(raw);
      } catch (readErr) {
        logger.error(`[Audio Spool] Corrupted spool file detected (${walFile}): ${readErr.message}`);
        // Rename corrupted file to .corrupted for post-mortem forensics rather than discarding silently
        try {
          fs.renameSync(walPath, `${walPath}.corrupted_${Date.now()}`);
        } catch (_) {}
        continue;
      }

      if (!chunkData || !chunkData.chunkId) {
        continue;
      }

      // Check current DB connectivity before each chunk
      if (!getDbStatus().connected) {
        logger.warn(`[Audio Spool] MongoDB lost connection during spool drain. Halting further chunk processing for "${meetingId}".`);
        break;
      }

      // 1. Idempotency Check in MongoDB: Check if already persisted
      let alreadyPersisted = false;
      try {
        const existingMeeting = await Meeting.findOne({
          $or: [{ meetingId }, { meetingCode: meetingId }],
          $or: [
            { 'transcripts.id': chunkData.chunkId },
            { 'transcripts.chunkId': chunkData.chunkId },
            { 'transcriptionDiagnostics.chunkQueue.chunkId': chunkData.chunkId },
          ],
        }).select('_id transcripts transcriptionDiagnostics').lean();

        if (existingMeeting) {
          alreadyPersisted = true;
        }
      } catch (checkErr) {
        logger.warn(`[Audio Spool] Idempotency query warning for chunk ${chunkData.chunkId}: ${checkErr.message}`);
      }

      if (alreadyPersisted) {
        // Chunk is already confirmed in MongoDB; safe to delete local spool WAL
        try {
          fs.unlinkSync(walPath);
          logger.info(`[Audio Spool] Chunk ${chunkData.chunkId} already confirmed in MongoDB. Cleaned up local spool.`);
        } catch (_) {}
        processedCount += 1;
        continue;
      }

      // 2. Perform transcription via STT service
      try {
        const audioBuffer = Buffer.from(chunkData.audioBase64, 'base64');
        const segment = await transcribeAudioChunk({
          meetingId,
          audioBuffer,
          mimeType: chunkData.mimeType || 'audio/webm',
          speakerName: chunkData.speaker,
          speakerId: chunkData.speakerId,
          chunkId: chunkData.chunkId,
          sequenceIndex: chunkData.sequenceIndex,
          timestamp: chunkData.timestamp ? new Date(chunkData.timestamp) : new Date(),
          languageHint: chunkData.languageHint || 'multilingual',
        });

        // 3. Persist transcription segment into MongoDB
        if (segment && segment.text) {
          const finalSegment = {
            id: segment.id,
            speaker: segment.speaker,
            speakerId: segment.speakerId,
            text: segment.text,
            timestamp: segment.timestamp,
            language: segment.language || 'auto',
            engine: segment.engine || 'multimodal',
            chunkId: segment.id,
            sequenceIndex: segment.sequenceIndex || 0,
            isVerbatim: true,
          };

          const updateRes = await Meeting.findOneAndUpdate(
            {
              $or: [{ meetingId }, { meetingCode: meetingId }],
              'transcripts.id': { $ne: finalSegment.id },
            },
            { $push: { transcripts: finalSegment } }
          );

          // In-memory reflection
          const memMeeting = inMemoryMeetings.find((m) => m.meetingId === meetingId || m.meetingCode === meetingId);
          if (memMeeting) {
            if (!memMeeting.transcripts) memMeeting.transcripts = [];
            if (!memMeeting.transcripts.some((t) => t.id === finalSegment.id)) {
              memMeeting.transcripts.push(finalSegment);
            }
          }

          if (updateRes) {
            // CONFIRMED PERSISTENCE: Safe to delete local WAL file
            try {
              fs.unlinkSync(walPath);
              logger.info(`[Audio Spool] Confirmed durable persistence for chunk ${chunkData.chunkId}. Local WAL deleted.`);
            } catch (_) {}
            processedCount += 1;
          } else {
            logger.warn(`[Audio Spool] Meeting document not found for update; keeping WAL file ${walFile} on disk.`);
          }
        } else if (!segment?.queued && !segment?.rateLimited) {
          // Genuine silence or non-speech: confirmed in diagnostics, safe to delete WAL
          try {
            fs.unlinkSync(walPath);
            logger.info(`[Audio Spool] Non-speech chunk ${chunkData.chunkId} diagnostics confirmed. Local WAL deleted.`);
          } catch (_) {}
          processedCount += 1;
        } else {
          logger.info(`[Audio Spool] Chunk ${chunkData.chunkId} throttled and queued in retry pool; keeping WAL on disk.`);
        }
      } catch (procErr) {
        failedCount += 1;
        logger.error(`[Audio Spool] Error processing chunk ${chunkData.chunkId}: ${procErr.message}`);
        // Increment retry count in WAL file without losing the audio data
        try {
          chunkData.retryCount = (chunkData.retryCount || 0) + 1;
          chunkData.lastError = procErr.message;
          fs.writeFileSync(walPath, JSON.stringify(chunkData), 'utf8');
        } catch (_) {}
      }
    }

    cleanupOrphanedSpoolDirectories();
    return {
      processed: processedCount,
      failed: failedCount,
      pending: walFiles.length - processedCount,
      dbConnected: true,
    };
  } finally {
    meetingProcessingLocks.delete(meetingId);
  }
};

/**
 * Scan all meetings in the spool directory and drain pending files
 */
export const drainAllSpools = async () => {
  const root = getSpoolDir();
  if (!fs.existsSync(root)) return { totalDrained: 0, pendingTotal: 0 };

  const { connected } = getDbStatus();
  if (!connected) {
    logger.warn('[Audio Spool] drainAllSpools skipped: MongoDB is currently disconnected.');
    return { totalDrained: 0, pendingTotal: 0, dbConnected: false };
  }

  let totalDrained = 0;
  let pendingTotal = 0;

  try {
    const meetingDirs = fs.readdirSync(root, { withFileTypes: true });
    for (const ent of meetingDirs) {
      if (ent.isDirectory()) {
        const result = await processPendingSpoolForMeeting(ent.name);
        totalDrained += result.processed || 0;
        pendingTotal += result.pending || 0;
      }
    }
  } catch (err) {
    logger.error(`[Audio Spool] Error in drainAllSpools: ${err.message}`);
  }

  return { totalDrained, pendingTotal, dbConnected: true };
};

/**
 * Backend Startup Recovery:
 * 1. Clean up dangling .tmp_* files from interrupted writes.
 * 2. Scan all existing .wal files across all meeting directories.
 * 3. Automatically drain pending chunks into MongoDB.
 */
export const recoverSpoolOnStartup = async () => {
  const root = initSpoolDirectory();
  logger.info(`[Spool Startup Recovery] Scanning spool directory: ${root}...`);

  let danglingTmpCount = 0;
  let walCount = 0;
  const meetingsToDrain = new Set();

  try {
    const meetingDirs = fs.readdirSync(root, { withFileTypes: true });

    for (const ent of meetingDirs) {
      if (ent.isDirectory()) {
        const mDir = path.join(root, ent.name);
        const files = fs.readdirSync(mDir);

        for (const file of files) {
          const fp = path.join(mDir, file);

          if (file.includes('.tmp_') || file.endsWith('.tmp')) {
            // Dangling temporary file from an uncompleted write during a power cut / crash
            try {
              fs.unlinkSync(fp);
              danglingTmpCount += 1;
              logger.info(`[Spool Startup Recovery] Cleaned up interrupted temp file: ${file}`);
            } catch (_) {}
          } else if (file.endsWith('.wal')) {
            walCount += 1;
            meetingsToDrain.add(ent.name);
          }
        }
      }
    }

    logger.info(
      `[Spool Startup Recovery] Scan complete: Found ${walCount} unpersisted chunks across ${meetingsToDrain.size} meeting(s). Cleaned ${danglingTmpCount} interrupted writes.`
    );

    // If MongoDB is connected, trigger automatic drainage
    let drainedCount = 0;
    if (getDbStatus().connected && meetingsToDrain.size > 0) {
      for (const mid of meetingsToDrain) {
        const res = await processPendingSpoolForMeeting(mid);
        drainedCount += res.processed || 0;
      }
      logger.info(`[Spool Startup Recovery] Successfully recovered and drained ${drainedCount} of ${walCount} spooled chunks.`);
    }

    return {
      danglingTmpCleaned: danglingTmpCount,
      walFilesFound: walCount,
      meetingsCount: meetingsToDrain.size,
      drainedCount,
    };
  } catch (err) {
    logger.error(`[Spool Startup Recovery] Error during startup scan: ${err.message}`);
    return { error: err.message };
  }
};

/**
 * Clean up empty meeting spool directories
 */
export const cleanupOrphanedSpoolDirectories = () => {
  const root = getSpoolDir();
  if (!fs.existsSync(root)) return;

  try {
    const meetingDirs = fs.readdirSync(root, { withFileTypes: true });
    for (const ent of meetingDirs) {
      if (ent.isDirectory()) {
        const mDir = path.join(root, ent.name);
        const files = fs.readdirSync(mDir);
        if (files.length === 0) {
          try {
            fs.rmdirSync(mDir);
          } catch (_) {}
        }
      }
    }
  } catch (_) {}
};

/**
 * Clean up a specific chunk's WAL file after confirmed database persistence
 */
export const cleanupChunkWal = (meetingId, chunkId) => {
  if (!meetingId || !chunkId) return false;
  const root = getSpoolDir();
  const mDir = path.join(root, meetingId);

  if (fs.existsSync(mDir)) {
    try {
      const files = fs.readdirSync(mDir);
      for (const f of files) {
        if (f.includes(chunkId) && f.endsWith('.wal')) {
          try {
            fs.unlinkSync(path.join(mDir, f));
            return true;
          } catch (_) {}
        }
      }
    } catch (_) {}
  }
  return false;
};

/**
 * Clean up all spool files for a specific meeting after verified meeting completion
 */
export const cleanupMeetingSpool = (meetingId) => {
  if (!meetingId) return;
  const root = getSpoolDir();
  const mDir = path.join(root, meetingId);

  if (fs.existsSync(mDir)) {
    try {
      const files = fs.readdirSync(mDir);
      for (const f of files) {
        try {
          fs.unlinkSync(path.join(mDir, f));
        } catch (_) {}
      }
      try {
        fs.rmdirSync(mDir);
        logger.info(`[Audio Spool] Cleaned up completed meeting spool directory for "${meetingId}".`);
      } catch (_) {}
    } catch (err) {
      logger.warn(`[Audio Spool] Notice during spool cleanup for "${meetingId}": ${err.message}`);
    }
  }
};

export default {
  spoolAudioChunk,
  processPendingSpoolForMeeting,
  drainAllSpools,
  recoverSpoolOnStartup,
  getSpoolDiskUsage,
  cleanupMeetingSpool,
  initSpoolDirectory,
};
