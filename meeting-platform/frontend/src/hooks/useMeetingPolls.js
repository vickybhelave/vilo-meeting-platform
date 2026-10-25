import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getSocket } from '../services/socket.js';
import pollService from '../services/pollService.js';
import soundService from '../services/soundService.js';

export const useMeetingPolls = ({
  meetingId,
  currentUserId,
  currentUser,
  isHost = false,
}) => {
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [newPollToast, setNewPollToast] = useState(null);

  const socketRef = useRef(null);
  const meetingIdRef = useRef(meetingId);
  const currentUserIdRef = useRef(currentUserId);
  const isHostRef = useRef(isHost);

  useEffect(() => {
    meetingIdRef.current = meetingId;
  }, [meetingId]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  // Merge & enrich incoming poll with user-specific voting status
  const enrichPoll = useCallback((poll, userId) => {
    if (!poll) return null;
    const uid = userId || currentUserIdRef.current;
    
    // Check if THIS specific user has voted in this poll
    let userVote = null;
    let hasVoted = false;

    if (Array.isArray(poll.votes) && uid) {
      const found = poll.votes.find((v) => v.voterId === uid);
      if (found) {
        userVote = { optionIds: found.optionIds, votedAt: found.votedAt, voterId: found.voterId };
        hasVoted = true;
      }
    } else if (poll.userVote && (poll.userVote.voterId === uid || (!poll.userVote.voterId && poll.hasVoted && uid))) {
      userVote = poll.userVote;
      hasVoted = true;
    }

    // Auto-compute status and remaining seconds if expiresAt is set
    let status = poll.status;
    let remainingSeconds = null;
    if (status === 'active' && poll.expiresAt) {
      const diff = Math.floor((new Date(poll.expiresAt).getTime() - Date.now()) / 1000);
      remainingSeconds = Math.max(0, diff);
      if (diff <= 0) {
        status = 'closed';
      }
    }

    return {
      ...poll,
      status,
      remainingSeconds,
      hasVoted,
      userVote,
    };
  }, []);

  // Client-side 1-second interval ticker for duration countdown and auto-closure
  useEffect(() => {
    const ticker = setInterval(() => {
      const now = Date.now();
      setPolls((prev) => {
        let changed = false;
        const next = prev.map((p) => {
          if (p.status === 'active' && p.expiresAt) {
            const diff = Math.floor((new Date(p.expiresAt).getTime() - now) / 1000);
            const remaining = Math.max(0, diff);
            if (remaining !== p.remainingSeconds) {
              changed = true;
              return {
                ...p,
                remainingSeconds: remaining,
                status: remaining <= 0 ? 'closed' : p.status,
                closedAt: remaining <= 0 ? (p.expiresAt || new Date()) : p.closedAt,
              };
            }
          }
          return p;
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => clearInterval(ticker);
  }, []);

  // Fetch initial polls via REST API and request Socket sync
  const fetchInitialPolls = useCallback(async () => {
    if (!meetingId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await pollService.getPolls(meetingId, currentUserId);
      const enriched = (data || []).map((p) => enrichPoll(p, currentUserId));
      setPolls(enriched);
    } catch (err) {
      console.warn('[useMeetingPolls] Initial fetch warning:', err);
      setError(err?.message || 'Failed to load polls');
    } finally {
      setLoading(false);
    }
  }, [meetingId, currentUserId, enrichPoll]);

  useEffect(() => {
    fetchInitialPolls();
  }, [fetchInitialPolls]);

  // Set up real-time Socket.IO listeners
  useEffect(() => {
    if (!meetingId) return;
    const socket = getSocket();
    socketRef.current = socket;

    // Request initial socket polls list
    socket.emit('poll:get-all', { meetingId });

    // 1. Initial or full polls list
    const handlePollList = ({ meetingId: targetMid, polls: incomingPolls }) => {
      if (targetMid && targetMid !== meetingIdRef.current) return;
      if (Array.isArray(incomingPolls)) {
        setPolls(incomingPolls.map((p) => enrichPoll(p, currentUserIdRef.current)));
      }
    };

    // 2. New poll created
    const handlePollCreated = ({ meetingId: targetMid, poll }) => {
      if (!poll) return;
      setPolls((prev) => {
        const exists = prev.some((p) => p.pollId === poll.pollId);
        if (exists) {
          return prev.map((p) => (p.pollId === poll.pollId ? enrichPoll(poll, currentUserIdRef.current) : p));
        }
        return [enrichPoll(poll, currentUserIdRef.current), ...prev];
      });
    };

    // 3. New active poll launched (trigger toast notification for participants)
    const handleNewActive = ({ meetingId: targetMid, poll }) => {
      if (!poll) return;
      const isCreator = poll.createdBy?.userId === currentUserIdRef.current;
      
      // Update poll list
      setPolls((prev) => {
        const exists = prev.some((p) => p.pollId === poll.pollId);
        if (exists) {
          return prev.map((p) => (p.pollId === poll.pollId ? { ...p, ...enrichPoll(poll, currentUserIdRef.current), status: 'active' } : p));
        }
        return [{ ...enrichPoll(poll, currentUserIdRef.current), status: 'active' }, ...prev];
      });

      // Show toast if participant hasn't voted and isn't the creator
      if (!isCreator && !poll.hasVoted) {
        setNewPollToast(poll);
        try {
          soundService?.playNotification?.();
        } catch (e) {}
      }
    };

    // 4. Poll results or state updated
    const handlePollUpdated = ({ meetingId: targetMid, pollId, poll, totalVoters, options }) => {
      setPolls((prev) => {
        return prev.map((existing) => {
          if (existing.pollId !== pollId) return existing;

          // If full poll object provided:
          if (poll) {
            const enriched = enrichPoll(poll, currentUserIdRef.current);
            // Retain local voting state of THIS user, do NOT let broadcast leak another user's hasVoted
            const thisUserVoted = existing.hasVoted || (enriched.userVote ? true : false);
            const thisUserVote = existing.userVote || enriched.userVote;

            return {
              ...existing,
              ...enriched,
              // Never close an active poll just because someone voted!
              status: enriched.status || existing.status,
              hasVoted: thisUserVoted,
              userVote: thisUserVote,
            };
          }

          // If partial metrics provided:
          return {
            ...existing,
            totalVoters: totalVoters !== undefined ? totalVoters : existing.totalVoters,
            options: options || existing.options,
          };
        });
      });
    };

    // 5. Voter confirmation specifically for this client
    const handleVoteConfirmed = ({ pollId, optionIds, poll }) => {
      setPolls((prev) =>
        prev.map((p) => {
          if (p.pollId !== pollId) return p;
          return {
            ...p,
            ...(poll ? enrichPoll(poll, currentUserIdRef.current) : {}),
            hasVoted: true,
            userVote: {
              optionIds,
              votedAt: new Date(),
            },
          };
        })
      );
    };

    // 6. Poll launched
    const handlePollLaunched = ({ poll }) => {
      if (!poll) return;
      setPolls((prev) =>
        prev.map((p) => (p.pollId === poll.pollId ? { ...p, ...enrichPoll(poll, currentUserIdRef.current), status: 'active' } : p))
      );
    };

    // 7. Poll closed
    const handlePollClosed = ({ poll }) => {
      if (!poll) return;
      setPolls((prev) =>
        prev.map((p) => (p.pollId === poll.pollId ? { ...p, ...enrichPoll(poll, currentUserIdRef.current), status: 'closed' } : p))
      );
    };

    // 8. Poll deleted
    const handlePollDeleted = ({ pollId }) => {
      setPolls((prev) => prev.filter((p) => p.pollId !== pollId));
      setNewPollToast((prevToast) => (prevToast?.pollId === pollId ? null : prevToast));
    };

    // 9. Error
    const handlePollError = ({ message, pollId }) => {
      setError(message || 'Poll action failed');
    };

    socket.on('poll:list', handlePollList);
    socket.on('poll:created', handlePollCreated);
    socket.on('poll:new-active', handleNewActive);
    socket.on('poll:updated', handlePollUpdated);
    socket.on('poll:vote-confirmed', handleVoteConfirmed);
    socket.on('poll:launched', handlePollLaunched);
    socket.on('poll:closed', handlePollClosed);
    socket.on('poll:deleted', handlePollDeleted);
    socket.on('poll:error', handlePollError);

    return () => {
      socket.off('poll:list', handlePollList);
      socket.off('poll:created', handlePollCreated);
      socket.off('poll:new-active', handleNewActive);
      socket.off('poll:updated', handlePollUpdated);
      socket.off('poll:vote-confirmed', handleVoteConfirmed);
      socket.off('poll:launched', handlePollLaunched);
      socket.off('poll:closed', handlePollClosed);
      socket.off('poll:deleted', handlePollDeleted);
      socket.off('poll:error', handlePollError);
    };
  }, [meetingId, enrichPoll]);

  // Actions
  const createPoll = useCallback(
    async (pollPayload) => {
      setError(null);
      const socket = socketRef.current || getSocket();
      const payload = {
        meetingId,
        ...pollPayload,
      };

      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:create', payload, (res) => {
            if (res?.error) {
              setError(res.error);
              reject(new Error(res.error));
            } else {
              resolve(res?.poll);
            }
          });
        } else {
          // Fallback to REST API
          pollService
            .createPoll(meetingId, payload)
            .then((created) => {
              setPolls((prev) => [enrichPoll(created, currentUserIdRef.current), ...prev]);
              resolve(created);
            })
            .catch((err) => {
              setError(err?.message || 'Failed to create poll');
              reject(err);
            });
        }
      });
    },
    [meetingId, enrichPoll]
  );

  const castVote = useCallback(
    async (pollId, optionIds) => {
      setError(null);
      const socket = socketRef.current || getSocket();

      // Optimistic local update
      setPolls((prev) =>
        prev.map((p) => {
          if (p.pollId !== pollId) return p;
          return {
            ...p,
            hasVoted: true,
            userVote: {
              optionIds,
              votedAt: new Date(),
            },
          };
        })
      );

      // Dismiss floating alert if this poll was currently showing in toast
      setNewPollToast((prev) => (prev?.pollId === pollId ? null : prev));

      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:vote', { meetingId, pollId, optionIds }, (res) => {
            if (res?.error) {
              setError(res.error);
              // Revert optimistic update
              fetchInitialPolls();
              reject(new Error(res.error));
            } else {
              resolve(res);
            }
          });
        } else {
          // Fallback to REST API
          pollService
            .castVote(meetingId, pollId, {
              optionIds,
              voterId: currentUserIdRef.current,
              voterName: currentUser?.name || 'Participant',
              voterEmail: currentUser?.email || '',
            })
            .then((res) => {
              resolve(res);
            })
            .catch((err) => {
              setError(err?.message || 'Failed to submit vote');
              fetchInitialPolls();
              reject(err);
            });
        }
      });
    },
    [meetingId, currentUser, fetchInitialPolls]
  );

  const launchPoll = useCallback(
    async (pollId) => {
      setError(null);
      const socket = socketRef.current || getSocket();
      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:launch', { meetingId, pollId }, (res) => {
            if (res?.error) {
              setError(res.error);
              reject(new Error(res.error));
            } else {
              resolve(res?.poll);
            }
          });
        } else {
          pollService
            .updateStatus(meetingId, pollId, 'active')
            .then(resolve)
            .catch(reject);
        }
      });
    },
    [meetingId]
  );

  const closePoll = useCallback(
    async (pollId) => {
      setError(null);
      const socket = socketRef.current || getSocket();
      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:close', { meetingId, pollId }, (res) => {
            if (res?.error) {
              setError(res.error);
              reject(new Error(res.error));
            } else {
              resolve(res?.poll);
            }
          });
        } else {
          pollService
            .updateStatus(meetingId, pollId, 'closed')
            .then(resolve)
            .catch(reject);
        }
      });
    },
    [meetingId]
  );

  const toggleLiveResults = useCallback(
    async (pollId, showResultsLive) => {
      setError(null);
      const socket = socketRef.current || getSocket();
      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:toggle-results', { meetingId, pollId, showResultsLive }, (res) => {
            if (res?.error) {
              setError(res.error);
              reject(new Error(res.error));
            } else {
              resolve(res?.poll);
            }
          });
        } else {
          pollService
            .toggleVisibility(meetingId, pollId, showResultsLive)
            .then(resolve)
            .catch(reject);
        }
      });
    },
    [meetingId]
  );

  const deletePoll = useCallback(
    async (pollId) => {
      setError(null);
      const socket = socketRef.current || getSocket();
      return new Promise((resolve, reject) => {
        if (socket && socket.connected) {
          socket.emit('poll:delete', { meetingId, pollId }, (res) => {
            if (res?.error) {
              setError(res.error);
              reject(new Error(res.error));
            } else {
              resolve(res);
            }
          });
        } else {
          pollService
            .deletePoll(meetingId, pollId)
            .then(resolve)
            .catch(reject);
        }
      });
    },
    [meetingId]
  );

  // Active unvoted polls count for toolbar badge
  const unvotedActivePollsCount = useMemo(() => {
    return polls.filter((p) => p.status === 'active' && !p.hasVoted).length;
  }, [polls]);

  // Total active polls count
  const activePollsCount = useMemo(() => {
    return polls.filter((p) => p.status === 'active').length;
  }, [polls]);

  return {
    polls,
    loading,
    error,
    clearError: () => setError(null),
    newPollToast,
    dismissNewPollToast: () => setNewPollToast(null),
    unvotedActivePollsCount,
    activePollsCount,
    createPoll,
    castVote,
    launchPoll,
    closePoll,
    toggleLiveResults,
    deletePoll,
    refreshPolls: fetchInitialPolls,
  };
};

export default useMeetingPolls;
