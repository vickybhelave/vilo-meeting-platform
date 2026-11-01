import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Search, Plus, X, Check, Mail, AlertCircle, Users, RefreshCw } from 'lucide-react';
import { userService } from '../services/userService.js';
import { useAuth } from '../hooks/useAuth.js';
import UserAvatar from './UserAvatar.jsx';

export const UserSearchSelect = ({ selectedUsers = [], onSelectedChange }) => {
  const { user: currentUser } = useAuth();
  const [query, setQuery] = useState('');
  const [allUsers, setAllUsers] = useState([]);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [inputError, setInputError] = useState('');
  const containerRef = useRef(null);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const myEmail = (currentUser?.email || '').toLowerCase().trim();

  // Load all registered users immediately so clicking the box shows them with 0 lag
  const loadDirectory = useCallback(async (searchQuery = '') => {
    setSearching(true);
    setSearchError('');
    try {
      const users = await userService.searchUsers(searchQuery.trim());
      const rawList = Array.isArray(users) ? users : [];
      // Only keep genuine logged-in users (no auto-generated @meetflow.io or guest accounts)
      const userList = rawList.filter((u) => {
        const uEmail = (u?.email || '').toLowerCase().trim();
        const uUid = (u?.firebaseUid || u?.userId || '').toLowerCase().trim();
        if (!uEmail || uEmail.endsWith('@meetflow.io') || uEmail.endsWith('@vilo.test') || uEmail.endsWith('@example.com')) return false;
        if (uUid.startsWith('guest_') || uUid.startsWith('anon_') || uUid.startsWith('sess_') || uUid.startsWith('user-')) return false;
        return true;
      });

      if (!searchQuery.trim()) {
        setAllUsers(userList);
        setResults(userList);
      } else {
        setResults(userList);
      }
    } catch (err) {
      console.warn('User directory search error:', err);
      const rawMsg = typeof err === 'string' ? err : err?.response?.data?.error || err.message || '';
      if (
        rawMsg.includes('ENOTFOUND') ||
        rawMsg.includes('getaddrinfo') ||
        rawMsg.includes('Authentication failed') ||
        rawMsg.includes('Mongo')
      ) {
        setSearchError('User directory is syncing. You can type any email address directly to invite.');
      } else {
        setSearchError('Unable to load directory right now. You can type an email directly.');
      }
    } finally {
      setSearching(false);
    }
  }, []);

  // Pre-load all registered users on component mount
  useEffect(() => {
    loadDirectory('');
  }, [loadDirectory]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Instant real-time filtering as user types + debounced backend fetch
  useEffect(() => {
    const q = query.trim().toLowerCase();

    if (!q) {
      setResults(allUsers);
      return;
    }

    // Instant client filter
    const localMatches = allUsers.filter((u) => {
      const email = (u?.email || '').toLowerCase().trim();
      const uid = (u?.firebaseUid || u?.userId || '').toLowerCase().trim();
      if (!email || email.endsWith('@meetflow.io') || email.endsWith('@vilo.test') || email.endsWith('@example.com')) return false;
      if (uid.startsWith('guest_') || uid.startsWith('anon_') || uid.startsWith('sess_') || uid.startsWith('user-')) return false;
      const name = (u?.name || '').toLowerCase();
      return name.includes(q) || email.includes(q);
    });
    setResults(localMatches);

    // Debounced server search for any newly registered users
    const timer = setTimeout(() => {
      loadDirectory(q);
    }, 250);

    return () => clearTimeout(timer);
  }, [query, allUsers, loadDirectory]);

  const handleSelectUser = (user) => {
    const userEmail = (user.email || '').toLowerCase().trim();
    if (!userEmail) return;

    const alreadySelected = selectedUsers.some(
      (u) =>
        (typeof u === 'string' && u.toLowerCase() === userEmail) ||
        (u.email && u.email.toLowerCase() === userEmail)
    );

    if (!alreadySelected) {
      onSelectedChange([...selectedUsers, user]);
      setInputError('');
    }
    setQuery('');
    setDropdownOpen(false);
  };

  const handleAddRawEmail = () => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return;

    if (!emailRegex.test(trimmed)) {
      setInputError('Please enter a valid email address (e.g. name@example.com)');
      return;
    }

    const alreadySelected = selectedUsers.some(
      (u) => (typeof u === 'string' ? u : u.email).toLowerCase() === trimmed
    );

    if (alreadySelected) {
      setInputError('This email is already in the participant list');
      return;
    }

    onSelectedChange([
      ...selectedUsers,
      { email: trimmed, name: trimmed.split('@')[0], firebaseUid: '' },
    ]);
    setQuery('');
    setInputError('');
    setDropdownOpen(false);
  };

  const handleRemove = (userToRemove) => {
    const emailToRemove = (
      typeof userToRemove === 'string' ? userToRemove : userToRemove.email
    ).toLowerCase();

    onSelectedChange(
      selectedUsers.filter((u) => {
        const currentEmail = (typeof u === 'string' ? u : u.email).toLowerCase();
        return currentEmail !== emailToRemove;
      })
    );
  };

  return (
    <div className="space-y-2.5" ref={containerRef}>
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Participant Email Search & Add
        </label>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <Users className="w-3.5 h-3.5 text-indigo-500" />
          <span>Total Selected: <strong>{selectedUsers.length}</strong></span>
        </span>
      </div>

      {/* Search Input Box */}
      <div className="relative">
        <div 
          onClick={() => {
            setDropdownOpen(true);
            if (allUsers.length === 0) loadDirectory(query);
          }}
          className="flex items-center gap-2.5 border-2 border-slate-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 shadow-xs hover:border-slate-400 dark:hover:border-slate-500 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-600 transition cursor-text"
        >
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onFocus={() => {
              setDropdownOpen(true);
              setInputError('');
              if (allUsers.length === 0) loadDirectory(query);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
              if (inputError) setInputError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddRawEmail();
              }
            }}
            placeholder="Click to view all logged-in users, or type name/email..."
            className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 font-medium focus:outline-none"
          />
          {query.trim() && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAddRawEmail();
              }}
              className="px-3 py-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shrink-0 cursor-pointer flex items-center gap-1 shadow-xs"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          )}
        </div>

        {/* Input Error Message */}
        {inputError && (
          <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{inputError}</span>
          </p>
        )}

        {/* Dropdown Results */}
        {dropdownOpen && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {/* Header info bar */}
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                {query.trim()
                  ? `Matching Users (${results.length})`
                  : `All Logged-in Users (${results.length})`}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  loadDirectory(query);
                }}
                title="Refresh user directory"
                className="hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer flex items-center gap-1 text-[10px]"
              >
                <RefreshCw className={`w-3 h-3 ${searching ? 'animate-spin text-indigo-500' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {searching && results.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                <span>Searching registered users...</span>
              </div>
            ) : searchError && results.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium flex items-center justify-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{searchError}</span>
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadDirectory(query)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300 transition cursor-pointer"
                  >
                    Retry Sync
                  </button>
                  {query.includes('@') && (
                    <button
                      type="button"
                      onClick={handleAddRawEmail}
                      className="px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 transition cursor-pointer"
                    >
                      Invite "{query.trim()}"
                    </button>
                  )}
                </div>
              </div>
            ) : results.length === 0 ? (
              <div className="p-4 text-center space-y-1.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {query
                    ? `No registered users found matching "${query.trim()}".`
                    : 'No other users registered yet. As soon as someone logs in, they will appear here.'}
                </p>
                {query.includes('@') && (
                  <button
                    type="button"
                    onClick={handleAddRawEmail}
                    className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Invite "{query.trim()}" to meeting</span>
                  </button>
                )}
              </div>
            ) : (
              results.map((u) => {
                const userEmail = (u.email || '').toLowerCase().trim();
                const isMe = myEmail && userEmail === myEmail;
                const isSelected = selectedUsers.some(
                  (sel) =>
                    (typeof sel === 'string' ? sel : sel.email).toLowerCase() === userEmail
                );

                return (
                  <button
                    key={u.firebaseUid || u.email || u._id}
                    type="button"
                    onClick={() => handleSelectUser(u)}
                    disabled={isSelected}
                    className={`w-full text-left p-3 flex items-center justify-between gap-3 transition ${
                      isSelected
                        ? 'opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-800/40'
                        : 'hover:bg-indigo-50/50 dark:hover:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={u} size="sm" showStatus={true} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {u.name || (u.email ? u.email.split('@')[0] : 'User')}
                          </p>
                          {isMe && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                              You (Host)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </p>
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" /> Added
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 shrink-0">
                        <Plus className="w-3.5 h-3.5" /> Select
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Selected Users Chips / Cards */}
      {selectedUsers.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {selectedUsers.map((item, idx) => {
            const email = typeof item === 'string' ? item : item.email;
            const name = typeof item === 'object' && item.name ? item.name : email.split('@')[0];
            const isMe = myEmail && email.toLowerCase() === myEmail;

            return (
              <span
                key={email || idx}
                className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 shadow-xs animate-fadeIn"
              >
                <Mail className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="font-semibold truncate max-w-[140px]">{name}</span>
                {isMe && (
                  <span className="text-[9px] font-bold px-1 py-0.2 bg-indigo-200/60 dark:bg-indigo-800/60 rounded text-indigo-800 dark:text-indigo-200">
                    Host
                  </span>
                )}
                <span className="text-[10px] text-indigo-500/70 truncate max-w-[120px]">({email})</span>
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  title={`Remove ${email}`}
                  className="p-1 rounded-md hover:bg-indigo-200/50 dark:hover:bg-indigo-900/50 text-indigo-500 hover:text-indigo-800 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 italic">
          No participants added yet. Search registered users or enter email addresses above.
        </p>
      )}
    </div>
  );
};

export default UserSearchSelect;
