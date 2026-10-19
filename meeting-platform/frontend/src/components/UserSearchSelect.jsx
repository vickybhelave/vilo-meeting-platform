import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, X, User, Check, Mail } from 'lucide-react';
import { userService } from '../services/userService.js';
import UserAvatar from './UserAvatar.jsx';

export const UserSearchSelect = ({ selectedUsers = [], onSelectedChange }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch matching users as user types
  useEffect(() => {
    if (!dropdownOpen && !query) return;

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const users = await userService.searchUsers(query);
        setResults(users);
      } catch (err) {
        console.warn('User search notice:', err);
      } finally {
        setSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, dropdownOpen]);

  const handleSelectUser = (user) => {
    const alreadySelected = selectedUsers.some(
      (u) =>
        (typeof u === 'string' && u.toLowerCase() === user.email.toLowerCase()) ||
        u.email?.toLowerCase() === user.email.toLowerCase()
    );

    if (!alreadySelected) {
      onSelectedChange([...selectedUsers, user]);
    }
    setQuery('');
    setDropdownOpen(false);
  };

  const handleAddRawEmail = () => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed && trimmed.includes('@')) {
      const alreadySelected = selectedUsers.some(
        (u) => (typeof u === 'string' ? u : u.email).toLowerCase() === trimmed
      );
      if (!alreadySelected) {
        onSelectedChange([
          ...selectedUsers,
          { email: trimmed, name: trimmed.split('@')[0], firebaseUid: '' },
        ]);
        setQuery('');
        setDropdownOpen(false);
      }
    }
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
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        Invite Participants (Search Registered Users)
      </label>

      {/* Search Input Box */}
      <div className="relative">
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddRawEmail();
              }
            }}
            placeholder="Search by user name or email..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query.includes('@') && (
            <button
              type="button"
              onClick={handleAddRawEmail}
              className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900 transition shrink-0"
            >
              Add Email
            </button>
          )}
        </div>

        {/* Dropdown Results */}
        {dropdownOpen && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Searching registered users...
              </div>
            ) : results.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {query ? 'No matching registered users found.' : 'No other users yet.'}
                </p>
                {query.includes('@') && (
                  <button
                    type="button"
                    onClick={handleAddRawEmail}
                    className="mt-2 text-xs text-indigo-600 dark:text-indigo-400 font-medium hover:underline"
                  >
                    Invite "{query}" by email
                  </button>
                )}
              </div>
            ) : (
              results.map((u) => {
                const isSelected = selectedUsers.some(
                  (sel) =>
                    (typeof sel === 'string' ? sel : sel.email).toLowerCase() ===
                    u.email.toLowerCase()
                );

                return (
                  <button
                    key={u.firebaseUid || u.email}
                    type="button"
                    onClick={() => handleSelectUser(u)}
                    disabled={isSelected}
                    className={`w-full text-left p-3 flex items-center justify-between gap-3 transition ${
                      isSelected
                        ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-800/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={u} size="sm" showStatus={true} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {u.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </p>
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Added
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5">
                        <Plus className="w-3.5 h-3.5" /> Invite
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Selected Users Chips */}
      {selectedUsers.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {selectedUsers.map((item, idx) => {
            const email = typeof item === 'string' ? item : item.email;
            const name = typeof item === 'object' && item.name ? item.name : email;

            return (
              <span
                key={email || idx}
                className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-xl text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 shadow-sm animate-fadeIn"
              >
                <Mail className="w-3 h-3 text-indigo-500" />
                <span className="font-medium truncate max-w-[150px]">{name}</span>
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  className="p-0.5 rounded-md hover:bg-indigo-200/50 dark:hover:bg-indigo-900/50 text-indigo-500 hover:text-indigo-700 dark:hover:text-white transition"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default UserSearchSelect;
