import React, { useState, useEffect, useRef } from 'react';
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
  Clock,
  PhoneOff,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useWebRTC } from '../hooks/useWebRTC.js';
import { meetingService } from '../services/meetingService.js';
import ParticipantVideoTile from '../components/ParticipantVideoTile.jsx';
import MeetingToolbar from '../components/MeetingToolbar.jsx';
import MeetingTopBar from '../components/MeetingTopBar.jsx';
import InMeetingChatDrawer from '../components/InMeetingChatDrawer.jsx';
import InMeetingParticipantsDrawer from '../components/InMeetingParticipantsDrawer.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import UserAvatar from '../components/UserAvatar.jsx';

export const MeetingRoomPage = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Meeting metadata from MongoDB
  const [meeting, setMeeting] = useState(null);
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [meetingError, setMeetingError] = useState('');

  // Pre-join state
  const [inCall, setInCall] = useState(false);
  const [displayName, setDisplayName] = useState(user?.name || 'Guest');
  const [passcode, setPasscode] = useState('');
  const [passcodeVerified, setPasscodeVerified] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [permissionNotice, setPermissionNotice] = useState('');

  // Toolbar & Drawers state
  const [chatOpen, setChatOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pinnedSocketId, setPinnedSocketId] = useState(null);

  // WebRTC & Socket hook
  const {
    localStream,
    remoteParticipants,
    isAudioMuted,
    isVideoMuted,
    isScreenSharing,
    connectionStatus,
    permissionError,
    userRole,
    isMeetingLocked,
    screenShareAllowed,
    inWaitingRoom,
    waitingRoomMessage,
    waitingAttendees,
    meetingEndedMessage,
    kickedMessage,
    startLocalMedia,
    stopLocalMedia,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    joinMeetingRoom,
    leaveMeeting,
    admitUser,
    rejectUser,
    admitAllUsers,
    muteParticipant,
    lowerParticipantHand,
    removeParticipant,
    makeCoHost,
    removeCoHost,
    toggleLockMeeting,
    toggleScreenShareSetting,
    endMeetingForEveryone,
    socket,
  } = useWebRTC();

  // Pre-join video element ref
  const preJoinVideoRef = useRef(null);

  // 1. Fetch meeting record from database
  useEffect(() => {
    const fetchMeeting = async () => {
      setLoadingMeeting(true);
      setMeetingError('');
      try {
        const data = await meetingService.getMeetingDetails(meetingId);
        if (data) {
          setMeeting(data);
          // If no passcode required or user is the host, verify passcode automatically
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

  // Set initial display name when user loads
  useEffect(() => {
    if (user?.name) {
      setDisplayName(user.name);
    }
  }, [user]);

  // 2. Initialize Camera & Mic preview on Pre-Join screen
  useEffect(() => {
    let isMounted = true;

    if (!inCall) {
      startLocalMedia({ video: true, audio: true })
        .then((stream) => {
          if (isMounted && preJoinVideoRef.current && stream) {
            preJoinVideoRef.current.srcObject = stream;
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

  // Attach local stream to pre-join video preview
  useEffect(() => {
    if (preJoinVideoRef.current && localStream && !inCall) {
      preJoinVideoRef.current.srcObject = localStream;
    }
  }, [localStream, inCall]);

  // Fetch initial chat messages from MongoDB when joining call
  useEffect(() => {
    if (inCall && meetingId) {
      meetingService.getMeetingMessages(meetingId).then((msgs) => {
        if (Array.isArray(msgs) && msgs.length > 0) {
          setChatMessages(msgs);
        }
      }).catch((e) => console.warn('Could not fetch past chat messages:', e));
    }
  }, [inCall, meetingId]);

  // 3. Listen to in-meeting socket broadcasts: chat, reactions, raised hands
  useEffect(() => {
    if (!socket || !inCall) return;

    // Chat message received
    const handleChatMessage = (msg) => {
      setChatMessages((prev) => [...prev, msg]);
      if (!chatOpen) {
        setUnreadCount((prev) => prev + 1);
      }
    };

    // Reaction received (floating animation)
    const handleReaction = ({ reaction, userName, id }) => {
      setFloatingReactions((prev) => [...prev, { id, reaction, userName }]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
      }, 3500);
    };

    socket.on('receive-chat-message', handleChatMessage);
    socket.on('receive-reaction', handleReaction);

    return () => {
      socket.off('receive-chat-message', handleChatMessage);
      socket.off('receive-reaction', handleReaction);
    };
  }, [socket, inCall, chatOpen]);

  // Handle Join button click from Pre-Join Screen
  const handleJoinMeeting = async () => {
    if (meeting?.passcode && !passcodeVerified) {
      if (passcode.trim() !== meeting.passcode.trim()) {
        setPasscodeError('Invalid meeting passcode.');
        return;
      }
      setPasscodeVerified(true);
    }

    setInCall(true);

    const userProfile = {
      userId: user?.firebaseUid || 'user-' + Date.now(),
      name: displayName.trim() || user?.name || 'Participant',
      email: user?.email || '',
      profilePhoto: user?.profilePhoto || '',
      role: meeting?.hostId === user?.firebaseUid ? 'HOST' : 'PARTICIPANT',
    };

    await joinMeetingRoom(meetingId, userProfile);
  };

  // Handle Leave button click
  const handleLeaveMeeting = () => {
    leaveMeeting();
    navigate('/dashboard');
  };

  // Toggle Hand Raise
  const handleToggleHand = () => {
    const nextState = !isHandRaised;
    setIsHandRaised(nextState);
    if (socket) {
      socket.emit('raise-hand', {
        meetingId,
        isHandRaised: nextState,
      });
    }
  };

  // Send Reaction
  const handleSendReaction = (reaction) => {
    if (socket) {
      socket.emit('send-reaction', {
        meetingId,
        reaction,
      });
    }
  };

  // Send Chat message (supports public & private messages)
  const handleSendMessage = ({ text, recipientUserId, recipientName }) => {
    if (socket) {
      socket.emit('send-chat-message', {
        meetingId,
        text,
        recipientUserId,
        recipientName,
      });
    }
  };

  // Copy Meeting Link
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Loading state
  if (loadingMeeting) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <LoadingSpinner size="lg" text="Verifying meeting room credentials..." />
      </div>
    );
  }

  // Error state
  if (meetingError || !meeting) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold mb-2">Meeting Not Found</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">{meetingError}</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    );
  }

  const isHost = meeting.hostId === user?.firebaseUid || userRole === 'HOST';
  const isCancelled = meeting.status === 'cancelled';

  // If meeting was cancelled by host
  if (isCancelled) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold mb-2">Meeting Cancelled</h2>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          This meeting session was cancelled by the host.
        </p>
        <button
          onClick={() => navigate('/dashboard')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // If kicked or meeting ended by host
  if (kickedMessage || meetingEndedMessage) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
        <div className="w-16 h-16 rounded-2xl bg-rose-950/80 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <PhoneOff className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold mb-2">
          {kickedMessage ? 'Removed from Meeting' : 'Meeting Ended'}
        </h2>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          {kickedMessage || meetingEndedMessage}
        </p>
        <button
          onClick={() => navigate('/dashboard')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // ==========================================
  // VIEW: WAITING ROOM SCREEN
  // ==========================================
  if (inWaitingRoom) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center relative overflow-hidden animate-fadeIn">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-indigo-950 border border-indigo-800/80 text-indigo-400 flex items-center justify-center mx-auto">
            <Shield className="w-8 h-8 animate-pulse" />
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-950 text-indigo-300 px-3 py-1 rounded-full border border-indigo-800/80">
              Waiting Room
            </span>
            <h2 className="text-xl font-bold text-white mt-3">
              {meeting.title}
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {waitingRoomMessage || 'Please wait, the meeting host will let you in soon.'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/60 text-xs text-slate-300 flex items-center justify-between">
            <span className="text-slate-400">Host:</span>
            <span className="font-semibold">{meeting.hostName || meeting.host?.name}</span>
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
  // VIEW 1: PRE-JOIN SCREEN
  // ==========================================
  if (!inCall) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden font-sans">
        {/* Top Header */}
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold truncate max-w-xs sm:max-w-md">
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
              onClick={() => navigate('/dashboard')}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 transition cursor-pointer"
              title="Dashboard"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Pre-Join Main Content Area */}
        <main className="max-w-5xl w-full mx-auto flex-1 flex items-center justify-center py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full items-center">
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
                      user={{ name: displayName, profilePhoto: user?.profilePhoto }}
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

            {/* Right Column: Pre-Join Settings, Display Name, Passcode & Join Button */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xl">
              <div>
                <h2 className="text-xl font-bold text-white mb-1">Ready to join?</h2>
                <p className="text-xs text-slate-400">
                  Configure your display name and audio/video before entering the room.
                </p>
              </div>

              {/* Display Name Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Your Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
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
                  <span>Waiting room is enabled by host.</span>
                </div>
              )}

              {/* Action Buttons: Join and Leave */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleJoinMeeting}
                  disabled={!displayName.trim()}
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
      </div>
    );
  }

  // ==========================================
  // VIEW 2: LIVE MEETING SCREEN
  // ==========================================
  const remoteList = Array.from(remoteParticipants.values());
  const totalCount = 1 + remoteList.length;

  // Compute responsive grid layout based on number of participants
  const getGridClass = () => {
    if (totalCount === 1) return 'grid-cols-1 max-w-3xl';
    if (totalCount === 2) return 'grid-cols-1 md:grid-cols-2 max-w-5xl';
    if (totalCount <= 4) return 'grid-cols-1 sm:grid-cols-2 max-w-6xl';
    if (totalCount <= 6) return 'grid-cols-2 lg:grid-cols-3 max-w-7xl';
    return 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 max-w-7xl';
  };

  return (
    <div className="h-screen w-screen bg-slate-950 text-white flex flex-col justify-between relative overflow-hidden select-none font-sans">
      {/* Top Bar */}
      <MeetingTopBar
        title={meeting.title}
        meetingId={meeting.meetingId || meeting.meetingCode}
        connectionStatus={connectionStatus}
        onCopyLink={handleCopyLink}
        copiedLink={copiedLink}
      />

      {/* Floating Animated Reactions */}
      <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
        {floatingReactions.map((r) => (
          <div
            key={r.id}
            className="absolute bottom-20 left-1/2 -translate-x-1/2 text-4xl animate-bounce flex flex-col items-center"
            style={{
              animation: 'bounce 1s infinite, fadeOut 3.5s forwards',
            }}
          >
            <span>{r.reaction}</span>
            <span className="text-[10px] bg-slate-900/80 text-white px-2 py-0.5 rounded-full mt-1">
              {r.userName}
            </span>
          </div>
        ))}
      </div>

      {/* Center Main Stage: Video Grid + Side Drawers */}
      <div className="flex-1 flex min-h-0 relative">
        <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-y-auto flex items-center justify-center">
          <div className={`grid gap-3 sm:gap-4 w-full h-full mx-auto auto-rows-fr ${getGridClass()}`}>
            {/* Local Participant Tile ("You") */}
            <ParticipantVideoTile
              stream={localStream}
              name={displayName}
              photo={user?.profilePhoto}
              isLocal={true}
              isHost={isHost}
              isAudioMuted={isAudioMuted}
              isVideoMuted={isVideoMuted}
              isScreenSharing={isScreenSharing}
              isHandRaised={isHandRaised}
              isPinned={pinnedSocketId === 'local'}
              onPin={() => setPinnedSocketId(pinnedSocketId === 'local' ? null : 'local')}
            />

            {/* Remote Participants Tiles (Real WebRTC streams) */}
            {remoteList.map((p) => {
              const u = p.user || {};
              const isRemoteHost = u.userId === meeting.hostId || u.role === 'HOST';

              return (
                <ParticipantVideoTile
                  key={p.socketId}
                  stream={p.stream}
                  name={u.name || 'Participant'}
                  photo={u.profilePhoto}
                  isLocal={false}
                  isHost={isRemoteHost}
                  isAudioMuted={!p.audioEnabled}
                  isVideoMuted={!p.videoEnabled}
                  isScreenSharing={p.isScreenSharing}
                  isHandRaised={u.isHandRaised}
                  isPinned={pinnedSocketId === p.socketId}
                  onPin={() => setPinnedSocketId(pinnedSocketId === p.socketId ? null : p.socketId)}
                />
              );
            })}
          </div>
        </main>

        {/* In-Meeting Chat Drawer */}
        <InMeetingChatDrawer
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
          messages={chatMessages}
          onSendMessage={handleSendMessage}
          currentUser={{ name: displayName, profilePhoto: user?.profilePhoto, userId: user?.firebaseUid }}
          participants={remoteList}
        />

        {/* In-Meeting Participants Drawer with Moderation Controls */}
        <InMeetingParticipantsDrawer
          isOpen={participantsOpen}
          onClose={() => setParticipantsOpen(false)}
          localUser={{ name: displayName, profilePhoto: user?.profilePhoto, firebaseUid: user?.firebaseUid }}
          remoteParticipants={remoteParticipants}
          hostId={meeting.hostId}
          userRole={userRole}
          isMeetingLocked={isMeetingLocked}
          screenShareAllowed={screenShareAllowed}
          waitingAttendees={waitingAttendees}
          isLocalAudioMuted={isAudioMuted}
          isLocalVideoMuted={isVideoMuted}
          isLocalHandRaised={isHandRaised}
          onAdmitUser={admitUser}
          onRejectUser={rejectUser}
          onAdmitAll={admitAllUsers}
          onMuteParticipant={muteParticipant}
          onLowerHand={lowerParticipantHand}
          onRemoveParticipant={removeParticipant}
          onMakeCoHost={makeCoHost}
          onRemoveCoHost={removeCoHost}
          onToggleLock={toggleLockMeeting}
          onToggleScreenShareSetting={toggleScreenShareSetting}
          onEndMeetingForEveryone={endMeetingForEveryone}
        />
      </div>

      {/* Meeting Toolbar */}
      <MeetingToolbar
        isAudioMuted={isAudioMuted}
        isVideoMuted={isVideoMuted}
        isScreenSharing={isScreenSharing}
        isHandRaised={isHandRaised}
        chatOpen={chatOpen}
        participantsOpen={participantsOpen}
        participantsCount={totalCount}
        unreadMessagesCount={unreadCount}
        onToggleAudio={toggleAudio}
        onToggleVideo={toggleVideo}
        onToggleScreenShare={isScreenSharing ? stopScreenShare : startScreenShare}
        onToggleHand={handleToggleHand}
        onSendReaction={handleSendReaction}
        onToggleChat={() => {
          setChatOpen(!chatOpen);
          if (!chatOpen) setUnreadCount(0);
        }}
        onToggleParticipants={() => setParticipantsOpen(!participantsOpen)}
        onLeave={handleLeaveMeeting}
        onCopyLink={handleCopyLink}
        copiedLink={copiedLink}
      />
    </div>
  );
};

export default MeetingRoomPage;
