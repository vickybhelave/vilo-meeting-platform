import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Send,
  MessageSquare,
  Lock,
  Globe,
  ChevronDown,
  Check,
  ExternalLink,
  Shield,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { formatTime } from '../utils/dateFormatter.js';
import UserAvatar from './UserAvatar.jsx';

/**
 * Detects links/URLs in text and renders them as clickable links that open in a new tab
 */
const renderMessageWithLinks = (content, isSelf, isPrivate) => {
  if (!content || typeof content !== 'string') return content;

  // Match URLs starting with http://, https://, www., or /meet/ paths
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|\/meet\/[a-zA-Z0-9_-]+)/gi;
  const parts = content.split(urlRegex);

  if (parts.length === 1) {
    return content;
  }

  return parts.map((part, index) => {
    if (!part) return null;

    if (part.match(/^(https?:\/\/|www\.|\/meet\/)/i)) {
      let cleanUrl = part;
      let trailingPunctuation = '';
      const trailingMatch = cleanUrl.match(/[.,!?:;)]+$/);
      if (trailingMatch) {
        trailingPunctuation = trailingMatch[0];
        cleanUrl = cleanUrl.slice(0, -trailingPunctuation.length);
      }

      let href = cleanUrl;
      if (cleanUrl.startsWith('/')) {
        href = cleanUrl;
      } else if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        href = `https://${cleanUrl}`;
      }

      return (
        <React.Fragment key={index}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1 font-semibold underline underline-offset-2 break-all transition cursor-pointer ${
              isSelf
                ? 'text-white hover:text-indigo-100 decoration-white/70 hover:decoration-white bg-indigo-700/50 hover:bg-indigo-700/80 px-1.5 py-0.5 rounded'
                : isPrivate
                ? 'text-amber-200 hover:text-white decoration-amber-400/70 hover:decoration-amber-200 bg-amber-900/60 hover:bg-amber-900/90 px-1.5 py-0.5 rounded'
                : 'text-indigo-300 hover:text-indigo-100 decoration-indigo-400/70 hover:decoration-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/80 px-1.5 py-0.5 rounded'
            }`}
            title={`Open link: ${href}`}
          >
            <span>{cleanUrl}</span>
            <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
          </a>
          {trailingPunctuation}
        </React.Fragment>
      );
    }

    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
};

export const InMeetingChatDrawer = ({
  isOpen,
  onClose,
  messages = [],
  onSendMessage,
  currentUser,
  remoteParticipants = new Map(),
  chatAllowed = true,
  onToggleChatPermission,
  isHost = false,
}) => {
  const [text, setText] = useState('');
  // 'everyone' OR { socketId, userId, name, profilePhoto }
  const [selectedRecipient, setSelectedRecipient] = useState('everyone');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const messagesEndRef = useRef(null);
  const dropdownRef = useRef(null);

  // Normalize remote participants list
  const remoteList = useMemo(() => {
    return Array.from(remoteParticipants.values()).map((p) => ({
      socketId: p.socketId,
      userId: p.user?.userId || p.userId || p.socketId,
      name: p.user?.name || p.name || 'Participant',
      email: p.user?.email || p.email || '',
      profilePhoto: p.user?.profilePhoto || p.user?.photoURL || p.profilePhoto || p.photoURL || '',
      role: p.role || p.user?.role || 'PARTICIPANT',
    }));
  }, [remoteParticipants]);

  // Current user normalized
  const selfName = currentUser?.name || 'You';
  const selfUid = currentUser?.firebaseUid || currentUser?.userId;

  // Check if currently selected private recipient is still connected
  const isRecipientOnline = useMemo(() => {
    if (selectedRecipient === 'everyone') return true;
    return remoteList.some(
      (p) =>
        p.socketId === selectedRecipient.socketId ||
        (selectedRecipient.userId && p.userId === selectedRecipient.userId)
    );
  }, [selectedRecipient, remoteList]);

  // Auto-close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  // Filter messages based on active conversation mode
  const displayMessages = useMemo(() => {
    return (messages || []).filter((msg) => {
      if (!msg || msg.type === 'system') return false;

      const isPrivate = msg.type === 'private' || msg.isPrivate || Boolean(msg.recipient);

      if (selectedRecipient === 'everyone') {
        // Everyone Chat mode: only public group messages
        return !isPrivate;
      }

      // Private Chat mode: strictly isolate messages between currentUser and selectedRecipient
      if (!isPrivate) return false;

      const msgSenderUid = msg.sender?.userId;
      const msgSenderSocket = msg.socketId || msg.sender?.socketId;
      const msgSenderName = msg.sender?.name || msg.senderName;

      const msgRecipUid = msg.recipient?.userId;
      const msgRecipSocket = msg.recipient?.socketId;
      const msgRecipName = msg.recipient?.name;

      const targetUid = selectedRecipient.userId;
      const targetSocket = selectedRecipient.socketId;
      const targetName = selectedRecipient.name;

      // 1. Sent by Me to Target
      const iAmSender =
        (selfUid && msgSenderUid && msgSenderUid === selfUid) ||
        (selfName && msgSenderName && msgSenderName === selfName);

      const targetIsRecipient =
        (targetUid && msgRecipUid && msgRecipUid === targetUid) ||
        (targetSocket && msgRecipSocket && msgRecipSocket === targetSocket) ||
        (targetName && msgRecipName && msgRecipName === targetName);

      // 2. Sent by Target to Me
      const targetIsSender =
        (targetUid && msgSenderUid && msgSenderUid === targetUid) ||
        (targetSocket && msgSenderSocket && msgSenderSocket === targetSocket) ||
        (targetName && msgSenderName && msgSenderName === targetName);

      const iAmRecipient =
        (selfUid && msgRecipUid && msgRecipUid === selfUid) ||
        (selfName && msgRecipName && msgRecipName === selfName);

      return (iAmSender && targetIsRecipient) || (targetIsSender && iAmRecipient);
    });
  }, [messages, selectedRecipient, selfUid, selfName]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [displayMessages, isOpen]);

  // Unread message count per participant for private chats
  const unreadPrivateCounts = useMemo(() => {
    const counts = {};
    (messages || []).forEach((m) => {
      if (m.type === 'private' || m.isPrivate || Boolean(m.recipient)) {
        const isFromMe =
          (selfUid && m.sender?.userId === selfUid) ||
          (selfName && m.sender?.name === selfName);
        if (!isFromMe) {
          const senderId = m.sender?.userId || m.sender?.name;
          if (senderId) {
            counts[senderId] = (counts[senderId] || 0) + 1;
          }
        }
      }
    });
    return counts;
  }, [messages, selfUid, selfName]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    // Check host permission
    if (!chatAllowed && !isHost) {
      return;
    }

    if (selectedRecipient === 'everyone') {
      onSendMessage({
        text: text.trim(),
        isPrivate: false,
      });
    } else {
      if (!isRecipientOnline) return;
      onSendMessage({
        text: text.trim(),
        isPrivate: true,
        recipientSocketId: selectedRecipient.socketId,
        recipientUserId: selectedRecipient.userId,
        recipientName: selectedRecipient.name,
      });
    }

    setText('');
  };

  const handleSelectRecipient = (recipient) => {
    setSelectedRecipient(recipient);
    setIsDropdownOpen(false);
  };

  const isEveryoneSelected = selectedRecipient === 'everyone';

  return (
    <aside className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-40 w-full sm:w-80 md:w-96 sm:my-3 sm:mr-3 bg-[#1e1f20] border-0 sm:border border-white/10 rounded-none sm:rounded-3xl flex flex-col justify-between h-full sm:h-[calc(100%-1.5rem)] animate-fadeIn overflow-hidden shadow-2xl shrink-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Header: Title, Clickable Chat Recipient Dropdown & Close */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 relative bg-[#1e1f20]/95 backdrop-blur-sm z-30">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-semibold text-sm text-white tracking-tight shrink-0 hidden xs:inline">
            In-call messages
          </h3>

          {/* Clickable Chat: Everyone / Chat: [Participant] Dropdown Button */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                isEveryoneSelected
                  ? 'bg-slate-800 hover:bg-slate-700/80 text-white border-white/10'
                  : 'bg-amber-950/70 hover:bg-amber-900/80 text-amber-200 border-amber-600/40 shadow-sm'
              }`}
              title="Click to choose who to message (Everyone or Private)"
            >
              {isEveryoneSelected ? (
                <>
                  <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate max-w-[120px] sm:max-w-[140px]">Chat: Everyone</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate max-w-[120px] sm:max-w-[140px]">
                    Chat: {selectedRecipient.name}
                  </span>
                </>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                  isDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <div className="absolute left-0 mt-2 w-72 bg-[#28292a] border border-white/15 rounded-2xl shadow-2xl py-1.5 z-50 animate-fadeIn backdrop-blur-md overflow-hidden">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/5">
                  Send message to
                </div>

                {/* Option: Everyone */}
                <button
                  type="button"
                  onClick={() => handleSelectRecipient('everyone')}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs transition cursor-pointer ${
                    isEveryoneSelected
                      ? 'bg-indigo-600/20 text-white font-semibold'
                      : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                      <Globe className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="font-semibold text-white">Everyone</div>
                      <div className="text-[10px] text-slate-400">Public to all participants</div>
                    </div>
                  </div>
                  {isEveryoneSelected && <Check className="w-4 h-4 text-emerald-400" />}
                </button>

                {/* Section Header: Participants */}
                <div className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-white/5 flex items-center justify-between">
                  <span>Participants ({1 + remoteList.length})</span>
                  <span className="text-[9px] text-amber-400 font-medium">Private 1-on-1</span>
                </div>

                <div className="max-h-56 overflow-y-auto no-scrollbar">
                  {/* Current User (You) - Disabled for self-messaging */}
                  <div className="px-3 py-1.5 flex items-center justify-between text-xs opacity-50 cursor-not-allowed">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        user={{
                          name: selfName,
                          profilePhoto: currentUser?.profilePhoto,
                        }}
                        size="xs"
                      />
                      <div className="truncate">
                        <span className="font-medium text-slate-300">{selfName}</span>
                        <span className="ml-1 text-[10px] text-slate-400">(You)</span>
                      </div>
                    </div>
                  </div>

                  {/* Remote Joined Participants */}
                  {remoteList.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 text-center">
                      No other participants joined yet
                    </div>
                  ) : (
                    remoteList.map((p) => {
                      const isSelected =
                        !isEveryoneSelected &&
                        (selectedRecipient.socketId === p.socketId ||
                          (selectedRecipient.userId && selectedRecipient.userId === p.userId));
                      const unread = unreadPrivateCounts[p.userId] || unreadPrivateCounts[p.name] || 0;

                      return (
                        <button
                          key={p.socketId}
                          type="button"
                          onClick={() => handleSelectRecipient(p)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs transition cursor-pointer ${
                            isSelected
                              ? 'bg-amber-600/20 text-amber-200 font-semibold'
                              : 'text-slate-200 hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <div className="relative">
                              <UserAvatar user={p} size="xs" />
                              <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-[#28292a]" />
                            </div>
                            <div className="truncate">
                              <div className="font-medium text-white truncate flex items-center gap-1.5">
                                <span>{p.name}</span>
                                {p.role === 'HOST' && (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">
                                    Host
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-amber-400/90 flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Private direct message</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {unread > 0 && (
                              <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                                {unread}
                              </span>
                            )}
                            {isSelected && <Check className="w-4 h-4 text-amber-400" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right side of header: Host Permission indicator & Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!chatAllowed && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">Host Only</span>
            </span>
          )}

          {isHost && (
            <button
              type="button"
              onClick={() => onToggleChatPermission?.(!chatAllowed)}
              className={`p-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                !chatAllowed
                  ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50 hover:bg-amber-600/30'
                  : 'bg-white/10 text-slate-300 hover:text-white hover:bg-white/15'
              }`}
              title={chatAllowed ? 'Restrict chat to Host Only' : 'Enable chat for everyone'}
            >
              {chatAllowed ? <Globe className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            title="Close chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Prominent Chat Disabled by Host Banner */}
      {!chatAllowed && (
        <div className="mx-4 mt-3 p-3 bg-amber-950/40 border border-amber-500/40 rounded-2xl text-xs text-amber-200 shadow-sm flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-300 text-xs">Chat is restricted by the host</p>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              {isHost
                ? 'Only you (the host) can currently send chat messages. Other participants can view messages but cannot send.'
                : 'Only the meeting host can send messages. You can read host messages and view previous chat history.'}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={() => onToggleChatPermission?.(true)}
                className="mt-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-[10px] transition cursor-pointer"
              >
                Allow Participants to Chat
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Mode Notice Banner */}
      {chatAllowed && (
        <div className="mx-4 mt-2.5">
          {isEveryoneSelected ? (
            <div className="p-3 bg-[#28292a] border border-white/5 rounded-2xl text-xs text-slate-300 space-y-1 shadow-sm">
              <div className="flex items-center gap-1.5 text-white font-medium text-xs">
                <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Everyone Chat</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Messages sent here are visible to all meeting participants.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="p-3 bg-gradient-to-r from-amber-950/60 to-[#28292a] border border-amber-500/30 rounded-2xl text-xs shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <div className="truncate">
                    <div className="font-semibold text-white text-xs truncate">
                      Private conversation with {selectedRecipient.name}
                    </div>
                    <div className="text-[10px] text-amber-300/80">
                      Only you and {selectedRecipient.name} can see this chat
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedRecipient('everyone')}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-200 hover:text-white transition shrink-0 cursor-pointer flex items-center gap-1"
                  title="Switch back to Everyone chat"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Everyone</span>
                </button>
              </div>

              {/* Offline Warning if participant disconnected */}
              {!isRecipientOnline && (
                <div className="p-2.5 bg-rose-950/40 border border-rose-500/30 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="text-[11px]">
                      <strong className="text-white">{selectedRecipient.name}</strong> has left the meeting.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRecipient('everyone')}
                    className="text-[11px] text-rose-300 hover:text-white font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
                  >
                    Switch to Everyone
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3.5 no-scrollbar">
        {displayMessages.length === 0 ? (
          isEveryoneSelected ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs py-10">
              <MessageSquare className="w-8 h-8 text-slate-600 mb-2 opacity-50" />
              <p className="font-semibold text-slate-300">No messages yet</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Send a message to everyone in the call.
              </p>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs py-10 px-4">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3 shadow-inner">
                <Lock className="w-5 h-5" />
              </div>
              <p className="font-semibold text-white text-sm">No private messages yet</p>
              <p className="text-[11px] text-slate-400 mt-1.5 max-w-[240px] leading-relaxed">
                Direct message with <span className="text-amber-300 font-medium">{selectedRecipient.name}</span>. Only you and {selectedRecipient.name} can see these messages.
              </p>
              <p className="text-[10px] text-slate-500 mt-2">
                Type below to start a private conversation.
              </p>
            </div>
          )
        ) : (
          displayMessages.map((msg, index) => {
            const senderName = msg.sender?.name || msg.senderName || 'Participant';
            const isSelf =
              (selfUid && msg.sender?.userId === selfUid) ||
              senderName === selfName ||
              msg.sender?.userId === currentUser?.firebaseUid;
            const isPrivate = msg.type === 'private' || Boolean(msg.recipient) || msg.isPrivate;

            return (
              <div
                key={msg._id || msg.id || index}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'} space-y-1`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                  <span className="font-semibold text-slate-300">
                    {isSelf ? 'You' : senderName}
                  </span>

                  {isPrivate && (
                    <span className="text-[9px] bg-amber-950/90 text-amber-300 font-bold px-1.5 py-0.2 rounded border border-amber-700/60 flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" />
                      <span>Private</span>
                    </span>
                  )}

                  <span>•</span>
                  <span>{formatTime(msg.timestamp || msg.createdAt)}</span>
                </div>

                <div
                  className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs break-words whitespace-pre-wrap leading-relaxed shadow-sm ${
                    isPrivate
                      ? isSelf
                        ? 'bg-amber-600/90 text-white border border-amber-500 rounded-tr-none'
                        : 'bg-[#28292a] text-slate-100 border border-amber-500/30 rounded-tl-none'
                      : isSelf
                      ? 'bg-indigo-600 text-white rounded-tr-none'
                      : 'bg-[#28292a] text-slate-200 border border-white/5 rounded-tl-none'
                  }`}
                >
                  {renderMessageWithLinks(msg.text, isSelf, isPrivate)}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Box */}
      <form onSubmit={handleSubmit} className="p-4 bg-[#1e1f20] space-y-2 border-t border-white/5">
        {!chatAllowed && !isHost ? (
          <div className="text-[11px] text-amber-400 font-medium px-2 flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-amber-400" />
            <span>Chat has been disabled by the host</span>
          </div>
        ) : !isEveryoneSelected && !isRecipientOnline ? (
          <div className="text-[11px] text-rose-400 font-medium px-2 flex items-center gap-1.5">
            <AlertCircle className="w-3 h-3 text-rose-400" />
            <span>{selectedRecipient.name} is offline</span>
          </div>
        ) : !isEveryoneSelected ? (
          <div className="text-[10px] text-amber-300/90 font-medium px-2 flex items-center gap-1">
            <Lock className="w-2.5 h-2.5" />
            <span>Sending private message to {selectedRecipient.name}</span>
          </div>
        ) : null}

        <div
          className={`relative flex items-center rounded-full px-4 py-2.5 transition border ${
            (!chatAllowed && !isHost) || (!isEveryoneSelected && !isRecipientOnline)
              ? 'bg-[#28292a]/50 border-white/5 opacity-60 cursor-not-allowed'
              : !isEveryoneSelected
              ? 'bg-[#28292a] border-amber-500/40 focus-within:border-amber-500 shadow-sm'
              : 'bg-[#28292a] hover:bg-[#303134] focus-within:bg-[#303134] border-transparent focus-within:border-slate-600'
          }`}
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={(!chatAllowed && !isHost) || (!isEveryoneSelected && !isRecipientOnline)}
            placeholder={
              !chatAllowed && !isHost
                ? 'Chat is disabled by the host'
                : !isEveryoneSelected && !isRecipientOnline
                ? `${selectedRecipient.name} is offline`
                : isEveryoneSelected
                ? 'Send a message to everyone...'
                : `Message ${selectedRecipient.name} privately...`
            }
            maxLength={2000}
            className={`w-full bg-transparent text-xs pr-8 focus:outline-none ${
              (!chatAllowed && !isHost) || (!isEveryoneSelected && !isRecipientOnline)
                ? 'text-slate-500 placeholder:text-slate-500 cursor-not-allowed'
                : 'text-white placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            disabled={!text.trim() || (!chatAllowed && !isHost) || (!isEveryoneSelected && !isRecipientOnline)}
            className="absolute right-3.5 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
            title="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {text.length > 1800 && (
          <div className="text-[10px] text-right text-slate-400 pr-3">
            {text.length}/2000 characters
          </div>
        )}
      </form>
    </aside>
  );
};

export default InMeetingChatDrawer;
