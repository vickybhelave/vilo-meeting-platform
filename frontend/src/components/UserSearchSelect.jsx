import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, X, User, Check, Mail, AlertCircle, Users } from 'lucide-react';
import { userService } from '../services/userService.js';
import UserAvatar from './UserAvatar.jsx';

export const UserSearchSelect = ({ selectedUsers = [], onSelectedChange }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [inputError, setInputError] = useState('');
  const containerRef = useRef(null);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
        setResults(users || []);
      } catch (err) {
        console.warn('User search notice:', err);
      } finally {
        setSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, dropdownOpen]);

  const handleSelectUser = (user) => {
    const userEmail = (user.email || '').toLowerCase().trim();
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
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 bg-white dark:bg-slate-900 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onFocus={() => {
              setDropdownOpen(true);
              setInputError('');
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
            placeholder="Type email address or search registered users..."
            className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query.trim() && (
            <button
              type="button"
              onClick={handleAddRawEmail}
              className="px-3 py-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shrink-0 cursor-pointer flex items-center gap-1"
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
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Searching registered users...
              </div>
            ) : results.length === 0 ? (
              <div className="p-4 text-center space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {query ? 'No registered user matches this search.' : 'Type an email address above.'}
                </p>
                {query.includes('@') && (
                  <button
                    type="button"
                    onClick={handleAddRawEmail}
                    className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                  >
                    Add "{query.trim()}" to invitation list
                  </button>
                )}
              </div>
            ) : (
              results.map((u) => {
                const userEmail = (u.email || '').toLowerCase();
                const isSelected = selectedUsers.some(
                  (sel) =>
                    (typeof sel === 'string' ? sel : sel.email).toLowerCase() === userEmail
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

            return (
              <span
                key={email || idx}
                className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 shadow-xs animate-fadeIn"
              >
                <Mail className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="font-semibold truncate max-w-[140px]">{name}</span>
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
