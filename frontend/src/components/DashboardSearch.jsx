import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Video,
  User,
  Calendar,
  Clock,
  ArrowRight,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { searchService } from '../services/searchService.js';
import UserAvatar from './UserAvatar.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatTime, formatDate } from '../utils/dateFormatter.js';

export const DashboardSearch = ({ onSelectMeeting, onSelectUser }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Debounced Search Effect
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const timer = setTimeout(async () => {
      try {
        const data = await searchService.search(trimmed);
        setResults(data);
        setIsOpen(true);
      } catch (err) {
        console.error('Search error:', err);
        setError('Failed to fetch search results. Please check network connection.');
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleClear = () => {
    setQuery('');
    setResults(null);
    setError('');
    inputRef.current?.focus();
  };

  const handleCopy = (e, code) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleJoin = (meetingIdOrCode) => {
    setIsOpen(false);
    navigate(`/meet/${meetingIdOrCode}`);
  };

  const totalResults = results?.total || 0;

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Search Bar Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            if (query.trim()) setIsOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder="Search meetings by title, 6-digit code (e.g. 583921), meeting ID, or users..."
          className="w-full pl-11 pr-10 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-sm transition"
        />

        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            title="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown Results Box */}
      {isOpen && query.trim() && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl z-50 overflow-hidden max-h-[480px] flex flex-col animate-fadeIn">
          {/* Header */}
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Search results for "<strong>{query.trim()}</strong>"
            </span>
            {loading ? (
              <span className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-semibold">
                <RefreshCw className="w-3 h-3 animate-spin" /> Searching...
              </span>
            ) : (
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {totalResults} found
              </span>
            )}
          </div>

          <div className="overflow-y-auto p-3 sm:p-4 space-y-4 flex-1">
            {/* 1. LOADING STATE */}
            {loading && !results && (
              <div className="py-8 space-y-3">
                <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
                <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
                <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
              </div>
            )}

            {/* 2. ERROR STATE */}
            {error && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  onClick={() => {
                    setError('');
                    setLoading(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-200 dark:bg-rose-800 text-rose-900 dark:text-rose-100 font-semibold hover:opacity-90 transition cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* 3. EMPTY STATE */}
            {!loading && !error && totalResults === 0 && (
              <div className="py-10 text-center text-slate-400 space-y-2">
                <Search className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No matching meetings or users found
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Try checking for typos or searching by 9-digit meeting code, meeting title, or user email.
                </p>
              </div>
            )}

            {/* 4. RESULTS STATE */}
            {!loading && results && (
              <>
                {/* Meeting IDs Exact/Direct Matches */}
                {results.meetingIds?.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                      Direct Meeting ID Matches ({results.meetingIds.length})
                    </span>
                    <div className="space-y-1.5">
                      {results.meetingIds.map((m) => (
                        <div
                          key={m._id || m.meetingId || m.meetingCode}
                          onClick={() => handleJoin(m.meetingCode || m.meetingId)}
                          className="flex items-center justify-between p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/60 hover:bg-indigo-100/60 transition cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <Video className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {m.title}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                                <span>Code: {m.meetingCode}</span>
                                <span>•</span>
                                <span>ID: {m.meetingId}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center gap-1 group-hover:scale-105 transition"
                          >
                            <span>Join</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Meetings by Title & Description */}
                {results.meetings?.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                      Meetings ({results.meetings.length})
                    </span>
                    <div className="space-y-1.5">
                      {results.meetings.map((m) => (
                        <div
                          key={m._id || m.meetingId || m.meetingCode}
                          onClick={() => {
                            setIsOpen(false);
                            onSelectMeeting ? onSelectMeeting(m) : handleJoin(m.meetingCode || m.meetingId);
                          }}
                          className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                              <Calendar className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {m.title}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {formatDate(m.scheduledDate)} at {formatTime(m.scheduledDate)} • Host: {m.hostName || 'Host'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                m.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400'
                              }`}
                            >
                              {m.status || 'upcoming'}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleJoin(m.meetingCode || m.meetingId);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                            >
                              <span>Enter</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Users by Name & Email */}
                {results.users?.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                      Users ({results.users.length})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {results.users.map((u) => (
                        <div
                          key={u.firebaseUid || u.email}
                          onClick={() => {
                            setIsOpen(false);
                            onSelectUser && onSelectUser(u);
                          }}
                          className="flex items-center justify-between p-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar user={u} size="sm" showStatus={true} />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {u.name}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>
                          <StatusBadge status={u.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardSearch;
