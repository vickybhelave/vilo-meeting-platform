import Poll, { inMemoryPolls } from '../models/Poll.js';
import { getDbStatus } from '../config/db.js';
import { logger } from '../utils/logger.js';

/**
 * Generate a unique ID for polls and options
 */
export const generatePollId = () => {
  return `poll_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
};

export const generateOptionId = (index) => {
  return `opt_${index + 1}_${Math.random().toString(36).substring(2, 6)}`;
};

/**
 * Helper to compute vote statistics and format poll for client
 */
export const formatPollForClient = (pollDoc, currentUserId = null, isHostOrCoHost = false) => {
  if (!pollDoc) return null;
  const poll = pollDoc.toObject ? pollDoc.toObject() : { ...pollDoc };

  const votes = Array.isArray(poll.votes) ? poll.votes : [];
  const totalVoters = poll.totalVoters !== undefined ? poll.totalVoters : votes.length;

  // Recalculate option vote counts accurately from votes array
  const optionCounts = {};
  (poll.options || []).forEach((opt) => {
    optionCounts[opt.id] = 0;
  });

  votes.forEach((vote) => {
    if (Array.isArray(vote.optionIds)) {
      vote.optionIds.forEach((optId) => {
        if (optionCounts[optId] !== undefined) {
          optionCounts[optId] += 1;
        }
      });
    }
  });

  const totalVotesCast = Object.values(optionCounts).reduce((a, b) => a + b, 0);

  // Check if current user has voted
  let userVote = null;
  if (currentUserId) {
    const existing = votes.find((v) => v.voterId === currentUserId);
    if (existing) {
      userVote = {
        optionIds: existing.optionIds,
        votedAt: existing.votedAt,
      };
    }
  }

  // Format options with counts & percentages
  const options = (poll.options || []).map((opt) => {
    const count = optionCounts[opt.id] || 0;
    // In multiple choice polls, percentage is typically calculated out of total voters
    const percentage = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
    return {
      id: opt.id,
      text: opt.text,
      voteCount: count,
      percentage,
    };
  });

  // Check if results should be visible to participant:
  // Visible if:
  // 1. Participant is Host / Co-Host
  // 2. Poll is closed
  // 3. showResultsLive is true
  const canViewResults = isHostOrCoHost || poll.status === 'closed' || poll.showResultsLive;

  // Mask individual vote identities if anonymous and not host
  let safeVotes = [];
  if (isHostOrCoHost && !poll.isAnonymous) {
    safeVotes = votes.map((v) => ({
      voterId: v.voterId,
      voterName: v.voterName,
      optionIds: v.optionIds,
      votedAt: v.votedAt,
    }));
  } else if (poll.isAnonymous) {
    // Completely anonymous: no identities revealed
    safeVotes = [];
  } else {
    // Non-anonymous, regular participant: only show sanitized list if needed
    safeVotes = votes.map((v) => ({
      voterName: v.voterName,
      optionIds: v.optionIds,
    }));
  }

  // Check if poll has expired
  const isExpired = Boolean(poll.expiresAt && new Date(poll.expiresAt).getTime() <= Date.now());
  const effectiveStatus = poll.status === 'active' && isExpired ? 'closed' : (poll.status || 'active');

  // Calculate remaining seconds if active and duration set
  let remainingSeconds = null;
  if (poll.status === 'active' && poll.expiresAt) {
    const diff = Math.floor((new Date(poll.expiresAt).getTime() - Date.now()) / 1000);
    remainingSeconds = Math.max(0, diff);
  } else if (effectiveStatus === 'closed' && poll.expiresAt) {
    remainingSeconds = 0;
  }

  return {
    pollId: poll.pollId,
    meetingId: poll.meetingId,
    question: poll.question,
    options: canViewResults
      ? options
      : options.map((opt) => ({ id: opt.id, text: opt.text, voteCount: 0, percentage: 0 })),
    type: poll.type || 'single',
    isAnonymous: Boolean(poll.isAnonymous),
    showResultsLive: Boolean(poll.showResultsLive),
    allowChangeVote: Boolean(poll.allowChangeVote),
    closingMode: poll.closingMode || 'manual',
    durationMinutes: poll.durationMinutes !== undefined ? poll.durationMinutes : null,
    expiresAt: poll.expiresAt || null,
    remainingSeconds,
    isExpired,
    status: effectiveStatus,
    createdBy: poll.createdBy,
    closedBy: poll.closedBy || null,
    totalVoters,
    totalVotesCast,
    hasVoted: Boolean(userVote),
    userVote,
    canViewResults,
    closedAt: poll.closedAt || null,
    createdAt: poll.createdAt || new Date(),
    updatedAt: poll.updatedAt || new Date(),
    votes: safeVotes,
  };
};

/**
 * Automatically expire and close polls whose deadline has passed
 */
export const checkAndExpirePolls = async (meetingId = null) => {
  const now = new Date();
  const { connected } = getDbStatus();
  const expiredPolls = [];

  // In-memory check
  for (const poll of inMemoryPolls) {
    if (poll.status === 'active' && poll.expiresAt && new Date(poll.expiresAt) <= now) {
      if (!meetingId || poll.meetingId === meetingId) {
        poll.status = 'closed';
        poll.closedAt = poll.expiresAt || now;
        poll.closedBy = {
          userId: 'system',
          name: 'System (Timer Expired)',
          role: 'SYSTEM',
        };
        poll.updatedAt = now;
        expiredPolls.push(poll);
      }
    }
  }

  // MongoDB check
  if (connected) {
    try {
      const query = {
        status: 'active',
        expiresAt: { $ne: null, $lte: now },
      };
      if (meetingId) {
        query.meetingId = meetingId;
      }
      const dbExpired = await Poll.find(query);
      for (const p of dbExpired) {
        p.status = 'closed';
        p.closedAt = p.expiresAt || now;
        p.closedBy = {
          userId: 'system',
          name: 'System (Timer Expired)',
          role: 'SYSTEM',
        };
        p.updatedAt = now;
        await p.save();
        if (!expiredPolls.some((ep) => ep.pollId === p.pollId)) {
          expiredPolls.push(p.toObject());
        }
      }
    } catch (err) {
      logger.warn('[Poll Service] Error checking expired polls in MongoDB:', err.message);
    }
  }

  return expiredPolls.map((p) => formatPollForClient(p, null, true));
};

/**
 * 1. Create a new Poll
 */
export const createPoll = async ({
  meetingId,
  question,
  options,
  type = 'single',
  isAnonymous = false,
  showResultsLive = true,
  allowChangeVote = false,
  closingMode = 'manual',
  durationMinutes = null,
  status = 'active',
  createdBy,
}) => {
  if (!meetingId) {
    throw new Error('meetingId is required to create a poll');
  }
  if (!question || !question.trim()) {
    throw new Error('Poll question cannot be empty');
  }
  if (!Array.isArray(options) || options.length < 2 || options.length > 10) {
    throw new Error('A poll must have between 2 and 10 options');
  }

  const validOptions = options
    .map((opt, idx) => {
      const text = typeof opt === 'string' ? opt.trim() : (opt.text || '').trim();
      const id = typeof opt === 'object' && opt.id ? opt.id : generateOptionId(idx);
      return { id, text, voteCount: 0 };
    })
    .filter((opt) => opt.text.length > 0);

  if (validOptions.length < 2) {
    throw new Error('At least 2 non-empty options are required');
  }

  let calculatedExpiresAt = null;
  const numDuration = Number(durationMinutes);
  const isDurationMode = closingMode === 'duration' && !isNaN(numDuration) && numDuration > 0;

  if (isDurationMode && status === 'active') {
    calculatedExpiresAt = new Date(Date.now() + numDuration * 60 * 1000);
  }

  const pollId = generatePollId();
  const pollData = {
    pollId,
    meetingId: String(meetingId).trim(),
    question: question.trim(),
    options: validOptions,
    type: type === 'multiple' ? 'multiple' : 'single',
    isAnonymous: Boolean(isAnonymous),
    showResultsLive: Boolean(showResultsLive),
    allowChangeVote: Boolean(allowChangeVote),
    closingMode: isDurationMode ? 'duration' : 'manual',
    durationMinutes: isDurationMode ? numDuration : null,
    expiresAt: calculatedExpiresAt,
    status: ['draft', 'active', 'closed'].includes(status) ? status : 'active',
    createdBy: {
      userId: createdBy?.userId || 'host',
      name: createdBy?.name || 'Host',
      email: createdBy?.email || '',
      role: createdBy?.role || 'HOST',
    },
    votes: [],
    totalVoters: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const { connected } = getDbStatus();
  if (connected) {
    try {
      const created = await Poll.create(pollData);
      // Keep memory cache updated
      inMemoryPolls.push(created.toObject());
      return formatPollForClient(created, createdBy?.userId, true);
    } catch (err) {
      logger.error('Failed to create poll in MongoDB, falling back to memory:', err.message);
    }
  }

  inMemoryPolls.push(pollData);
  return formatPollForClient(pollData, createdBy?.userId, true);
};

/**
 * 2. Get All Polls for a meeting
 */
export const getPollsForMeeting = async (meetingId, currentUserId = null, isHostOrCoHost = false) => {
  if (!meetingId) return [];
  const targetMeetingId = String(meetingId).trim();
  const alternateId = targetMeetingId.startsWith('meet-')
    ? targetMeetingId.slice(5)
    : `meet-${targetMeetingId}`;

  // Automatically check & expire overdue polls before fetching
  try {
    await checkAndExpirePolls(targetMeetingId);
  } catch (err) {
    logger.warn('[Poll Service] Expire check warning:', err.message);
  }

  const { connected } = getDbStatus();
  let rawPolls = [];

  if (connected) {
    try {
      rawPolls = await Poll.find({
        $or: [{ meetingId: targetMeetingId }, { meetingId: alternateId }],
      })
        .sort({ createdAt: -1 })
        .lean();
    } catch (err) {
      logger.error('Failed to fetch polls from MongoDB:', err.message);
      rawPolls = inMemoryPolls.filter(
        (p) => p.meetingId === targetMeetingId || p.meetingId === alternateId
      );
    }
  } else {
    rawPolls = inMemoryPolls
      .filter((p) => p.meetingId === targetMeetingId || p.meetingId === alternateId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return rawPolls.map((poll) => formatPollForClient(poll, currentUserId, isHostOrCoHost));
};

/**
 * 3. Find Poll by ID
 */
export const findPollById = async (pollId, meetingId = null) => {
  const { connected } = getDbStatus();
  if (connected) {
    try {
      const poll = await Poll.findOne({ pollId });
      if (poll) return poll;
    } catch (err) {
      logger.warn('Failed to find poll in MongoDB:', err.message);
    }
  }

  return inMemoryPolls.find((p) => p.pollId === pollId);
};

/**
 * 4. Cast a Vote
 */
export const castVote = async ({
  meetingId,
  pollId,
  voterId,
  voterName = 'Participant',
  voterEmail = '',
  optionIds = [],
}) => {
  if (!pollId) throw new Error('pollId is required');
  if (!voterId) throw new Error('voterId is required');
  if (!Array.isArray(optionIds) || optionIds.length === 0) {
    throw new Error('Please select at least one option to vote');
  }

  const { connected } = getDbStatus();
  let poll = null;

  if (connected) {
    poll = await Poll.findOne({ pollId });
  }
  if (!poll) {
    poll = inMemoryPolls.find((p) => p.pollId === pollId);
  }

  if (!poll) {
    throw new Error('Poll not found');
  }

  // Deadline check: If deadline passed, auto-close the poll!
  if (poll.status === 'active' && poll.expiresAt && new Date() >= new Date(poll.expiresAt)) {
    poll.status = 'closed';
    poll.closedAt = poll.expiresAt || new Date();
    poll.updatedAt = new Date();
    if (connected && typeof poll.save === 'function') {
      await poll.save();
      const memIdx = inMemoryPolls.findIndex((p) => p.pollId === pollId);
      if (memIdx !== -1) inMemoryPolls[memIdx] = poll.toObject();
    }
    throw new Error('This poll duration has expired and voting is now closed');
  }

  if (poll.status !== 'active') {
    throw new Error('This poll is closed and no longer accepting votes');
  }

  // Validate option IDs
  const validOptionIds = new Set((poll.options || []).map((o) => o.id));
  const chosenValidIds = optionIds.filter((id) => validOptionIds.has(id));

  if (chosenValidIds.length === 0) {
    throw new Error('Selected option(s) are invalid');
  }

  if (poll.type === 'single' && chosenValidIds.length > 1) {
    throw new Error('This is a single-choice poll. Only one option can be selected');
  }

  const votesList = poll.votes || [];
  const existingVoteIndex = votesList.findIndex((v) => v.voterId === voterId);

  if (existingVoteIndex !== -1) {
    // User has already voted
    if (!poll.allowChangeVote) {
      throw new Error('You have already voted in this poll and changing votes is not permitted');
    }
    // Update existing vote
    votesList[existingVoteIndex] = {
      voterId,
      voterName: voterName || 'Participant',
      voterEmail: voterEmail || '',
      optionIds: chosenValidIds,
      votedAt: new Date(),
    };
  } else {
    // New vote
    votesList.push({
      voterId,
      voterName: voterName || 'Participant',
      voterEmail: voterEmail || '',
      optionIds: chosenValidIds,
      votedAt: new Date(),
    });
  }

  // Recalculate vote counts on each option
  const counts = {};
  poll.options.forEach((opt) => {
    counts[opt.id] = 0;
  });

  votesList.forEach((vote) => {
    vote.optionIds.forEach((id) => {
      if (counts[id] !== undefined) {
        counts[id] += 1;
      }
    });
  });

  poll.options.forEach((opt) => {
    opt.voteCount = counts[opt.id] || 0;
  });

  poll.totalVoters = votesList.length;
  poll.votes = votesList;
  // Submitting a vote MUST keep the poll open and active!
  poll.status = 'active';
  poll.updatedAt = new Date();

  if (connected && typeof poll.save === 'function') {
    await poll.save();
    // Update in-memory copy
    const memIdx = inMemoryPolls.findIndex((p) => p.pollId === pollId);
    if (memIdx !== -1) {
      inMemoryPolls[memIdx] = poll.toObject();
    } else {
      inMemoryPolls.push(poll.toObject());
    }
  }

  return {
    // Broadcast poll: currentUserId = null so no personal voting state is leaked to other participants!
    poll: formatPollForClient(poll, null, false),
    // Voter's own personal poll confirmation:
    voterPoll: formatPollForClient(poll, voterId, false),
    // Host view with vote details:
    updatedPollForHost: formatPollForClient(poll, voterId, true),
    voterId,
    optionIds: chosenValidIds,
  };
};

/**
 * 5. Update Poll Status (launch, close)
 */
export const updatePollStatus = async ({ meetingId, pollId, status, actorId, actorData = null }) => {
  if (!['draft', 'active', 'closed'].includes(status)) {
    throw new Error('Invalid status. Allowed: draft, active, closed');
  }

  const { connected } = getDbStatus();
  let poll = null;

  if (connected) {
    poll = await Poll.findOne({ pollId });
  }
  if (!poll) {
    poll = inMemoryPolls.find((p) => p.pollId === pollId);
  }

  if (!poll) {
    throw new Error('Poll not found');
  }

  // Permission check: only creator or authorized moderator can change status
  if (actorId) {
    const isCreator = poll.createdBy?.userId === actorId;
    const isMod =
      actorData?.role === 'HOST' ||
      actorData?.role === 'CO_HOST' ||
      actorData?.role === 'host' ||
      actorData?.role === 'co-host';

    if (!isCreator && !isMod) {
      throw new Error('Only the poll creator or an authorized meeting host can close or launch this poll');
    }
  }

  poll.status = status;
  if (status === 'active') {
    // If launched and duration is configured, set or refresh expiresAt from launch time!
    if (poll.closingMode === 'duration' && poll.durationMinutes > 0) {
      poll.expiresAt = new Date(Date.now() + poll.durationMinutes * 60 * 1000);
    }
  } else if (status === 'closed') {
    poll.closedAt = new Date();
    poll.closedBy = {
      userId: actorId || 'host',
      name: actorData?.name || 'Host',
      role: actorData?.role || 'HOST',
    };
  }
  poll.updatedAt = new Date();

  if (connected && typeof poll.save === 'function') {
    await poll.save();
    const memIdx = inMemoryPolls.findIndex((p) => p.pollId === pollId);
    if (memIdx !== -1) inMemoryPolls[memIdx] = poll.toObject();
  }

  return formatPollForClient(poll, actorId, true);
};

/**
 * 6. Toggle Live Results Visibility
 */
export const togglePollLiveResults = async ({ meetingId, pollId, showResultsLive, actorId }) => {
  const { connected } = getDbStatus();
  let poll = null;

  if (connected) {
    poll = await Poll.findOne({ pollId });
  }
  if (!poll) {
    poll = inMemoryPolls.find((p) => p.pollId === pollId);
  }

  if (!poll) {
    throw new Error('Poll not found');
  }

  poll.showResultsLive = Boolean(showResultsLive);
  poll.updatedAt = new Date();

  if (connected && typeof poll.save === 'function') {
    await poll.save();
    const memIdx = inMemoryPolls.findIndex((p) => p.pollId === pollId);
    if (memIdx !== -1) inMemoryPolls[memIdx] = poll.toObject();
  }

  return formatPollForClient(poll, actorId, true);
};

/**
 * 7. Delete Poll
 */
export const deletePoll = async ({ meetingId, pollId }) => {
  const { connected } = getDbStatus();

  if (connected) {
    try {
      await Poll.deleteOne({ pollId });
    } catch (err) {
      logger.error('Failed to delete poll from MongoDB:', err.message);
    }
  }

  const memIdx = inMemoryPolls.findIndex((p) => p.pollId === pollId);
  if (memIdx !== -1) {
    inMemoryPolls.splice(memIdx, 1);
  }

  return { success: true, pollId };
};
