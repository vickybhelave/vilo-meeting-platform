import React, { useState, useEffect, useCallback } from 'react';
import { LogIn, X, AlertCircle } from 'lucide-react';
import { meetingService } from '../services/meetingService.js';

export const JoinMeetingModal = ({ isOpen, onClose, onJoinSuccess }) => {
  const [meetingCode, setMeetingCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset state when opened/closed
  useEffect(() => {
    if (isOpen) {
      setMeetingCode('');
      setError('');
      setLoading(false);
    }
  }, [isOpen]);

  const handleDigitPress = (digit) => {
    if (meetingCode.length < 6) {
      setMeetingCode((prev) => prev + digit);
      if (error) setError('');
    }
  };

  const handleClear = () => {
    setMeetingCode('');
    if (error) setError('');
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;

      // Extract 6-digit code or clean string from paste
      const digitsMatch = text.trim().match(/\d{6}/);
      if (digitsMatch) {
        setMeetingCode(digitsMatch[0]);
      } else {
        const cleaned = text.trim().replace(/^https?:\/\/[^\/]+\/(?:meet|meeting)\//, '').replace(/\D/g, '');
        if (cleaned) {
          setMeetingCode(cleaned.slice(0, 6));
        }
      }
      if (error) setError('');
    } catch (err) {
      console.warn('Clipboard read error:', err);
    }
  };

  const handleSubmit = useCallback(async (codeToJoin) => {
    const code = (codeToJoin || meetingCode).trim();
    if (!code) {
      setError('Please enter a 6-digit meeting code.');
      return;
    }

    const clean = code.replace(/^https?:\/\/[^\/]+\/(?:meet|meeting)\//, '').replace(/\s+/g, '').trim();
    if (/^\d+$/.test(clean) && clean.length !== 6) {
      setError('Meeting code must be 6 digits (e.g. 583921).');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const targetMeeting = await meetingService.getMeetingDetails(clean);

      if (!targetMeeting) {
        setError('Invalid meeting code or meeting does not exist. Please enter a valid code.');
        return;
      }

      if (targetMeeting.status === 'cancelled' || targetMeeting.status === 'ended') {
        setError('This meeting has ended.');
        return;
      }

      const finalCode = targetMeeting.meetingCode || targetMeeting.meetingId || clean;
      onJoinSuccess?.(finalCode);
      onClose?.();
    } catch (err) {
      setError('Invalid meeting code or meeting does not exist. Please enter a valid code.');
    } finally {
      setLoading(false);
    }
  }, [meetingCode, onJoinSuccess, onClose]);

  // Physical keyboard support when modal is active
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setMeetingCode((prev) => prev.slice(0, -1));
        if (error) setError('');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (meetingCode.length > 0) {
          handleSubmit(meetingCode);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, meetingCode, error, onClose, handleSubmit]);

  if (!isOpen) return null;

  const isComplete = meetingCode.length === 6;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      {/* Modal Dialog Card - EXACT Match to User's Quick Code Launcher Image */}
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl max-w-sm w-full p-4 sm:p-6 shadow-2xl relative select-none max-h-[calc(100vh-2rem)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: [->] QUICK CODE LAUNCHER  ... 6 digits  (and close button) */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <LogIn className="w-4 h-4 text-indigo-600 dark:text-indigo-400 stroke-[2.5]" />
            <h3 className="font-extrabold text-xs sm:text-sm tracking-wider uppercase text-slate-900 dark:text-white">
              QUICK CODE LAUNCHER
            </h3>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-slate-400 font-medium tracking-wide">
              6 digits
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 6-Digit Display Box: 0  0  0  0  0  0 */}
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl py-3 px-4 mb-4 text-center">
          <div className="flex items-center justify-center gap-3 sm:gap-4 tracking-widest font-mono text-xl sm:text-2xl font-extrabold">
            {Array.from({ length: 6 }).map((_, index) => {
              const char = meetingCode[index];
              return (
                <span
                  key={index}
                  className={`transition-colors duration-150 ${
                    char
                      ? 'text-slate-900 dark:text-white scale-105'
                      : 'text-slate-400/80 dark:text-slate-500 font-normal'
                  }`}
                >
                  {char || '0'}
                </span>
              );
            })}
          </div>
        </div>

        {/* Error Alert (if any) */}
        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-medium text-[11px]">{error}</span>
          </div>
        )}

        {/* Keypad 3x4: 1-9, Clear, 0, Paste */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5 mb-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigitPress(digit)}
              className="py-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-sm sm:text-base transition active:scale-95 shadow-2xs cursor-pointer"
            >
              {digit}
            </button>
          ))}

          {/* Row 4: Clear, 0, Paste */}
          <button
            type="button"
            onClick={handleClear}
            className="py-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs sm:text-sm transition active:scale-95 shadow-2xs cursor-pointer"
          >
            Clear
          </button>

          <button
            type="button"
            onClick={() => handleDigitPress('0')}
            className="py-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-sm sm:text-base transition active:scale-95 shadow-2xs cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            onClick={handlePaste}
            className="py-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 font-bold text-xs sm:text-sm transition active:scale-95 shadow-2xs cursor-pointer"
          >
            Paste
          </button>
        </div>

        {/* Action Button: [->] Jump Into Room */}
        <button
          type="button"
          disabled={loading || meetingCode.length === 0}
          onClick={() => handleSubmit()}
          className={`w-full py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.98] ${
            isComplete
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/30'
              : meetingCode.length > 0
              ? 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-indigo-500/20'
              : 'bg-indigo-300/80 dark:bg-indigo-900/60 text-white/90 dark:text-slate-300 cursor-not-allowed'
          }`}
        >
          <LogIn className="w-4 h-4 stroke-[2.5]" />
          <span>{loading ? 'Entering Room...' : 'Jump Into Room'}</span>
        </button>
      </div>
    </div>
  );
};

export default JoinMeetingModal;
