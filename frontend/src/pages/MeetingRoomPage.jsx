import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  AlertCircle,
  Home,
  Check,
  Copy,
  Lock,
  ArrowRight,
  Shield,
  Hourglass,
  Clock,
  X,
  Users,
  ChevronRight,
  ChevronLeft,
  Monitor,
  Volume2,
  Megaphone,
  BarChart2,
  PictureInPicture,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useWebRTC } from '../hooks/useWebRTC.js';
import { usePictureInPicture } from '../hooks/usePictureInPicture.js';
import { useMeetingRecorder } from '../hooks/useMeetingRecorder.js';
import { useMeetingTranscription } from '../hooks/useMeetingTranscription.js';
import { useMeetingPolls } from '../hooks/useMeetingPolls.js';
import { meetingService } from '../services/meetingService.js';
import { connectSocket } from '../services/socket.js';
import ParticipantVideoTile from '../components/ParticipantVideoTile.jsx';
import ParticipantGrid from '../components/ParticipantGrid.jsx';
import ScreenShareStage from '../components/ScreenShareStage.jsx';
import MeetingToolbar from '../components/MeetingToolbar.jsx';
import MeetingTopBar from '../components/MeetingTopBar.jsx';
import InMeetingChatDrawer from '../components/InMeetingChatDrawer.jsx';
import InMeetingParticipantsDrawer from '../components/InMeetingParticipantsDrawer.jsx';
import InMeetingHostControlsDrawer from '../components/InMeetingHostControlsDrawer.jsx';
import InMeetingTranscriptDrawer from '../components/InMeetingTranscriptDrawer.jsx';
import InMeetingPollsDrawer from '../components/InMeetingPollsDrawer.jsx';
import LiveCaptionsOverlay from '../components/LiveCaptionsOverlay.jsx';
import LiveTranslationPanel from '../components/LiveTranslationPanel.jsx';
import { useLiveTranslation } from '../hooks/useLiveTranslation.js';
import BreakoutRoomsModal from '../components/BreakoutRoomsModal.jsx';
import SoundSettingsModal from '../components/SoundSettingsModal.jsx';
import VisualEffectsModal from '../components/VisualEffectsModal.jsx';
import videoEffectsService from '../services/videoEffectsService.js';
import AddPeopleModal from '../components/AddPeopleModal.jsx';
import MeetingActivityToasts from '../components/MeetingActivityToasts.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import FloatingReactionsOverlay from '../components/FloatingReactionsOverlay.jsx';
import soundService from '../services/soundService.js';
import { downloadMeetingReportPdf } from '../utils/meetingReportPdf.js';
import FloatingPipPortal from '../components/FloatingPipPortal.jsx';

export const MeetingRoomPage = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Meeting metadata from database
  const [meeting, setMeeting] = useState(null);
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [meetingError, setMeetingError] = useState('');

  // Pre-join state
  const [inCall, setInCall] = useState(false);
  const [displayName, setDisplayName] = useState(() => user?.name || '');
  const [hasManuallyEditedName, setHasManuallyEditedName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [activeParticipantCount, setActiveParticipantCount] = useState(0);
  const [passcode, setPasscode] = useState('');
  const [passcodeVerified, setPasscodeVerified] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [permissionNotice, setPermissionNotice] = useState('');

  // Toolbar & Drawers state
  const [chatOpen, setChatOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [hostControlsOpen, setHostControlsOpen] = useState(false);
  const [pollsOpen, setPollsOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [soundSettingsOpen, setSoundSettingsOpen] = useState(false);
  const [visualEffectsOpen, setVisualEffectsOpen] = useState(false);
  const [addPeopleOpen, setAddPeopleOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pinnedSocketId, setPinnedSocketId] = useState(null);
  const [isRightGalleryOpen, setIsRightGalleryOpen] = useState(true);

  // Phase 6: Live Captions State (Default to English - India en-IN for accurate Indian English recognition)
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [captionLanguage, setCaptionLanguage] = useState(() => {
    try {
      const saved = localStorage.getItem('meetflow_caption_lang');
      if (saved) return saved;
    } catch (e) {}
    return 'en-IN';
  });

  // Live Speech Translation State (Real-Time continuous multilingual translation)
  const [liveTranslationEnabled, setLiveTranslationEnabled] = useState(false);

  // Phase 8: Breakout Rooms Modal State
  const [breakoutModalOpen, setBreakoutModalOpen] = useState(false);

  // Enforce authenticated identity - no guest identity allowed
  const currentUserId = user?.firebaseUid || user?.uid || '';

  // Defense-in-depth: Immediately redirect unauthenticated visitors to login
  useEffect(() => {
    if (!user) {
      const currentPath = window.location.pathname + window.location.search;
      navigate(`/login?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
    }
  }, [user, navigate]);

  const handleSwitchAccount = async () => {
    try {
      await logout();
      const currentPath = window.location.pathname + window.location.search;
      navigate(`/login?redirect=${encodeURIComponent(currentPath)}`);
    } catch (err) {
      console.warn('Switch account notice:', err);
    }
  };

  // Clear any legacy storage keys to prevent previous session elapsed times from restoring
  useEffect(() => {
    try {
      sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
      localStorage.removeItem(`meetflow_call_start_${meetingId}`);
    } catch (e) {}
  }, [meetingId]);

  // Browser Screen & Audio Recording with MediaRecorder
  const {
    isRecording,
    recordingDuration,
    startRecording,
    stopRecording,
    recordingError,
    clearRecordingError,
  } = useMeetingRecorder(meeting?.meetingId || meeting?.meetingCode || meetingId, meeting?.title);

  // Live Speech-to-Text Transcription with Web Speech API


  // Google Meet-style Document Picture-in-Picture & Video PiP Hook
  const {
    isPipSupported,
    isPipActive,
    pipWindow,
    openPip,
    closePip,
    focusMainTab,
  } = usePictureInPicture({
    inCall,
    autoPipEnabled: true,
  });

  // WebRTC & Socket hook with full advanced meeting state
  const {
    localStream,
    screenStream,
    remoteParticipants,
    isAudioMuted,
    isVideoMuted,
    isScreenSharing,
    connectionStatus,
    sessionStartTime,
    currentSessionId,
    rejoinMeetingRoom,
    permissionError,
    role,
    inWaitingRoom,
    waitingRoomMessage,
    waitingParticipants,
    isMeetingLocked,
    meetingLockedError,
    screenShareAllowed,
    chatMessages,
    floatingReactions,
    participantReactions,
    isHandRaised,
    localHandRaisedAt,
    handRaisedAlert,
    dismissHandRaisedAlert,
    moderationNotice,
    clearModerationNotice,
    removedFromMeeting,
    meetingEndedByHost,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
    startLocalMedia,
    stopLocalMedia,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    toggleRaiseHand,
    sendReaction,
    sendChatMessage,
    joinMeetingRoom,
    leaveMeeting,
    admitParticipant,
    rejectParticipant,
    admitAll,
    muteParticipant,
    muteAll,
    stopParticipantVideo,
    stopAllCameras,
    allowUnmute,
    allowCamera,
    isAudioLockedByHost,
    isVideoLockedByHost,
    removeParticipant,
    assignCoHost,
    removeCoHost,
    lockMeeting,
    toggleScreenSharePermission,
    chatAllowed,
    toggleChatPermission,
    endMeetingForAll,
    lowerParticipantHand,
    lowerAllHands,
    activityToasts,
    dismissActivityToast,
    // Phase 2: Host controls & waiting room runtime toggle
    waitingRoomEnabled,
    toggleWaitingRoom,
    transferHost,
    // Phase 3: Network Quality Indicators
    networkQuality,
    remoteQualityMap,
    // Phase 5: Server-wide recording broadcast
    isMeetingRecorded,
    startMeetingRecordingBroadcast,
    stopMeetingRecordingBroadcast,
    // Phase 6: Live captions stream & Multi-participant transcripts
    liveCaptions,
    sendLiveCaption,
    roomTranscripts,
    sendTranscript,
    sendAudioChunk,
    requestTranscriptHistory,
    // Phase 8: Breakout rooms
    breakoutRooms,
    activeBreakoutId,
    activeBreakoutName,
    breakoutAssignments,
    breakoutAnnouncement,
    breakoutOpenStatus,
    createBreakoutRooms,
    assignBreakoutParticipants,
    openAllBreakoutRooms,
    joinBreakoutRoom,
    leaveBreakoutRoom,
    closeAllBreakoutRooms,
    broadcastBreakoutAnnouncement,
    localSocketId,
    activeEffect,
    applyVideoEffect,
  } = useWebRTC();

  // Participant Session-Based Timer: starts strictly on successful admission/rejoin
  const callStartTime = sessionStartTime;

  // Extract active participant names to bias speech recognition vocabulary
  const participantNames = useMemo(() => {
    const names = [];
    if (displayName) names.push(displayName);
    if (user?.name && user.name !== displayName) names.push(user.name);
    if (remoteParticipants && typeof remoteParticipants.values === 'function') {
      for (const p of remoteParticipants.values()) {
        const name = p.displayName || p.name;
        if (name && !names.includes(name)) names.push(name);
      }
    }
    return names;
  }, [remoteParticipants, displayName, user?.name]);

  // Speech-to-Text & Live Transcripts Hook (Multi-participant, Indian multilingual verbatim capture)
  const {
    isTranscribing,
    isSupported: isTranscriptionSupported,
    transcripts,
    interimText,
    transcriptionError,
    currentLanguage,
    audioDiagnostics,
    clearTranscriptionError,
    startTranscription,
    stopTranscription,
    setLanguage: setTranscriptionLanguage,
    clearTranscripts,
    addExternalTranscript,
  } = useMeetingTranscription(
    meeting?.meetingId || meeting?.meetingCode || meetingId,
    displayName,
    isAudioMuted,
    participantNames,
    sendTranscript,
    roomTranscripts,
    localStream,
    sendAudioChunk
  );

  // Real-Time Live Speech Translation Hook (English to Hindi by default)
  const {
    targetLang: translationTargetLang,
    sourceLang: translationSourceLang,
    translations: liveTranslations,
    activeInterim: liveTranslationInterim,
    isTranslating: isTranslatingSpeech,
    isServiceAvailable: isTranslationServiceAvailable,
    serviceError: translationServiceError,
    setTargetLanguage: handleTranslationTargetChange,
    setSourceLanguage: handleTranslationSourceChange,
    clearTranslations: handleClearTranslations,
    supportedLanguages: translationLanguages,
    sourceLanguages: translationSourceLanguages,
  } = useLiveTranslation({
    isEnabled: liveTranslationEnabled,
    localInterimText: interimText,
    latestLocalTranscript:
      transcripts && transcripts.length > 0 ? transcripts[transcripts.length - 1] : null,
    remoteCaptions: liveCaptions,
    currentUserName: displayName,
  });

  // Role and moderation resolution
  const resolvedRole = (role || '').toString().toLowerCase().replace(/[-_]/g, '');
  const isHost = resolvedRole === 'host' || (meeting?.hostId && user?.firebaseUid && meeting.hostId === user.firebaseUid);
  const isModerator = isHost || resolvedRole === 'cohost';

  // Live Polls state and real-time synchronization
  const canonicalMeetingId = meeting?.meetingId || meeting?.meetingCode || meetingId;
  const {
    polls,
    loading: loadingPolls,
    error: pollsError,
    clearError: clearPollsError,
    newPollToast,
    dismissNewPollToast,
    unvotedActivePollsCount,
    createPoll,
    castVote,
    launchPoll,
    closePoll,
    toggleLiveResults,
    deletePoll,
  } = useMeetingPolls({
    meetingId: canonicalMeetingId,
    currentUserId,
    currentUser: {
      userId: currentUserId,
      name: displayName,
      email: user?.email || '',
      role,
    },
    isHost: isModerator,
  });

  // AI summary state & refs for automatic PDF report generation upon meeting cut
  const [aiSummaryData, setAiSummaryData] = useState(null);
  const aiSummaryRef = useRef(null);
  const hasAutoDownloadedPdfRef = useRef(false);
  const [isEndingMeeting, setIsEndingMeeting] = useState(false);
  const [endingStatusText, setEndingStatusText] = useState('');

  // Sync refs to avoid stale closures in event handlers
  const transcriptsRef = useRef(transcripts);
  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  const interimTextRef = useRef(interimText);
  useEffect(() => {
    interimTextRef.current = interimText;
  }, [interimText]);

  const chatMessagesRef = useRef(chatMessages);
  useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  const isTranscribingRef = useRef(isTranscribing);
  useEffect(() => {
    isTranscribingRef.current = isTranscribing;
  }, [isTranscribing]);

  const remoteParticipantsRef = useRef(remoteParticipants);
  useEffect(() => {
    remoteParticipantsRef.current = remoteParticipants;
  }, [remoteParticipants]);

  // Compute formatted meeting duration for active session
  const meetingDurationFormatted = useMemo(() => {
    if (!callStartTime) return '0m 0s';
    const durationSecs = Math.max(0, Math.floor((Date.now() - callStartTime) / 1000));
    const mins = Math.floor(durationSecs / 60);
    const secs = durationSecs % 60;
    return `${mins}m ${secs}s`;
  }, [callStartTime]);

  // Automatically generate & download the comprehensive PDF report when meeting ends/cuts
  const triggerAutoPdfDownload = useCallback(() => {
    if (hasAutoDownloadedPdfRef.current) return;

    let currentTranscripts = [...(transcriptsRef.current || [])];
    // If there is an active interim spoken text that hadn't finalized, append it
    if (interimTextRef.current && interimTextRef.current.trim()) {
      currentTranscripts.push({
        id: `interim_${Date.now()}`,
        speaker: displayName || 'Speaker',
        text: interimTextRef.current.trim(),
        timestamp: new Date().toISOString(),
      });
    }

    const currentChat = chatMessagesRef.current || [];

    // Trigger auto-download if conversation transcripts exist or chat messages were sent,
    // or if live transcription was active during the call
    if (currentTranscripts.length > 0 || currentChat.length > 0 || isTranscribingRef.current) {
      hasAutoDownloadedPdfRef.current = true;

      const durationSecs = callStartTime ? Math.max(0, Math.floor((Date.now() - callStartTime) / 1000)) : 0;
      const mins = Math.floor(durationSecs / 60);
      const secs = durationSecs % 60;
      const durationFormatted = `${mins}m ${secs}s`;

      const participantsList = Array.from(remoteParticipantsRef.current.values()).map(
        (p) => p.user?.name || 'Participant'
      );
      if (displayName) {
        participantsList.unshift(displayName);
      }

      downloadMeetingReportPdf({
        meeting: meeting || { title: 'Live Meeting', meetingCode: meetingId },
        transcripts: currentTranscripts,
        aiSummary: aiSummaryRef.current || aiSummaryData,
        chatMessages: currentChat,
        participants: participantsList,
        durationFormatted,
        hostName: (role === 'HOST' || role === 'host' || meeting?.hostId === user?.firebaseUid)
          ? displayName
          : (meeting?.hostName || 'Meeting Organizer'),
        currentUser: user,
      });
    }
  }, [callStartTime, displayName, role, meeting, meetingId, user, aiSummaryData]);

  // Auto-download PDF when meeting is cut remotely (e.g. host ended meeting or user was removed)
  useEffect(() => {
    if (removedFromMeeting || meetingEndedByHost) {
      triggerAutoPdfDownload();
    }
  }, [removedFromMeeting, meetingEndedByHost, triggerAutoPdfDownload]);

  // Auto-download PDF before page unload if active transcripts exist
  useEffect(() => {
    const handleBeforeUnload = () => {
      triggerAutoPdfDownload();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [triggerAutoPdfDownload]);

  // Handle Recording start/stop with server notification
  const handleStartRecording = async () => {
    const started = await startRecording();
    if (started) {
      startMeetingRecordingBroadcast(displayName);
    }
  };

  const handleStopRecording = () => {
    stopRecording();
    stopMeetingRecordingBroadcast();
  };

  // Requirement 2: Automatic Live Transcription for every participant upon entering meeting
  useEffect(() => {
    if (inCall && canonicalMeetingId) {
      startTranscription(captionLanguage, (text, isFinal, lang) => {
        sendLiveCaption(text, lang, isFinal);
      });
      if (typeof requestTranscriptHistory === 'function') {
        requestTranscriptHistory();
      }
    }
  }, [inCall, canonicalMeetingId]);

  // Handle live captions toggle (subtitle overlay on/off)
  const handleToggleCaptions = () => {
    if (captionsEnabled) {
      setCaptionsEnabled(false);
    } else {
      setCaptionsEnabled(true);
      if (!isTranscribing) {
        startTranscription(captionLanguage, (text, isFinal, lang) => {
          sendLiveCaption(text, lang, isFinal);
        });
      }
    }
  };

  // Handle Live Speech Translation toggle & source language change
  const handleToggleLiveTranslation = () => {
    if (liveTranslationEnabled) {
      setLiveTranslationEnabled(false);
      if (!captionsEnabled) {
        stopTranscription();
      }
    } else {
      setLiveTranslationEnabled(true);
      // Auto-enable subtitles overlay so user immediately sees real-time translations
      setCaptionsEnabled(true);
      const speechLang =
        translationSourceLang && translationSourceLang !== 'auto'
          ? translationSourceLang
          : captionLanguage || 'hi-IN';
      startTranscription(speechLang, (text, isFinal, lang) => {
        sendLiveCaption(text, lang, isFinal);
      });
    }
  };

  const handleSourceLanguageChange = (newSource) => {
    handleTranslationSourceChange(newSource);
    if ((captionsEnabled || liveTranslationEnabled) && newSource && newSource !== 'auto') {
      startTranscription(newSource, (text, isFinal, lang) => {
        sendLiveCaption(text, lang, isFinal);
      });
    }
  };

  const handleCaptionLanguageChange = (newLang) => {
    const targetLang = newLang || 'en-IN';
    setCaptionLanguage(targetLang);
    try {
      localStorage.setItem('meetflow_caption_lang', targetLang);
    } catch (e) {}
    if (captionsEnabled || liveTranslationEnabled) {
      startTranscription(targetLang, (text, isFinal, lang) => {
        sendLiveCaption(text, lang, isFinal);
      });
    }
  };

  const preJoinVideoRef = useRef(null);
  const previousMessagesCountRef = useRef(0);

  // 1. Fetch meeting record
  useEffect(() => {
    const fetchMeeting = async () => {
      setLoadingMeeting(true);
      setMeetingError('');
      try {
        const data = await meetingService.getMeetingDetails(meetingId);
        if (data) {
          setMeeting(data);
          if (typeof data.activeParticipantsCount === 'number') {
            setActiveParticipantCount(data.activeParticipantsCount);
          }
          if (!data.passcode || data.hostId === user?.firebaseUid) {
            setPasscodeVerified(true);
          }
        } else {
          setMeetingError('Meeting not found. Please verify your meeting URL or code.');
        }
      } catch (err) {
        console.error('Fetch meeting error:', err);
        setMeetingError(typeof err === 'string' ? err : 'Unable to find meeting room.');
      } finally {
        setLoadingMeeting(false);
      }
    };

    if (meetingId) {
      fetchMeeting();
    }
  }, [meetingId, user]);

  useEffect(() => {
    if (user?.name && !hasManuallyEditedName && !displayName) {
      setDisplayName(user.name);
    }
  }, [user, hasManuallyEditedName, displayName]);

  // Real-time participant presence subscription while on pre-join screen
  useEffect(() => {
    if (!meetingId || inCall) return;

    let socket = null;
    let pollInterval = null;

    try {
      socket = connectSocket();

      const handlePresenceUpdate = (payload) => {
        if (!payload) return;
        const targetMeeting = meeting?.meetingId || meeting?.meetingCode || meetingId;
        const normalizedTarget = String(targetMeeting).trim().toLowerCase().replace(/[\s-]/g, '');
        const incomingId = String(payload.meetingId || payload.canonicalId || '').trim().toLowerCase().replace(/[\s-]/g, '');

        if (!incomingId || incomingId === normalizedTarget || incomingId === String(meetingId).trim().toLowerCase().replace(/[\s-]/g, '')) {
          const newCount = typeof payload.count === 'number' ? payload.count : (payload.activeParticipantsCount ?? 0);
          setActiveParticipantCount(newCount);
        }
      };

      socket.on('meeting-presence-update', handlePresenceUpdate);
      socket.on('participant-count-update', handlePresenceUpdate);

      // Subscribe to real-time room presence updates
      socket.emit('subscribe-meeting-presence', { meetingId });

      // Request current live count immediately
      socket.emit('get-participant-count', { meetingId }, (resp) => {
        if (resp && typeof resp.count === 'number') {
          setActiveParticipantCount(resp.count);
        }
      });
    } catch (err) {
      console.warn('[MeetingRoomPage] Socket presence subscription notice:', err);
    }

    // Polling fallback to guarantee continuous accuracy
    pollInterval = setInterval(async () => {
      try {
        const count = await meetingService.getParticipantCount(meetingId);
        if (typeof count === 'number') {
          setActiveParticipantCount(count);
        }
      } catch {
        // silent fallback
      }
    }, 4000);

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      if (socket) {
        socket.emit('unsubscribe-meeting-presence', { meetingId });
        socket.off('meeting-presence-update');
        socket.off('participant-count-update');
      }
    };
  }, [meetingId, inCall, meeting]);

  // Track unread chat messages when chat drawer is closed
  useEffect(() => {
    if (chatOpen) {
      setUnreadCount(0);
    } else if (chatMessages.length > previousMessagesCountRef.current) {
      const diff = chatMessages.length - previousMessagesCountRef.current;
      setUnreadCount((prev) => prev + diff);
    }
    previousMessagesCountRef.current = chatMessages.length;
  }, [chatMessages, chatOpen]);

  // Handle session expiration cleanup
  useEffect(() => {
    if (sessionExpiredMessage) {
      setInCall(false);
      try {
        sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
        localStorage.removeItem(`meetflow_call_start_${meetingId}`);
      } catch (e) {}
    }
  }, [sessionExpiredMessage, meetingId]);

  // 2. Pre-Join Camera Preview setup
  useEffect(() => {
    let isMounted = true;

    if (!inCall) {
      startLocalMedia({ video: true, audio: true })
        .then((stream) => {
          if (isMounted && preJoinVideoRef.current && stream) {
            preJoinVideoRef.current.srcObject = stream;
            preJoinVideoRef.current.muted = true;
            preJoinVideoRef.current.defaultMuted = true;
            preJoinVideoRef.current.volume = 0;
          }
        })
        .catch((err) => {
          if (isMounted) {
            setPermissionNotice(err.message || 'Camera or microphone access issue.');
          }
        });
    }

    return () => {
      isMounted = false;
    };
  }, [inCall, startLocalMedia]);

  useEffect(() => {
    if (preJoinVideoRef.current && localStream && !inCall) {
      preJoinVideoRef.current.srcObject = localStream;
      preJoinVideoRef.current.muted = true;
      preJoinVideoRef.current.defaultMuted = true;
      preJoinVideoRef.current.volume = 0;
    }
  }, [localStream, inCall]);

  // Handle Joining Call from Pre-Join Screen
  const handleJoinMeeting = async () => {
    if (!user) {
      const currentPath = window.location.pathname + window.location.search;
      navigate(`/login?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
      return;
    }

    const trimmedName = displayName.trim() || user?.name?.trim() || 'Attendee';
    if (!trimmedName) {
      setNameError('Please enter your display name before joining.');
      return;
    }

    if (meeting?.passcode && !passcodeVerified) {
      if (passcode.trim() !== meeting.passcode.trim()) {
        setPasscodeError('Invalid meeting passcode.');
        return;
      }
      setPasscodeVerified(true);
    }

    const targetRoomId = meeting?.meetingId || meeting?.meetingCode || meetingId;

    // Backend validation of join eligibility (cancelled, completed, passcode, host restrictions)
    try {
      await meetingService.validateJoin(targetRoomId, passcode);
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Unable to join meeting.';
      setMeetingError(errMsg);
      return;
    }

    // Unlock Web Audio context on user join action
    soundService.unlock();

    setInCall(true);

    const isMeetingCreator = meeting?.hostId === user?.firebaseUid;
    const isHostingIdentity = isMeetingCreator;

    const resolvedLocalPhoto =
      user?.profilePhoto ||
      user?.photoURL ||
      user?.photo ||
      user?.picture ||
      user?.avatar ||
      '';

    const userProfile = {
      userId: currentUserId,
      name: trimmedName,
      email: user?.email || '',
      profilePhoto: resolvedLocalPhoto,
      photoURL: resolvedLocalPhoto,
      photo: resolvedLocalPhoto,
      role: isHostingIdentity ? 'HOST' : 'PARTICIPANT',
      audioEnabled: !isAudioMuted,
      videoEnabled: !isVideoMuted,
    };

    await joinMeetingRoom(targetRoomId, userProfile);
  };

  const handleLeaveMeeting = async () => {
    // Play meeting ended sound immediately for self on red button cut/leave
    soundService.playMeetingEndedSound('leave_self_' + (meeting?.meetingId || meetingId || Date.now()), true);
    triggerAutoPdfDownload();
    try {
      sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
      localStorage.removeItem(`meetflow_call_start_${meetingId}`);
    } catch (e) {}
    if (isRecording) {
      stopRecording();
    }
    if (isTranscribing) {
      stopTranscription();
    }
    leaveMeeting();
    // Allow sound playback to initialize before route unmount
    setTimeout(() => {
      navigate(user ? '/history' : '/login');
    }, 600);
  };

  const handleEndMeetingForAll = async () => {
    const targetMeetingId = meeting?.meetingId || meeting?.meetingCode || meetingId;
    setIsEndingMeeting(true);
    setEndingStatusText('Ending meeting session and finalizing speech transcription...');
    triggerAutoPdfDownload();
    if (isRecording) {
      stopRecording();
    }
    if (isTranscribing) {
      stopTranscription();
    }

    let currentTranscripts = [...(transcriptsRef.current || [])];
    if (interimTextRef.current && interimTextRef.current.trim()) {
      currentTranscripts.push({
        id: `interim_${Date.now()}`,
        speaker: displayName || 'Speaker',
        text: interimTextRef.current.trim(),
        timestamp: new Date().toISOString(),
      });
    }

    try {
      if (meeting) {
        const allParticipants = Array.from(remoteParticipants.values()).map((p) => ({
          userId: p.user?.userId || '',
          email: p.user?.email || '',
          name: p.user?.name || 'Participant',
          role: p.user?.role || 'attendee',
        }));
        allParticipants.push({
          userId: user?.firebaseUid || '',
          email: user?.email || '',
          name: displayName || user?.name || 'Host',
          role: 'host',
        });
        await meetingService.endMeeting(targetMeetingId, {
          participants: allParticipants,
        });
      }
    } catch (e) {
      console.warn('Meeting end record notice:', e);
    }
    soundService.playMeetingEndedSound('ended_' + targetMeetingId, true);
    endMeetingForAll();

    // Trigger AI Summary Generation
    setEndingStatusText('AI is generating executive summary, decisions & action items...');
    try {
      if (currentTranscripts.length > 0) {
        await meetingService.generateAiSummary(targetMeetingId, {
          transcripts: currentTranscripts,
          durationMinutes: meeting?.durationMinutes || 30,
        });
      }
    } catch (aiErr) {
      console.warn('AI summary generation notice on end:', aiErr);
    }

    setEndingStatusText('Summary generated! Opening meeting intelligence dashboard...');
    setTimeout(() => {
      navigate(user ? `/meetings/${targetMeetingId}/summary` : '/login');
    }, 1000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Compute ordered Hand Raised Queue (FIFO: First person to raise hand is #1 and at the top)
  // Must be declared at top of component before any early returns to follow React Rules of Hooks
  const handRaisedQueue = useMemo(() => {
    const queue = [];

    // Local user
    if (isHandRaised) {
      queue.push({
        socketId: 'local',
        isLocal: true,
        name: displayName,
        photo: user?.profilePhoto || user?.photoURL || user?.photo || user?.picture || user?.avatar || '',
        handRaisedAt: localHandRaisedAt || Date.now(),
        role,
      });
    }

    // Remote participants
    remoteParticipants.forEach((p, sId) => {
      if (p.user?.isHandRaised) {
        queue.push({
          socketId: sId,
          isLocal: false,
          name: p.user?.name || 'Participant',
          photo: p.user?.profilePhoto || p.user?.photoURL || p.user?.photo || p.user?.picture || p.user?.avatar || p.photo || '',
          handRaisedAt: p.user?.handRaisedAt || 0,
          role: p.user?.role || 'attendee',
        });
      }
    });

    // Sort chronologically ascending: earliest timestamp first!
    queue.sort((a, b) => (a.handRaisedAt || 0) - (b.handRaisedAt || 0));

    // Map with 1-based order index (#1, #2, #3...)
    return queue.map((item, index) => ({
      ...item,
      order: index + 1,
    }));
  }, [isHandRaised, localHandRaisedAt, displayName, user?.profilePhoto, role, remoteParticipants]);

  const handRaisedOrderMap = useMemo(() => {
    const map = new Map();
    handRaisedQueue.forEach((item) => {
      map.set(item.socketId, item.order);
    });
    return map;
  }, [handRaisedQueue]);

  // List of remote participants (each remote socket gets its own video tile)
  const remoteList = useMemo(() => {
    const list = [];
    const seenSockets = new Set();

    for (const p of remoteParticipants.values()) {
      if (!p || !p.socketId) continue;
      // Exclude self if socketId matches local socket
      if (localSocketId && p.socketId === localSocketId) continue;

      if (seenSockets.has(p.socketId)) continue;
      seenSockets.add(p.socketId);

      list.push(p);
    }
    return list;
  }, [remoteParticipants, localSocketId]);

  const totalCount = 1 + remoteList.length;

  // Local participant representation for ParticipantGrid
  const localParticipant = useMemo(() => {
    const resolvedLocalPhoto =
      user?.profilePhoto ||
      user?.photoURL ||
      user?.photo ||
      user?.picture ||
      user?.avatar ||
      '';

    return {
      socketId: 'local',
      userId: currentUserId,
      name: displayName || 'You',
      photo: resolvedLocalPhoto,
      profilePhoto: resolvedLocalPhoto,
      photoURL: resolvedLocalPhoto,
      isLocal: true,
      stream: localStream,
      role,
      isAudioMuted,
      isVideoMuted,
      isScreenSharing,
      isHandRaised,
    };
  }, [currentUserId, displayName, user, localStream, role, isAudioMuted, isVideoMuted, isScreenSharing, isHandRaised]);

  // If the pinned participant leaves, restore normal grid automatically
  useEffect(() => {
    if (!pinnedSocketId) return;
    if (pinnedSocketId === 'local') return;
    const isStillPresent = remoteList.some((p) => p.socketId === pinnedSocketId || p.user?.userId === pinnedSocketId);
    if (!isStillPresent) {
      setPinnedSocketId(null);
    }
  }, [pinnedSocketId, remoteList]);

  if (isEndingMeeting) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center animate-fadeIn relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative mb-6">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-2xl shadow-purple-500/40 animate-pulse">
            <Sparkles className="w-10 h-10 animate-spin" style={{ animationDuration: '4s' }} />
          </div>
          <div className="absolute -inset-2 rounded-3xl border border-purple-500/30 animate-ping pointer-events-none" />
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mb-2">
          Generating AI Meeting Summary
        </h2>
        <p className="text-sm text-purple-300 max-w-md font-medium mb-6">
          {endingStatusText || 'Extracting key topics, decisions, and action items...'}
        </p>

        <div className="w-64 h-1.5 bg-slate-800 rounded-full overflow-hidden mb-6">
          <div className="h-full bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-500 animate-pulse w-full" />
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Speech-to-Text processed with Gemini 3.8 Intelligence</span>
        </div>

        <button
          onClick={() => navigate(user ? `/meetings/${meeting?.meetingId || meeting?.meetingCode || meetingId}/summary` : '/dashboard')}
          className="mt-8 text-xs text-slate-400 hover:text-white underline cursor-pointer"
        >
          Skip to Summary Dashboard &rarr;
        </button>
      </div>
    );
  }

  if (loadingMeeting) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <LoadingSpinner size="lg" text="Verifying meeting credentials..." />
      </div>
    );
  }

  if (meetingError || !meeting) {
    const isCompleted = meetingError?.toLowerCase().includes('ended') || meeting?.status === 'completed';
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">
          {isCompleted ? 'Meeting Has Ended' : 'Unable to Join Meeting'}
        </h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          {meetingError || 'The requested meeting could not be loaded.'}
        </p>
        <button
          onClick={() => navigate(user ? '/dashboard' : '/login')}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>{user ? 'Back to Dashboard' : 'Back to Login'}</span>
        </button>
      </div>
    );
  }

  if (sessionExpiredMessage) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/5">
          <Clock className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">Meeting Session Ended</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
          {sessionExpiredMessage}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => {
              clearSessionExpiredMessage();
              sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
              navigate(`/meetings/${meeting?.meetingId || meeting?.meetingCode || meetingId}/summary`);
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition cursor-pointer shadow-lg shadow-purple-600/25"
          >
            <Sparkles className="w-4 h-4" />
            <span>View AI Meeting Summary</span>
          </button>
          <button
            onClick={() => {
              clearSessionExpiredMessage();
              sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
              navigate(user ? '/dashboard' : '/login');
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition cursor-pointer border border-white/10"
          >
            <Home className="w-4 h-4" />
            <span>{user ? 'Return to Dashboard' : 'Return to Login'}</span>
          </button>
          {meeting?.status !== 'completed' && meeting?.status !== 'cancelled' && (
            <button
              onClick={() => {
                clearSessionExpiredMessage();
                try {
                  sessionStorage.removeItem(`meetflow_call_start_${meetingId}`);
                  localStorage.removeItem(`meetflow_call_start_${meetingId}`);
                } catch (e) {}
                setInCall(false);
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer shadow-lg shadow-indigo-600/20"
            >
              <span>Rejoin Meeting</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (meetingLockedError) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-950/80 border border-amber-800 text-amber-400 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">Meeting is Locked</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          {meetingLockedError}
        </p>
        <button
          onClick={() => navigate(user ? '/dashboard' : '/login')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          {user ? 'Return to Dashboard' : 'Return to Login'}
        </button>
      </div>
    );
  }

  const isCancelled = meeting.status === 'cancelled';

  if (isCancelled) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">Meeting Cancelled</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          This meeting was cancelled by the host.
        </p>
        <button
          onClick={() => navigate(user ? '/dashboard' : '/login')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          {user ? 'Return to Dashboard' : 'Return to Login'}
        </button>
      </div>
    );
  }

  // Completed meeting screen
  if (meeting.status === 'completed') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
        <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 text-indigo-400 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-500/5">
          <Clock className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">Meeting Concluded</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          This meeting was ended earlier. You can reopen the room to start collaborating again.
        </p>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              try {
                await meetingService.reopenMeeting(meeting.meetingId || meeting.meetingCode || meetingId);
              } catch (e) {
                console.warn('[Meeting] Reopen meeting notice:', e);
              }
              setMeeting((prev) => ({ ...prev, status: 'active' }));
              setInCall(false);
            }}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/25 active:scale-[0.98]"
          >
            <Video className="w-4 h-4" />
            <span>Reopen & Join Meeting</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            Return to Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate('/history')}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-800 hover:bg-slate-800 text-slate-400 text-xs font-medium transition cursor-pointer"
          >
            Meeting History
          </button>
        </div>
      </div>
    );
  }

  // External Provider Link Screen (Mode A)
  if (meeting.meetingProvider === 'external' && meeting.externalMeetingUrl) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-950/80 border border-indigo-800 text-indigo-400 flex items-center justify-center mx-auto mb-4">
          <ExternalLink className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">{meeting.title}</h1>
        <p className="text-xs text-slate-400 max-w-md mb-6">
          This meeting is hosted using an external provider ({meeting.externalMeetingUrl.includes('meet.google') ? 'Google Meet' : meeting.externalMeetingUrl.includes('zoom.us') ? 'Zoom' : 'External Room'}).
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href={meeting.externalMeetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <span>Open Provider Meeting</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            onClick={() => navigate('/dashboard')}
            className="px-5 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW 1: WAITING ROOM SCREEN
  // ==========================================
  if (inWaitingRoom) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center p-6 text-center font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 animate-fadeIn">
          <div className="w-16 h-16 rounded-2xl bg-indigo-950/80 text-indigo-400 border border-indigo-800/80 flex items-center justify-center mx-auto shadow-md">
            <Hourglass className="w-8 h-8 animate-spin" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-white mb-2">
              Waiting for the Host to Admit You
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {waitingRoomMessage || 'Please wait, the meeting host will let you in shortly.'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-xs text-left space-y-1">
            <p className="font-semibold text-white truncate">{meeting.title}</p>
            <p className="text-slate-400">
              Host: <span className="text-slate-300">{meeting.hostName || meeting.host?.name}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleLeaveMeeting}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition cursor-pointer"
          >
            Leave Waiting Room
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW 2: PRE-JOIN SCREEN
  // ==========================================
  if (!inCall) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 text-white flex flex-col justify-between p-3 sm:p-6 lg:p-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] relative overflow-y-auto font-sans">
        {/* Top Header */}
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2 gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate max-w-[120px] xs:max-w-[180px] sm:max-w-md">
                {meeting.title}
              </h1>
              <p className="text-xs text-slate-400">
                Host: <span className="text-slate-200 font-medium">{meeting.hostName || meeting.host?.name}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              onClick={() => setSoundSettingsOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition cursor-pointer"
              title="Meeting sound settings"
            >
              <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Sounds</span>
            </button>

            <button
              onClick={() => navigate('/dashboard')}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 transition"
              title="Dashboard"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Pre-Join Main Content Area */}
        <main className="max-w-5xl w-full mx-auto flex-1 flex items-center justify-center py-3 sm:py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 w-full items-center">
            {/* Left Column: Live Camera Preview & Media Toggles */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="w-full aspect-video bg-slate-900 border border-slate-800 rounded-3xl flex flex-col items-center justify-center relative overflow-hidden shadow-2xl">
                {/* Live Video Preview element */}
                <video
                  ref={preJoinVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-300 ${
                    !isVideoMuted && localStream ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
                  }`}
                />

                {/* Avatar when Camera is Off */}
                {isVideoMuted && (
                  <div className="flex flex-col items-center gap-3 animate-fadeIn">
                    <UserAvatar
                      user={{
                        name: displayName,
                        profilePhoto: user?.profilePhoto || user?.photoURL || user?.photo || user?.picture || user?.avatar || '',
                      }}
                      photo={user?.profilePhoto || user?.photoURL || user?.photo || user?.picture || user?.avatar || ''}
                      size="xl"
                      showStatus={false}
                    />
                    <span className="text-xs text-slate-400 font-medium">Camera is switched off</span>
                  </div>
                )}

                {/* Live Camera Media Controls */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-slate-950/80 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-800 z-10">
                  <button
                    type="button"
                    onClick={toggleAudio}
                    className={`p-3 rounded-xl transition cursor-pointer ${
                      !isAudioMuted
                        ? 'bg-slate-800 text-white hover:bg-slate-700'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                    title={!isAudioMuted ? 'Mute Microphone' : 'Unmute Microphone'}
                  >
                    {!isAudioMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleVideo}
                    className={`p-3 rounded-xl transition cursor-pointer ${
                      !isVideoMuted
                        ? 'bg-slate-800 text-white hover:bg-slate-700'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                    title={!isVideoMuted ? 'Turn off camera' : 'Turn on camera'}
                  >
                    {!isVideoMuted ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisualEffectsOpen(true)}
                    className={`p-3 rounded-xl transition cursor-pointer relative ${
                      videoEffectsService.hasActiveFilter(activeEffect)
                        ? 'bg-gradient-to-r from-amber-500/20 via-pink-500/20 to-purple-500/20 text-pink-400 border border-pink-500/40 shadow-md'
                        : 'bg-slate-800 text-white hover:bg-slate-700'
                    }`}
                    title="Camera filters & effects"
                  >
                    <Sparkles className="w-4 h-4 text-pink-400" />
                    {videoEffectsService.hasActiveFilter(activeEffect) && (
                      <span className="absolute top-1 right-1 w-2 h-2 bg-gradient-to-r from-pink-500 to-amber-400 rounded-full ring-2 ring-slate-900 animate-pulse" />
                    )}
                  </button>
                </div>
              </div>

              {/* Browser Permission notices */}
              {(permissionError || permissionNotice) && (
                <div className="mt-3 p-3 rounded-2xl bg-amber-950/50 border border-amber-900/60 text-amber-300 text-xs flex items-center gap-2 max-w-md text-left">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{permissionError || permissionNotice}</span>
                </div>
              )}
            </div>

            {/* Right Column: Pre-Join Settings, Display Name, Participant Count & Join Button */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-5 shadow-xl">
              {/* 1 & 2. Ready to join? & explanatory text */}
              <div>
                <h2 className="text-xl font-bold text-white mb-1">Ready to join?</h2>
                <p className="text-xs text-slate-400">
                  Configure your display name and audio/video before entering the room.
                </p>
              </div>

              {/* 3, 4 & 5. Meeting Display Name label with Switch Account option, input, and existing participants count */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Meeting Display Name
                  </label>
                  {user && (
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300 transition hover:underline"
                    >
                      Switch Account
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    setHasManuallyEditedName(true);
                    if (nameError) setNameError('');
                  }}
                  placeholder="Enter your name"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                />
                {nameError && (
                  <p className="text-xs text-rose-400 mt-1">{nameError}</p>
                )}

                {/* Existing Participants Count directly below the display name input */}
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-300 font-medium">
                  <span>
                    {activeParticipantCount === 0
                      ? '👥 No participants have joined yet'
                      : activeParticipantCount === 1
                      ? '👥 1 person already in this meeting'
                      : `👥 ${activeParticipantCount} people already in this meeting`}
                  </span>
                  {activeParticipantCount > 0 && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      Live
                    </span>
                  )}
                </div>
              </div>

              {/* Passcode Protection if meeting requires one */}
              {meeting.passcode && !isHost && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Meeting Passcode</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    required
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      if (passcodeError) setPasscodeError('');
                    }}
                    placeholder="Enter 6-digit passcode"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  {passcodeError && (
                    <p className="text-xs text-rose-400 mt-1">{passcodeError}</p>
                  )}
                </div>
              )}

              {/* Room Security Notice */}
              {meeting.settings?.waitingRoom && !isHost && (
                <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-900/60 text-xs flex items-center gap-2 text-indigo-300">
                  <Shield className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>Waiting room is enabled. Host will admit you.</span>
                </div>
              )}

              {/* 6 & 7. Action Buttons: Join Meeting & Cancel & Return to Dashboard */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleJoinMeeting}
                  disabled={!displayName.trim() && !user?.name}
                  className="w-full py-3.5 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Join Meeting</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="w-full py-2.5 text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer"
                >
                  Cancel & Return to Dashboard
                </button>
              </div>
            </div>
          </div>
        </main>

        <footer className="text-center text-xs text-slate-600 py-2">
          Real-time WebRTC Audio & Video • Firebase Google Authentication
        </footer>

        {/* Visual Effects & Virtual Backgrounds Modal for Pre-Join */}
        <VisualEffectsModal
          isOpen={visualEffectsOpen}
          onClose={() => setVisualEffectsOpen(false)}
          activeEffect={activeEffect}
          onApplyEffect={applyVideoEffect}
          localStream={localStream}
          isVideoMuted={isVideoMuted}
        />
      </div>
    );
  }

  // ==========================================
  // VIEW 3: LIVE MEETING SCREEN
  // ==========================================
  // Detect if local or any remote user is sharing screen
  const remotePresenter = remoteList.find((p) => p.isScreenSharing);
  const isPresenting = isScreenSharing || Boolean(remotePresenter);

  const activePresenter = isScreenSharing
    ? {
        isLocal: true,
        stream: screenStream || localStream,
        name: displayName,
        photo: user?.profilePhoto,
        role,
        socketId: 'screen',
      }
    : remotePresenter
    ? {
        isLocal: false,
        stream: remotePresenter.stream,
        name: remotePresenter.user?.name || 'Participant',
        photo: remotePresenter.user?.profilePhoto,
        role: remotePresenter.user?.role || (remotePresenter.user?.userId === meeting.hostId ? 'HOST' : 'PARTICIPANT'),
        socketId: remotePresenter.socketId,
      }
    : null;

  // Determine if Screen Share should be the main spotlight or if user pinned a participant
  const isScreenShareSpotlight = Boolean(
    isPresenting &&
    activePresenter &&
    (!pinnedSocketId || pinnedSocketId === 'screen' || pinnedSocketId === activePresenter.socketId)
  );

  return (
    <div className="h-[100dvh] min-h-[100dvh] max-h-[100dvh] w-full bg-[#121314] text-white flex flex-col justify-between relative overflow-hidden select-none font-sans pt-[env(safe-area-inset-top)] pb-0">
      {/* Google Meet Top Bar (Time | Title ⓘ + Hand Raised Queue Dropdown + Recording & Breakout Badges) */}
      <MeetingTopBar
        title={meeting.title || meeting.meetingCode || 'Instant Meeting'}
        meetingId={meeting.meetingCode || meeting.meetingId}
        onCopyLink={handleCopyLink}
        copiedLink={copiedLink}
        handRaisedQueue={handRaisedQueue}
        onLowerHand={lowerParticipantHand}
        onLowerAllHands={lowerAllHands}
        onToggleLocalHand={toggleRaiseHand}
        canModerate={isHost || isModerator}
        participantsCount={totalCount}
        onToggleParticipants={() => {
          setParticipantsOpen((prev) => {
            const next = !prev;
            if (next) setHostControlsOpen(false);
            return next;
          });
        }}
        onToggleHostControls={() => {
          setHostControlsOpen((prev) => {
            const next = !prev;
            if (next) {
              setParticipantsOpen(false);
              setChatOpen(false);
              setPollsOpen(false);
              setTranscriptOpen(false);
            }
            return next;
          });
        }}
        hostControlsOpen={hostControlsOpen}
        isRecording={isRecording || isMeetingRecorded}
        activeBreakoutName={activeBreakoutName}
      />

      {/* Breakout Room Status Banner & Return Control */}
      {activeBreakoutId && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-purple-950/90 border border-purple-500/40 text-purple-200 px-4 py-1.5 rounded-full shadow-lg flex items-center gap-3 text-xs backdrop-blur-md animate-fadeIn">
          <div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
          <span className="font-semibold">In Breakout Room: {activeBreakoutName || 'Breakout'}</span>
          <button
            type="button"
            onClick={leaveBreakoutRoom}
            className="px-2.5 py-0.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-medium transition cursor-pointer text-[11px]"
          >
            Return to Main Meeting
          </button>
        </div>
      )}

      {/* In-Call Reconnecting / Disconnected Floating Banner with Rejoin Action */}
      {inCall && (connectionStatus === 'reconnecting' || connectionStatus === 'disconnected') && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 border border-rose-500/50 text-white px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-3 text-xs backdrop-blur-md animate-fadeIn">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
          <span className="font-medium">
            {connectionStatus === 'reconnecting' ? 'Connection interrupted. Reconnecting...' : 'You are disconnected.'}
          </span>
          <button
            type="button"
            onClick={rejoinMeetingRoom}
            className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition cursor-pointer text-xs shadow-md"
          >
            Rejoin
          </button>
        </div>
      )}

      {/* Breakout Announcement Toast */}
      {breakoutAnnouncement && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 max-w-md w-full bg-indigo-950/95 border border-indigo-500/50 text-indigo-100 p-3 rounded-2xl shadow-2xl flex items-start gap-2.5 backdrop-blur-md animate-bounce">
          <Megaphone className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-bold text-indigo-300">Host Announcement: </span>
            <span>{breakoutAnnouncement}</span>
          </div>
        </div>
      )}

      {/* Host Hand Raised Alert Toast */}
      {handRaisedAlert && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-amber-500/80 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 animate-fadeIn">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
            ✋
          </div>
          <div className="text-xs">
            <span className="font-bold text-white">{handRaisedAlert.userName}</span>
            <span className="text-slate-300"> raised their hand.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              lowerParticipantHand(handRaisedAlert.socketId);
              dismissHandRaisedAlert();
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer ml-1"
          >
            Lower Hand
          </button>
          <button
            type="button"
            onClick={dismissHandRaisedAlert}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Premium Real-Time Floating Emoji Reactions & Bursts Overlay */}
      <FloatingReactionsOverlay reactions={floatingReactions} />

      {/* Center Main Stage: Screen Share Spotlight + Right Participants Sidebar OR Regular Grid */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <main className="flex-1 p-2 sm:p-3 md:p-4 overflow-hidden flex min-w-0 relative">
          {/* Quick-switch button back to screen share if user pinned a participant during active presentation */}
          {isPresenting && activePresenter && !isScreenShareSpotlight && (
            <button
              type="button"
              onClick={() => setPinnedSocketId(activePresenter.socketId || 'screen')}
              className="absolute top-6 right-6 z-30 px-3.5 py-2 rounded-2xl bg-[#1e1f20]/90 hover:bg-slate-800 text-white border border-emerald-500/50 shadow-2xl flex items-center gap-2 text-xs font-semibold backdrop-blur-md cursor-pointer transition hover:scale-105 active:scale-95 animate-fadeIn"
              title="Click to view the active screen presentation"
            >
              <Monitor className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>{activePresenter.name ? `${activePresenter.name} is presenting` : 'Presentation active'} — View Screen</span>
            </button>
          )}

          {isScreenShareSpotlight ? (
            <div className="flex-1 flex flex-col lg:flex-row gap-3 sm:gap-4 w-full h-full min-w-0 overflow-hidden">
              {/* Main Presentation Stage (Uncropped full screen with Fullscreen & Maximize controls) */}
              <ScreenShareStage
                stream={activePresenter.stream}
                presenterName={activePresenter.name}
                presenterPhoto={activePresenter.photo}
                isLocal={activePresenter.isLocal}
                role={activePresenter.role}
                onStopScreenShare={isScreenSharing ? stopScreenShare : null}
                isSidebarOpen={isRightGalleryOpen}
                onToggleSidebar={() => setIsRightGalleryOpen(!isRightGalleryOpen)}
                participantsCount={totalCount}
              />

              {/* Right Side Gallery (Right baaju me aana chahiye) */}
              {isRightGalleryOpen && (
                <aside className="w-full lg:w-72 xl:w-84 shrink-0 flex lg:flex-col gap-3 bg-slate-900/60 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-3 overflow-x-auto lg:overflow-y-auto lg:overflow-x-hidden shadow-2xl max-h-[30vh] lg:max-h-full">
                  <div className="hidden lg:flex items-center justify-between px-1 pb-1 border-b border-slate-800/60 shrink-0">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Participants ({totalCount})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsRightGalleryOpen(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                      title="Hide Gallery"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex lg:flex-col gap-3 flex-1 min-h-0">
                    {/* Local User Camera Tile */}
                    <div className="w-48 sm:w-56 lg:w-full aspect-video rounded-2xl overflow-hidden shadow-md shrink-0">
                      <ParticipantVideoTile
                        participantId={currentUserId}
                        index={0}
                        stream={localStream}
                        name={displayName}
                        photo={user?.profilePhoto || user?.photoURL || user?.photo || user?.picture || user?.avatar || ''}
                        isLocal={true}
                        role={role}
                        isAudioMuted={isAudioMuted}
                        isVideoMuted={isVideoMuted}
                        isScreenSharing={false}
                        isHandRaised={isHandRaised}
                        handRaisedOrder={handRaisedOrderMap.get('local')}
                        activeReaction={participantReactions?.get('local')?.reaction}
                        isPinned={pinnedSocketId === 'local'}
                        onPin={() => setPinnedSocketId(pinnedSocketId === 'local' ? null : 'local')}
                        networkQuality={networkQuality}
                      />
                    </div>

                    {/* Remote Participants Camera Tiles */}
                    {remoteList.map((p, idx) => {
                      const u = p.user || {};
                      const participantRole = u.role || (u.userId === meeting.hostId ? 'HOST' : 'PARTICIPANT');
                      const pPhoto = u.profilePhoto || u.photoURL || u.photo || u.picture || u.avatar || p.photo || '';

                      return (
                        <div key={p.socketId} className="w-48 sm:w-56 lg:w-full aspect-video rounded-2xl overflow-hidden shadow-md shrink-0">
                          <ParticipantVideoTile
                            participantId={u.userId || p.socketId}
                            index={idx + 1}
                            stream={p.stream}
                            name={u.name || 'Participant'}
                            photo={pPhoto}
                            isLocal={false}
                            role={participantRole}
                            isAudioMuted={!p.audioEnabled}
                            isVideoMuted={typeof p.videoEnabled === 'boolean' ? !p.videoEnabled : !Boolean(p.stream?.getVideoTracks?.()?.some(t => t.readyState !== 'ended'))}
                            isScreenSharing={false}
                            isHandRaised={u.isHandRaised}
                            handRaisedOrder={handRaisedOrderMap.get(p.socketId)}
                            activeReaction={participantReactions?.get(p.socketId)?.reaction}
                            isPinned={pinnedSocketId === p.socketId}
                            onPin={() => setPinnedSocketId(pinnedSocketId === p.socketId ? null : p.socketId)}
                            networkQuality={remoteQualityMap?.get(p.socketId)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </aside>
              )}
            </div>
          ) : (
            <ParticipantGrid
              localParticipant={localParticipant}
              remoteList={remoteList}
              pinnedSocketId={pinnedSocketId}
              onPin={setPinnedSocketId}
              handRaisedOrderMap={handRaisedOrderMap}
              participantReactions={participantReactions}
              networkQuality={networkQuality}
              remoteQualityMap={remoteQualityMap}
            />
          )}
        </main>

        {/* In-Meeting Chat Drawer */}
        <InMeetingChatDrawer
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
          messages={chatMessages}
          onSendMessage={sendChatMessage}
          currentUser={{
            name: displayName,
            profilePhoto: user?.profilePhoto,
            firebaseUid: user?.firebaseUid,
            userId: user?.firebaseUid || user?._id || user?.userId,
            email: user?.email,
          }}
          remoteParticipants={remoteParticipants}
          chatAllowed={chatAllowed}
          onToggleChatPermission={toggleChatPermission}
          isHost={isHost}
        />

        {/* In-Meeting Participants Drawer */}
        <InMeetingParticipantsDrawer
          isOpen={participantsOpen}
          onClose={() => setParticipantsOpen(false)}
          meetingId={meeting?.meetingId || meeting?.meetingCode || meeting?._id || meetingId}
          meetingCode={meeting?.meetingCode || meetingId}
          localUser={{ name: displayName, profilePhoto: user?.profilePhoto, firebaseUid: user?.firebaseUid, email: user?.email }}
          role={isHost ? 'HOST' : (isModerator ? 'CO_HOST' : role)}
          remoteParticipants={remoteParticipants}
          waitingParticipants={waitingParticipants}
          isMeetingLocked={isMeetingLocked}
          screenShareAllowed={screenShareAllowed}
          chatAllowed={chatAllowed}
          onToggleChatPermission={toggleChatPermission}
          waitingRoomEnabled={waitingRoomEnabled}
          onToggleWaitingRoom={toggleWaitingRoom}
          onTransferHost={transferHost}
          onOpenBreakoutRooms={() => setBreakoutModalOpen(true)}
          onOpenAddPeople={() => setAddPeopleOpen(true)}
          isLocalAudioMuted={isAudioMuted}
          isLocalVideoMuted={isVideoMuted}
          isLocalHandRaised={isHandRaised}
          handRaisedOrderMap={handRaisedOrderMap}
          onAdmit={admitParticipant}
          onReject={rejectParticipant}
          onAdmitAll={admitAll}
          onMuteParticipant={muteParticipant}
          onMuteAll={muteAll}
          onStopParticipantVideo={stopParticipantVideo}
          onStopAllCameras={stopAllCameras}
          onAllowUnmute={allowUnmute}
          onAllowCamera={allowCamera}
          isAudioLockedByHost={isAudioLockedByHost}
          isVideoLockedByHost={isVideoLockedByHost}
          onRemoveParticipant={removeParticipant}
          onAssignCoHost={assignCoHost}
          onRemoveCoHost={removeCoHost}
          onLockMeeting={lockMeeting}
          onToggleScreenSharePermission={toggleScreenSharePermission}
          onEndMeetingForAll={handleEndMeetingForAll}
          onLowerHand={lowerParticipantHand}
        />

        {/* In-Meeting Host Controls & Security Drawer (From 4-square LayoutGrid icon) */}
        <InMeetingHostControlsDrawer
          isOpen={hostControlsOpen}
          onClose={() => setHostControlsOpen(false)}
          isHost={isHost}
          canModerate={isHost || isModerator}
          meetingCode={meeting?.meetingCode || meetingId}
          isMeetingLocked={isMeetingLocked}
          onLockMeeting={lockMeeting}
          screenShareAllowed={screenShareAllowed}
          onToggleScreenSharePermission={toggleScreenSharePermission}
          chatAllowed={chatAllowed}
          onToggleChatPermission={toggleChatPermission}
          waitingRoomEnabled={waitingRoomEnabled}
          onToggleWaitingRoom={toggleWaitingRoom}
          onOpenBreakoutRooms={() => setBreakoutModalOpen(true)}
          isAudioLockedByHost={isAudioLockedByHost}
          onMuteAll={muteAll}
          onAllowUnmute={allowUnmute}
          isVideoLockedByHost={isVideoLockedByHost}
          onStopAllCameras={stopAllCameras}
          onAllowCamera={allowCamera}
          onEndMeetingForAll={handleEndMeetingForAll}
        />

        {/* Live Speech-to-Text Transcripts & AI Summary Drawer */}
        <InMeetingTranscriptDrawer
          isOpen={transcriptOpen}
          onClose={() => setTranscriptOpen(false)}
          meetingId={meeting?.meetingId || meeting?.meetingCode || meeting?._id || meetingId}
          meetingTitle={meeting?.title || 'Meeting'}
          isTranscribing={isTranscribing}
          isAudioMuted={isAudioMuted}
          isSupported={isTranscriptionSupported}
          isHost={isHost}
          currentLanguage={currentLanguage}
          audioDiagnostics={audioDiagnostics}
          onLanguageChange={setTranscriptionLanguage}
          transcripts={transcripts}
          interimText={interimText}
          transcriptionError={transcriptionError}
          chatMessages={chatMessages}
          participants={Array.from(remoteParticipants.values()).map((p) => p.user?.name || 'Participant')}
          durationFormatted={meetingDurationFormatted}
          hostName={isHost ? displayName : (meeting?.hostName || 'Meeting Organizer')}
          onStartTranscription={() => {
            startTranscription(captionLanguage, (text, isFinal, lang) => {
              sendLiveCaption(text, lang, isFinal);
            });
          }}
          onStopTranscription={stopTranscription}
          onClearTranscripts={clearTranscripts}
          onAiSummaryUpdate={(summary) => {
            aiSummaryRef.current = summary;
            setAiSummaryData(summary);
          }}
        />

        {/* Live Polls Drawer */}
        <InMeetingPollsDrawer
          isOpen={pollsOpen}
          onClose={() => setPollsOpen(false)}
          polls={polls}
          loading={loadingPolls}
          error={pollsError}
          clearError={clearPollsError}
          isHost={isModerator}
          currentUserId={currentUserId}
          onCreatePoll={createPoll}
          onCastVote={castVote}
          onLaunchPoll={launchPoll}
          onClosePoll={closePoll}
          onToggleLiveResults={toggleLiveResults}
          onDeletePoll={deletePoll}
        />

        {/* Live Captions Subtitle Overlay (Hinglish, English & Real-Time Multilingual Speech Translation) */}
        <LiveCaptionsOverlay
          isEnabled={captionsEnabled}
          onClose={() => {
            setCaptionsEnabled(false);
            if (!liveTranslationEnabled) {
              stopTranscription();
            }
          }}
          captions={liveCaptions}
          interimText={interimText}
          latestLocalTranscript={transcripts && transcripts.length > 0 ? transcripts[transcripts.length - 1] : null}
          currentSpeaker={displayName}
          selectedLanguage={captionLanguage}
          onLanguageChange={handleCaptionLanguageChange}
          liveTranslationEnabled={liveTranslationEnabled}
          translationTargetLang={translationTargetLang}
          translations={liveTranslations}
          translationInterim={liveTranslationInterim}
          onToggleLiveTranslation={handleToggleLiveTranslation}
          onTranslationTargetChange={handleTranslationTargetChange}
          supportedTranslationLanguages={translationLanguages}
        />

        {/* Compact Real-Time Live Speech Translation Panel on Left of Meeting Stage */}
        <LiveTranslationPanel
          isOpen={liveTranslationEnabled}
          onClose={handleToggleLiveTranslation}
          translations={liveTranslations}
          activeInterim={liveTranslationInterim}
          isTranslating={isTranslatingSpeech}
          sourceLang={translationSourceLang}
          targetLang={translationTargetLang}
          onSourceLangChange={handleSourceLanguageChange}
          onTargetLangChange={handleTranslationTargetChange}
          supportedLanguages={translationLanguages}
          sourceLanguages={translationSourceLanguages}
          onClear={handleClearTranslations}
          isServiceAvailable={isTranslationServiceAvailable}
          serviceError={translationServiceError}
        />

        {/* Breakout Rooms Modal for Host & Attendees */}
        <BreakoutRoomsModal
          isOpen={breakoutModalOpen}
          onClose={() => setBreakoutModalOpen(false)}
          isHost={isHost}
          breakoutRooms={breakoutRooms}
          breakoutAssignments={breakoutAssignments}
          remoteParticipants={remoteParticipants}
          activeBreakoutId={activeBreakoutId}
          activeBreakoutName={activeBreakoutName}
          breakoutOpenStatus={breakoutOpenStatus}
          onCreateRooms={createBreakoutRooms}
          onAssignParticipants={assignBreakoutParticipants}
          onOpenAll={openAllBreakoutRooms}
          onCloseAll={closeAllBreakoutRooms}
          onJoinRoom={joinBreakoutRoom}
          onLeaveRoom={leaveBreakoutRoom}
          onBroadcastAnnouncement={broadcastBreakoutAnnouncement}
        />
      </div>

      {/* Floating New Poll Notification Toast for participants */}
      {newPollToast && !pollsOpen && (
        <div className="fixed top-20 right-6 z-50 max-w-sm bg-[#1e1f20] border border-indigo-500/40 rounded-2xl p-4 shadow-2xl flex items-start gap-3 backdrop-blur-md animate-fadeIn">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
            <BarChart2 className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                New Poll Launched
              </span>
              <button
                type="button"
                onClick={dismissNewPollToast}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs font-semibold text-white mt-1 line-clamp-2">
              {newPollToast.question}
            </p>
            <button
              type="button"
              onClick={() => {
                setPollsOpen(true);
                dismissNewPollToast();
              }}
              className="mt-2.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-600/30"
            >
              <span>Vote in Poll</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Meeting Toolbar */}
      <MeetingToolbar
        isAudioMuted={isAudioMuted}
        isVideoMuted={isVideoMuted}
        isAudioLockedByHost={isAudioLockedByHost}
        isVideoLockedByHost={isVideoLockedByHost}
        isScreenSharing={isScreenSharing}
        isHandRaised={isHandRaised}
        chatOpen={chatOpen}
        participantsOpen={participantsOpen}
        hostControlsOpen={hostControlsOpen}
        pollsOpen={pollsOpen}
        transcriptOpen={transcriptOpen}
        captionsEnabled={captionsEnabled}
        captionLanguage={captionLanguage}
        onCaptionLanguageChange={handleCaptionLanguageChange}
        liveTranslationEnabled={liveTranslationEnabled}
        onToggleLiveTranslation={handleToggleLiveTranslation}
        translationTargetLang={translationTargetLang}
        participantsCount={totalCount}
        unreadMessagesCount={unreadCount}
        unvotedActivePollsCount={unvotedActivePollsCount}
        isRecording={isRecording || isMeetingRecorded}
        recordingDuration={recordingDuration}
        callStartTime={callStartTime}
        isHost={isHost}
        canModerate={isHost || isModerator}
        onToggleAudio={toggleAudio}
        onToggleVideo={toggleVideo}
        onToggleScreenShare={isScreenSharing ? stopScreenShare : startScreenShare}
        onToggleHand={toggleRaiseHand}
        onSendReaction={sendReaction}
        onToggleChat={() => setChatOpen(!chatOpen)}
        onToggleParticipants={() => {
          setParticipantsOpen((prev) => {
            const next = !prev;
            if (next) setHostControlsOpen(false);
            return next;
          });
        }}
        onToggleHostControls={() => {
          setHostControlsOpen((prev) => {
            const next = !prev;
            if (next) {
              setParticipantsOpen(false);
              setChatOpen(false);
              setPollsOpen(false);
              setTranscriptOpen(false);
            }
            return next;
          });
        }}
        onTogglePolls={() => setPollsOpen(!pollsOpen)}
        onToggleTranscript={() => setTranscriptOpen(!transcriptOpen)}
        onToggleCaptions={handleToggleCaptions}
        onOpenBreakoutRooms={() => setBreakoutModalOpen(true)}
        onStartRecording={handleStartRecording}
        onStopRecording={handleStopRecording}
        onLeave={handleLeaveMeeting}
        onCopyLink={handleCopyLink}
        copiedLink={copiedLink}
        meetingId={meeting.meetingCode || meeting.meetingId}
        onOpenSoundSettings={() => setSoundSettingsOpen(true)}
        onOpenVisualEffects={() => setVisualEffectsOpen(true)}
        hasActiveEffect={videoEffectsService.hasActiveFilter(activeEffect)}
      />

      {/* Floating Picture-in-Picture Meeting Window Portal (Google Meet style) */}
      {pipWindow && (
        <FloatingPipPortal
          pipWindow={pipWindow}
          meetingTitle={meeting?.title || 'Meeting'}
          meetingCode={meeting?.meetingCode || meetingId}
          localUser={{
            name: displayName,
            profilePhoto: user?.profilePhoto || user?.photoURL || user?.photo || '',
          }}
          localStream={localStream}
          isAudioMuted={isAudioMuted}
          isVideoMuted={isVideoMuted}
          isAudioLockedByHost={isAudioLockedByHost}
          isVideoLockedByHost={isVideoLockedByHost}
          isHost={isHost}
          remoteParticipants={remoteParticipants}
          activePresenter={activePresenter}
          isScreenSharing={isScreenSharing}
          screenStream={screenStream}
          pinnedSocketId={pinnedSocketId}
          onPinParticipant={setPinnedSocketId}
          reactions={floatingReactions}
          onSendReaction={sendReaction}
          onToggleScreenShare={isScreenSharing ? stopScreenShare : startScreenShare}
          onToggleAudio={toggleAudio}
          onToggleVideo={toggleVideo}
          onFocusMainTab={focusMainTab}
          onClosePip={closePip}
          onLeaveMeeting={handleLeaveMeeting}
        />
      )}


      {/* In-Meeting Activity Notification Toasts (Google Meet style) */}
      <MeetingActivityToasts
        notifications={activityToasts}
        onDismiss={dismissActivityToast}
      />

      {/* Meeting Sound Settings Modal */}
      <SoundSettingsModal
        isOpen={soundSettingsOpen}
        onClose={() => setSoundSettingsOpen(false)}
      />

      {/* Visual Effects & Virtual Backgrounds Modal for In-Meeting */}
      <VisualEffectsModal
        isOpen={visualEffectsOpen}
        onClose={() => setVisualEffectsOpen(false)}
        activeEffect={activeEffect}
        onApplyEffect={applyVideoEffect}
        localStream={localStream}
        isVideoMuted={isVideoMuted}
      />

      {/* In-Meeting Add People Email Invite Modal */}
      <AddPeopleModal
        isOpen={addPeopleOpen}
        onClose={() => setAddPeopleOpen(false)}
        meetingId={meeting?.meetingId || meeting?._id || meetingId}
        meetingTitle={meeting?.title || 'Meeting'}
        meetingCode={meeting?.meetingCode}
      />

      {/* Meeting Exit / Moderation Notice Modal */}
      {(removedFromMeeting || meetingEndedByHost) && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl animate-fadeIn">
            <div className="w-14 h-14 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto shadow-md">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-white">
              {removedFromMeeting ? 'Removed from Meeting' : 'Meeting Ended'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {moderationNotice ||
                (removedFromMeeting
                  ? 'You were removed from this meeting by the host.'
                  : 'The meeting was ended for everyone by the host.')}
            </p>
            <button
              type="button"
              onClick={() => {
                triggerAutoPdfDownload();
                clearModerationNotice?.();
                navigate('/dashboard');
              }}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition cursor-pointer shadow-lg shadow-indigo-600/25"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingRoomPage;
