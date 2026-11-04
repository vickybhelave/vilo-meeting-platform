import path from 'path';
import fs from 'fs';
import AppRelease, { inMemoryAppReleases, DEFAULT_APP_RELEASES } from '../models/AppRelease.js';
import { getDbStatus } from '../config/db.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

/**
 * Initialize / seed default releases in MongoDB if empty
 */
export const ensureDefaultAppReleasesSeeded = async () => {
  const { connected } = getDbStatus();
  if (!connected) return;

  try {
    const count = await AppRelease.countDocuments();
    if (count === 0) {
      await AppRelease.insertMany(DEFAULT_APP_RELEASES);
      logger.info('[App Releases] Default platform releases seeded into MongoDB.');
    }
  } catch (err) {
    logger.warn(`[App Releases] Seeding notice: ${err.message}`);
  }
};

/**
 * @desc    Get latest application releases across all platforms
 * @route   GET /api/downloads/latest
 * @access  Public
 */
export const getLatestAppReleases = async (req, res, next) => {
  try {
    let releases = [];
    const { connected } = getDbStatus();

    if (connected) {
      releases = await AppRelease.find({ isPublished: true }).sort({ platform: 1, releaseDate: -1 }).lean();
    }

    if (!releases || releases.length === 0) {
      releases = inMemoryAppReleases.filter((r) => r.isPublished);
    }

    return successResponse(res, 'Latest application releases retrieved', { releases });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get metadata for a specific platform release
 * @route   GET /api/downloads/:platform
 * @access  Public
 */
export const getPlatformRelease = async (req, res, next) => {
  try {
    const platform = (req.params.platform || '').toLowerCase().trim();
    if (!['windows', 'android', 'ios'].includes(platform)) {
      return errorResponse(res, 'Invalid platform specified. Must be windows, android, or ios.', 400);
    }

    let release = null;
    const { connected } = getDbStatus();

    if (connected) {
      release = await AppRelease.findOne({ platform, isPublished: true }).sort({ releaseDate: -1 }).lean();
    }

    if (!release) {
      release = inMemoryAppReleases.find((r) => r.platform === platform && r.isPublished);
    }

    if (!release) {
      return errorResponse(res, `No active release found for ${platform}`, 404);
    }

    return successResponse(res, `${platform} release metadata retrieved`, { release });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Stream downloadable installer file for platform
 * @route   GET /api/downloads/:platform/file
 * @access  Public
 */
export const streamPlatformInstallerFile = async (req, res, next) => {
  try {
    const platform = (req.params.platform || '').toLowerCase().trim();
    if (!['windows', 'android'].includes(platform)) {
      if (platform === 'ios') {
        return res.redirect('/download/ios');
      }
      return errorResponse(res, 'Direct installer download only supported for Windows and Android', 400);
    }

    let release = null;
    const { connected } = getDbStatus();

    if (connected) {
      release = await AppRelease.findOne({ platform, isPublished: true }).sort({ releaseDate: -1 });
    }

    if (!release) {
      release = inMemoryAppReleases.find((r) => r.platform === platform && r.isPublished);
    }

    const fileName = release?.fileName || (platform === 'windows' ? 'vilo-setup-1.2.0.exe' : 'vilo-app-1.2.0.apk');

    // Locate physical file on disk
    const candidatePaths = [
      path.resolve(`./dist-electron/${fileName}`),
      path.resolve(`./public/downloads/${fileName}`),
      path.resolve(`./frontend/public/downloads/${fileName}`),
      path.resolve(`./dist/downloads/${fileName}`),
    ];

    let resolvedPath = candidatePaths.find((p) => fs.existsSync(p));

    if (!resolvedPath) {
      // Re-generate if missing
      const { buildWindowsInstallerExe, buildAndroidApk } = await import('../utils/packageInstallers.js');
      const targetDir = path.resolve('./public/downloads');
      const targetPath = path.join(targetDir, fileName);

      if (platform === 'windows') {
        buildWindowsInstallerExe(targetPath, release?.version || '1.2.0');
      } else {
        buildAndroidApk(targetPath, release?.version || '1.2.0');
      }

      if (fs.existsSync(targetPath)) {
        resolvedPath = targetPath;
      }
    }

    if (!resolvedPath || !fs.existsSync(resolvedPath)) {
      return errorResponse(res, `Installer file not found on server for ${platform}. Please try again later.`, 404);
    }

    // Increment download count
    if (connected && release && release._id) {
      await AppRelease.findByIdAndUpdate(release._id, { $inc: { downloadCount: 1 } });
    } else if (release) {
      release.downloadCount = (release.downloadCount || 0) + 1;
    }

    const stat = fs.statSync(resolvedPath);
    const mimeType =
      platform === 'windows'
        ? 'application/vnd.microsoft.portable-executable'
        : 'application/vnd.android.package-archive';

    res.writeHead(200, {
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Type': mimeType,
      'Content-Length': stat.size,
      'Cache-Control': 'public, max-age=3600',
    });

    const readStream = fs.createReadStream(resolvedPath);
    readStream.pipe(res);
  } catch (error) {
    logger.error(`[Download Controller] Error streaming installer: ${error.message}`);
    next(error);
  }
};

