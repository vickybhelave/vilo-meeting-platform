import React, { useState, useEffect, useRef } from 'react';
import { X, Send, MessageSquare, Lock, Globe, Info } from 'lucide-react';
import { formatTime } from '../utils/dateFormatter.js';
import UserAvatar from './UserAvatar.jsx';

export const InMeetingChatDrawer = ({
  isOpen,
  onClose,
  messages = [],
  onSendMessage,
  currentUser,
  remoteParticipants = new Map(),
}) => {
  const [text, setText] = useState('');
  const [recipient, setRecipient] = useState('everyone'); // 'everyone' | socketId
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const remoteList = Array.from(remoteParticipants.values());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;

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

  const visibleMessages = (messages || []).filter((msg) => msg?.type !== 'system');

  return (
    <aside className="w-80 sm:w-96 bg-slate-900 border-l border-slate-800 flex flex-col justify-between h-full z-40 animate-fadeIn">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-indigo-400" />
          <h3 className="font-bold text-sm text-white">Meeting Chat</h3>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Recipient Selector (Everyone vs Private) */}
      <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/40 flex items-center justify-between text-xs">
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
          className="bg-slate-800 border border-slate-700 text-white rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
        >
          <option value="everyone">Everyone (Public)</option>
          {remoteList.map((p) => (
            <option key={p.socketId} value={p.socketId}>
              {p.user?.name || 'Participant'} (Private)
            </option>
          ))}
        </select>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3.5">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs">
            <MessageSquare className="w-8 h-8 text-slate-600 mb-2 opacity-60" />
            <p className="font-medium text-slate-400">No messages yet</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Start the discussion by sending a message below.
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
                  className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs break-words leading-relaxed shadow-sm ${
                    isPrivate
                      ? isSelf
                        ? 'bg-amber-600/90 text-white border border-amber-500 rounded-tr-none'
                        : 'bg-amber-950/60 text-amber-100 border border-amber-800 rounded-tl-none'
                      : isSelf
                      ? 'bg-indigo-600 text-white rounded-tr-none'
                      : 'bg-slate-800 text-slate-200 border border-slate-700/60 rounded-tl-none'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Box */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-800 flex items-center gap-2 bg-slate-950/60">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={recipient === 'everyone' ? 'Message everyone...' : 'Send private message...'}
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          title="Send"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
};

export default InMeetingChatDrawer;
