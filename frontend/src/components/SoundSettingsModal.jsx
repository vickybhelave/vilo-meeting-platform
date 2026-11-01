import React, { useState, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  Bell,
  BellOff,
  UserPlus,
  Hand,
  MessageSquare,
  PlaySquare,
  StopCircle,
  Play,
  X,
  RotateCcw,
  Sliders,
  Check,
} from 'lucide-react';
import soundService from '../services/soundService.js';

export const SoundSettingsModal = ({ isOpen, onClose }) => {
  const [preferences, setPreferences] = useState(() => soundService.loadPreferences());
  const [activeTest, setActiveTest] = useState(null);
  const [testError, setTestError] = useState(null);

  useEffect(() => {
    // Sync with soundService preference updates
    const unsubscribe = soundService.subscribe((newPrefs) => {
      setPreferences(newPrefs);
    });
    return () => unsubscribe();
  }, []);

  if (!isOpen) return null;

  const handleToggleMaster = () => {
    const updated = { enabled: !preferences.enabled };
    soundService.savePreferences(updated);
  };

  const handleToggleCategory = (key) => {
    soundService.savePreferences({ [key]: !preferences[key] });
  };

  const handleVolumeChange = (e) => {
    const vol = parseFloat(e.target.value);
    soundService.savePreferences({ volume: vol });
  };

  const handleTestSound = async (type) => {
    setActiveTest(type);
    setTestError(null);
    try {
      await soundService.testSound(type);
    } catch (err) {
      setTestError(err.message || 'Failed to play audio preview');
      setTimeout(() => setTestError(null), 4000);
    } finally {
      setTimeout(() => {
        setActiveTest((curr) => (curr === type ? null : curr));
      }, 900);
    }
  };

  const handleResetDefaults = () => {
    soundService.savePreferences({
      enabled: true,
      notificationsEnabled: true,
      invitationsEnabled: true,
      remindersEnabled: true,
      joinLeaveEnabled: true,
      handRaiseEnabled: true,
      chatMessagesEnabled: true,
      meetingLifecycleEnabled: true,
      volume: 0.75,
    });
  };

  const volumePercent = Math.round((preferences.volume ?? 0.75) * 100);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div
        className="w-full max-w-lg bg-[#202124] border border-white/10 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-5 text-white max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Meeting Sound Settings</h3>
              <p className="text-xs text-slate-400">Configure real-time audio notifications</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preview error message banner */}
        {testError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
            <span className="font-semibold">Audio Notice:</span>
            <span>{testError}</span>
          </div>
        )}

        {/* Master Sound Switch */}
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#28292a] border border-white/5">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition ${
              preferences.enabled ? 'bg-indigo-600/30 text-indigo-300' : 'bg-slate-800 text-slate-500'
            }`}>
              {preferences.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </div>
            <div>
              <span className="text-sm font-medium text-white block">Audible Alerts</span>
              <span className="text-[11px] text-slate-400">Master audio notifications toggle</span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.enabled}
              onChange={handleToggleMaster}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
          </label>
        </div>

        {/* Sound Types Sub-Toggles */}
        <div className={`space-y-2.5 transition-opacity duration-200 ${preferences.enabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          {/* Join Chime */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#28292a]/80 hover:bg-[#28292a] border border-white/5 transition">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <div className="min-w-0 truncate">
                <span className="text-xs font-medium text-white block truncate">Participant Joined</span>
                <span className="text-[10px] text-slate-400 truncate block">/sounds/participant-joined.mp3</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleTestSound('participant-joined')}
                className={`px-2 py-1 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeTest === 'participant-joined' ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 ring-1 ring-indigo-500' : ''
                }`}
                title="Preview participant joined chime"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Test</span>
              </button>
              <label className="relative inline-flex items-center cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={preferences.joinLeaveEnabled}
                  onChange={() => handleToggleCategory('joinLeaveEnabled')}
                  disabled={!preferences.enabled}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          {/* Hand Raise Sounds */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#28292a]/80 hover:bg-[#28292a] border border-white/5 transition">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0">
                <Hand className="w-4 h-4" />
              </div>
              <div className="min-w-0 truncate">
                <span className="text-xs font-medium text-white block truncate">Hand Raised</span>
                <span className="text-[10px] text-slate-400 truncate block">/sounds/hand-raise.mp3</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleTestSound('hand-raise')}
                className={`px-2 py-1 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeTest === 'hand-raise' ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 ring-1 ring-indigo-500' : ''
                }`}
                title="Preview hand raise chime"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Test</span>
              </button>
              <label className="relative inline-flex items-center cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={preferences.handRaiseEnabled}
                  onChange={() => handleToggleCategory('handRaiseEnabled')}
                  disabled={!preferences.enabled}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          {/* Chat Message Sound */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#28292a]/80 hover:bg-[#28292a] border border-white/5 transition">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0 truncate">
                <span className="text-xs font-medium text-white block truncate">In-Meeting Chat</span>
                <span className="text-[10px] text-slate-400 truncate block">/sounds/message.mp3</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleTestSound('message')}
                className={`px-2 py-1 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeTest === 'message' ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 ring-1 ring-indigo-500' : ''
                }`}
                title="Preview chat message sound"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Test</span>
              </button>
              <label className="relative inline-flex items-center cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={preferences.chatMessagesEnabled}
                  onChange={() => handleToggleCategory('chatMessagesEnabled')}
                  disabled={!preferences.enabled}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          {/* Meeting Start & Ended */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#28292a]/80 hover:bg-[#28292a] border border-white/5 transition">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                <PlaySquare className="w-4 h-4" />
              </div>
              <div className="min-w-0 truncate">
                <span className="text-xs font-medium text-white block truncate">Meeting Lifecycle</span>
                <span className="text-[10px] text-slate-400 truncate block">Start & Ended chimes</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleTestSound('meeting-start')}
                className={`px-2 py-1 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeTest === 'meeting-start' ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 ring-1 ring-indigo-500' : ''
                }`}
                title="Preview meeting start chime"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Start</span>
              </button>
              <button
                type="button"
                onClick={() => handleTestSound('meeting-ended')}
                className={`px-2 py-1 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeTest === 'meeting-ended' ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 ring-1 ring-indigo-500' : ''
                }`}
                title="Preview meeting ended chime"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>End</span>
              </button>
              <label className="relative inline-flex items-center cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={preferences.meetingLifecycleEnabled}
                  onChange={() => handleToggleCategory('meetingLifecycleEnabled')}
                  disabled={!preferences.enabled}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Volume Slider */}
        <div className={`p-3.5 rounded-2xl bg-[#28292a] border border-white/5 space-y-2 transition-opacity duration-200 ${preferences.enabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              {preferences.volume > 0 ? <Volume2 className="w-4 h-4 text-indigo-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
              <span>Notification Volume</span>
            </div>
            <span className="text-xs font-semibold text-indigo-400 font-mono">
              {volumePercent}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={preferences.volume ?? 0.75}
            onChange={handleVolumeChange}
            disabled={!preferences.enabled}
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
          />
        </div>

        {/* Footer Note & Reset */}
        <div className="pt-2 flex items-center justify-between text-slate-400 text-[11px] border-t border-white/10">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 text-slate-400 hover:text-white transition cursor-pointer"
            title="Reset to default sound settings"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <span className="text-[10px] text-slate-500">
            Native MP3 audio engine
          </span>
        </div>
      </div>
    </div>
  );
};

export default SoundSettingsModal;
