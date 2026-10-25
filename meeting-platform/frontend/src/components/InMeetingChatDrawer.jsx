import React, { useState, useEffect, useRef } from 'react';
import { X, Send, MessageSquare, Lock, Globe, Info, ExternalLink } from 'lucide-react';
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
  const [recipient, setRecipient] = useState('everyone'); // 'everyone' | socketId
  const messagesEndRef = useRef(null);

  const visibleMessages = (messages || []).filter((msg) => msg?.type !== 'system');

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleMessages, isOpen]);

  if (!isOpen) return null;

  const remoteList = Array.from(remoteParticipants.values());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    // Check host permission
    if (!chatAllowed && !isHost) {
      return;
    }

    if (recipient === 'everyone') {
      onSendMessage({
        text: text.trim(),
        isPrivate: false,
      });
    } else {
      const target = remoteParticipants.get(recipient);
      onSendMessage({
        text: text.trim(),
        isPrivate: true,
        recipientSocketId: recipient,
        recipientUserId: target?.user?.userId || '',
        recipientName: target?.user?.name || 'Participant',
      });
    }

    setText('');
  };

  return (
    <aside className="w-80 sm:w-96 my-2 sm:my-3 mr-2 sm:mr-3 bg-[#1e1f20] border border-white/10 rounded-3xl flex flex-col justify-between h-[calc(100%-1rem)] sm:h-[calc(100%-1.5rem)] z-40 animate-fadeIn overflow-hidden shadow-2xl shrink-0">
      {/* Header with Chat Permission Status & Host Toggle */}
      <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-base text-white tracking-tight">In-call messages</h3>
          {!chatAllowed && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              <span>Host Only</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Host Chat Permission Toggle */}
          {isHost && (
            <button
              type="button"
              onClick={() => onToggleChatPermission?.(!chatAllowed)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                !chatAllowed
                  ? 'bg-amber-600/20 text-amber-300 border border-amber-600/50 hover:bg-amber-600/30'
                  : 'bg-white/10 text-slate-300 hover:text-white hover:bg-white/15'
              }`}
              title={chatAllowed ? 'Click to restrict chat to Host Only' : 'Click to enable chat for everyone'}
            >
              {chatAllowed ? (
                <>
                  <Globe className="w-3 h-3 text-emerald-400" />
                  <span>Chat: Everyone</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>Chat: Host Only</span>
                </>
              )}
            </button>
          )}

          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            title="Close chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Prominent Chat Disabled Banner */}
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

      {/* Google Meet Info Card: Continuous chat is turned off */}
      {chatAllowed && (
        <div className="mx-4 mt-3 p-3.5 bg-[#28292a] border border-white/5 rounded-2xl text-xs text-slate-300 space-y-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-white font-medium text-xs">
            <MessageSquare className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span>Continuous chat is turned off</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Messages will not be saved for meeting participants when the call ends. You can pin a message to make it visible for people who join later.
          </p>
        </div>
      )}

      {/* Recipient Selector (Everyone vs Private) */}
      {remoteList.length > 0 && chatAllowed && (
        <div className="px-4 py-2 mt-1 border-b border-white/5 flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium flex items-center gap-1.5">
            {recipient === 'everyone' ? (
              <Globe className="w-3.5 h-3.5 text-indigo-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>Send to:</span>
          </span>

          <select
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="bg-[#28292a] border border-white/10 text-white rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="everyone">Everyone</option>
            {remoteList.map((p) => (
              <option key={p.socketId} value={p.socketId}>
                {p.user?.name || 'Participant'} (Private)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs">
            <MessageSquare className="w-8 h-8 text-slate-600 mb-2 opacity-50" />
            <p className="font-medium text-slate-400">No messages yet</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Send a message to everyone in the call.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg, index) => {
            const senderName = msg.sender?.name || msg.senderName || 'Participant';
            const isSelf = senderName === currentUser?.name || msg.sender?.userId === currentUser?.firebaseUid;
            const isPrivate = msg.type === 'private' || Boolean(msg.recipient);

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
                    <span className="text-[10px] bg-amber-950/80 text-amber-300 font-bold px-1.5 py-0.2 rounded border border-amber-800">
                      Private {isSelf && msg.recipient?.name ? `to ${msg.recipient.name}` : ''}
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
                        : 'bg-amber-950/60 text-amber-100 border border-amber-800 rounded-tl-none'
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

      {/* Message Input Box with Disabled Support */}
      <form onSubmit={handleSubmit} className="p-4 bg-[#1e1f20] space-y-2">
        {!chatAllowed && !isHost && (
          <div className="text-[11px] text-amber-400 font-medium px-2 flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-amber-400" />
            <span>Chat has been disabled by the host</span>
          </div>
        )}
        <div className={`relative flex items-center rounded-full px-4 py-2.5 transition border ${
          !chatAllowed && !isHost
            ? 'bg-[#28292a]/50 border-amber-500/30 opacity-70 cursor-not-allowed'
            : 'bg-[#28292a] hover:bg-[#303134] focus-within:bg-[#303134] border-transparent focus-within:border-slate-600'
        }`}>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={!chatAllowed && !isHost}
            placeholder={
              !chatAllowed
                ? isHost
                  ? 'Send an announcement as host...'
                  : 'Chat is disabled by the host'
                : 'Send a message'
            }
            maxLength={2000}
            className={`w-full bg-transparent text-xs pr-8 focus:outline-none ${
              !chatAllowed && !isHost
                ? 'text-slate-500 placeholder:text-slate-500 cursor-not-allowed'
                : 'text-white placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            disabled={!text.trim() || (!chatAllowed && !isHost)}
            className="absolute right-3.5 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
            title="Send"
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
