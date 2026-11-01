import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { X, UserPlus, Check, Copy, Loader2, AlertCircle, Mail } from 'lucide-react';
import { userService } from '../services/userService.js';
import { meetingService } from '../services/meetingService.js';
import soundService from '../services/soundService.js';
import { useAuth } from '../hooks/useAuth.js';

// Google Meet avatar colors
const AVATAR_COLORS = [
  '#e65100', // Vibrant Deep Orange (matches Bilqees jan in Google Meet)
  '#00897b', // Teal
  '#1a73e8', // Google Blue
  '#8e24aa', // Purple
  '#0b8043', // Green
  '#d81b60', // Pink
  '#3949ab', // Indigo
  '#e37400', // Amber
];

const getAvatarColor = (name = '', email = '') => {
  const text = (name || email || 'User').trim();
  // Special-case 'B' initial to match Google Meet screenshot orange
  if (text.toUpperCase().startsWith('B')) return '#e65100';
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const getInitials = (name = '', email = '') => {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
  }
  if (email && email.trim()) {
    return email.trim()[0].toUpperCase();
  }
  return 'U';
};

export const AddPeopleModal = ({
  isOpen,
  onClose,
  meetingId,
  meetingTitle = 'Meeting',
  meetingCode,
}) => {
  const { user: currentUser } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]); // array of user objects: { email, name, userId, profilePhoto }
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const myEmail = (currentUser?.email || '').toLowerCase().trim();

  // Load directory users once modal opens
  const fetchDirectory = useCallback(async (query = '') => {
    setLoadingUsers(true);
    try {
      const users = await userService.searchUsers(query.trim());
      const list = Array.isArray(users) ? users : [];
      // Filter out current user, guest accounts, and dummy @meetflow.io emails (only genuine logged-in users)
      const filtered = list.filter((u) => {
        const uEmail = (u?.email || '').toLowerCase().trim();
        const uUid = (u?.firebaseUid || u?.userId || '').toLowerCase().trim();
        if (!uEmail || uEmail === myEmail) return false;
        if (uEmail.endsWith('@meetflow.io') || uEmail.endsWith('@vilo.test') || uEmail.endsWith('@example.com')) return false;
        if (uUid.startsWith('guest_') || uUid.startsWith('anon_') || uUid.startsWith('sess_') || uUid.startsWith('user-')) return false;
        return true;
      });
      setDirectoryUsers(filtered);
    } catch (err) {
      console.warn('Failed to fetch user directory:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, [myEmail]);

  useEffect(() => {
    if (isOpen) {
      fetchDirectory('');
      setSearchQuery('');
      setSuccessMsg('');
      setErrorMsg('');
      setSelectedUsers([]);
    }
  }, [isOpen, fetchDirectory]);

  if (!isOpen) return null;

  const codeOrId = meetingCode || meetingId || '';
  const meetingUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/meeting/${codeOrId}`
    : '';

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(meetingUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch (err) {
      console.warn('Copy link error:', err);
    }
  };

  const isUserSelected = (userOrEmail) => {
    const targetEmail = (typeof userOrEmail === 'string' ? userOrEmail : userOrEmail?.email || '').toLowerCase().trim();
    if (!targetEmail) return false;
    return selectedUsers.some((u) => {
      const uEmail = (typeof u === 'string' ? u : u?.email || '').toLowerCase().trim();
      return uEmail === targetEmail;
    });
  };

  const toggleSelectUser = (userItem) => {
    const targetEmail = (userItem?.email || '').toLowerCase().trim();
    if (!targetEmail) return;

    if (isUserSelected(userItem)) {
      setSelectedUsers((prev) =>
        prev.filter((u) => {
          const uEmail = (typeof u === 'string' ? u : u?.email || '').toLowerCase().trim();
          return uEmail !== targetEmail;
        })
      );
    } else {
      setSelectedUsers((prev) => [...prev, userItem]);
    }
    setErrorMsg('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = searchQuery.trim().toLowerCase();
      if (!trimmed) return;

      if (emailRegex.test(trimmed)) {
        const customUser = {
          name: trimmed.split('@')[0],
          email: trimmed,
          userId: `custom_${trimmed}`,
        };
        toggleSelectUser(customUser);
        setSearchQuery('');
      } else if (filteredSuggestions.length > 0) {
        toggleSelectUser(filteredSuggestions[0]);
        setSearchQuery('');
      }
    }
  };

  // Filter suggestions based on search query
  const filteredSuggestions = directoryUsers.filter((u) => {
    const email = (u?.email || '').toLowerCase().trim();
    const uid = (u?.firebaseUid || u?.userId || '').toLowerCase().trim();
    if (!email || email.endsWith('@meetflow.io') || email.endsWith('@vilo.test') || email.endsWith('@example.com')) return false;
    if (uid.startsWith('guest_') || uid.startsWith('anon_') || uid.startsWith('sess_') || uid.startsWith('user-')) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const name = (u?.name || '').toLowerCase();
    return name.includes(q) || email.includes(q);
  });

  const isQueryValidEmail = emailRegex.test(searchQuery.trim().toLowerCase());
  const isQueryAlreadyInDirectory = directoryUsers.some(
    (u) => (u?.email || '').toLowerCase().trim() === searchQuery.trim().toLowerCase()
  );

  const handleSendInvitations = async () => {
    if (!selectedUsers || selectedUsers.length === 0) {
      setErrorMsg('Please select at least one person to invite.');
      return;
    }

    setSending(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const targetId = meetingId || meetingCode;
      await meetingService.sendInvitations(targetId, selectedUsers);

      soundService.playMessageSound('invite_sent_' + Date.now());
      const count = selectedUsers.length;
      setSuccessMsg(`Invitation email${count > 1 ? 's' : ''} sent to ${count} person${count > 1 ? 's' : ''}!`);

      setTimeout(() => {
        setSelectedUsers([]);
        setSuccessMsg('');
        onClose();
      }, 1400);
    } catch (err) {
      console.error('Error sending meeting invitations:', err);
      const serverMsg = err?.response?.data?.message || err?.message || 'Failed to send invitations. Please retry.';
      setErrorMsg(serverMsg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px] animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div
        className="w-full max-w-[480px] bg-white rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] font-sans text-[#202124] select-none animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium text-[#202124] tracking-tight">Add people</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="p-1.5 rounded-full text-[#5f6368] hover:text-[#202124] hover:bg-gray-100 transition cursor-pointer disabled:opacity-50"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Google Meet Invite Header */}
        <div className="flex items-center px-6 border-b border-gray-200">
          <div className="flex items-center gap-2 pb-3 px-2 font-medium text-sm text-[#1a73e8] border-b-2 border-[#1a73e8] -mb-[1px]">
            <UserPlus className="w-4 h-4 fill-current" />
            <span>Invite</span>
          </div>
        </div>
            {/* Search Input Box */}
            <div className="border-b border-gray-200">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Enter name or email"
                autoFocus
                className="w-full px-6 py-3.5 text-sm text-[#202124] placeholder:text-[#5f6368] bg-transparent border-none outline-none focus:ring-0"
              />
            </div>

            {/* Suggestions Heading */}
            <div className="px-6 pt-3 pb-1">
              <span className="text-xs font-semibold text-[#5f6368]">Suggestions</span>
            </div>

            {/* Suggestions List */}
            <div className="flex-1 overflow-y-auto max-h-[340px] divide-y divide-gray-50">
              {/* If user typed custom email that's not in directory, show invite row at top */}
              {isQueryValidEmail && !isQueryAlreadyInDirectory && (
                <div
                  onClick={() => {
                    const customUser = {
                      name: searchQuery.trim().split('@')[0],
                      email: searchQuery.trim().toLowerCase(),
                      userId: `custom_${searchQuery.trim().toLowerCase()}`,
                    };
                    toggleSelectUser(customUser);
                  }}
                  className="flex items-center justify-between px-6 py-2.5 hover:bg-blue-50/50 cursor-pointer transition select-none"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#1a73e8] text-white flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1a73e8] truncate">
                        Invite &ldquo;{searchQuery.trim()}&rdquo;
                      </div>
                      <div className="text-xs text-[#5f6368] truncate">
                        {searchQuery.trim().toLowerCase()}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition ${
                      isUserSelected(searchQuery.trim())
                        ? 'bg-[#1a73e8] border-[#1a73e8] text-white'
                        : 'border-gray-400 bg-white'
                    }`}
                  >
                    {isUserSelected(searchQuery.trim()) && (
                      <Check className="w-3 h-3 stroke-[3]" />
                    )}
                  </div>
                </div>
              )}

              {/* Directory suggestions */}
              {loadingUsers ? (
                <div className="py-8 text-center text-xs text-[#5f6368] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1a73e8]" />
                  <span>Loading suggestions...</span>
                </div>
              ) : filteredSuggestions.length === 0 && !isQueryValidEmail ? (
                <div className="py-10 text-center text-xs text-[#5f6368] space-y-1">
                  <p>No suggestions found for &ldquo;{searchQuery}&rdquo;</p>
                  <p className="text-[11px] text-gray-400">Type a full email address (e.g. name@domain.com) to invite anyone</p>
                </div>
              ) : (
                filteredSuggestions.map((user) => {
                  const selected = isUserSelected(user);
                  const avatarColor = getAvatarColor(user.name, user.email);
                  const initials = getInitials(user.name, user.email);

                  return (
                    <div
                      key={user._id || user.userId || user.email}
                      onClick={() => toggleSelectUser(user)}
                      className={`flex items-center justify-between px-6 py-2.5 hover:bg-gray-50 cursor-pointer transition select-none ${
                        selected ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {user.profilePhoto ? (
                          <img
                            src={user.profilePhoto}
                            alt={user.name || 'User'}
                            className="w-10 h-10 rounded-full object-cover shrink-0 border border-gray-200"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              if (e.currentTarget.nextSibling) {
                                e.currentTarget.nextSibling.style.display = 'flex';
                              }
                            }}
                          />
                        ) : null}
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white text-base font-medium shrink-0"
                          style={{
                            backgroundColor: avatarColor,
                            display: user.profilePhoto ? 'none' : 'flex',
                          }}
                        >
                          {initials}
                        </div>

                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#202124] truncate">
                            {user.name || user.email?.split('@')[0] || 'User'}
                          </div>
                          <div className="text-xs text-[#5f6368] truncate">
                            {user.email}
                          </div>
                        </div>
                      </div>

                      {/* Checkbox on the right (Google Meet Style) */}
                      <div
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition ${
                          selected
                            ? 'bg-[#1a73e8] border-[#1a73e8] text-white'
                            : 'border-gray-400 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

        {/* Feedback Messages */}
        {successMsg && (
          <div className="mx-6 my-2 p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-xs font-medium animate-fadeIn">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mx-6 my-2 p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 text-xs font-medium animate-fadeIn">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-gray-200 flex items-center justify-between bg-white">
          {/* Left: Meeting link copy shortcut */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center gap-1.5 text-xs text-[#5f6368] hover:text-[#202124] hover:bg-gray-100 px-2.5 py-1.5 rounded-full transition cursor-pointer"
            title="Copy meeting join link"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className={copied ? 'text-emerald-700 font-medium' : ''}>
              {copied ? 'Link copied' : 'Copy link'}
            </span>
          </button>

          {/* Right: Cancel & Send email buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="text-sm font-medium text-[#1a73e8] hover:bg-blue-50 px-4 py-2 rounded-full transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSendInvitations}
              disabled={sending || selectedUsers.length === 0}
              className="text-sm font-medium text-white bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed px-5 py-2 rounded-full transition cursor-pointer shadow-sm flex items-center gap-2"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <span>
                  Send email{selectedUsers.length > 0 ? ` (${selectedUsers.length})` : ''}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddPeopleModal;
