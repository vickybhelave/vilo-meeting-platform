import React from 'react';
import { ViloLogoMark, ViloWingedWordmark } from './ViloLogo.jsx';
import { Lock } from 'lucide-react';

/**
 * In-memory flag tracking whether splash screen has completed in the current page session.
 * Resets on full page reload / refresh or new tab, but persists across internal SPA routing.
 */
let sessionSplashShown = false;

export const hasSeenSplashInSession = () => sessionSplashShown;

export const markSplashSeenInSession = () => {
  sessionSplashShown = true;
};

export const resetSplashSession = () => {
  sessionSplashShown = false;
};

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    sessionSplashShown = false;
  });
}

/**
 * WhatsApp-Style Minimal 3-Second Splash Screen Component
 * - Centered Vilo 3D Camera Ribbon Logo Mark + Winged VILO Wordmark
 * - Thin horizontal loading line smoothly animating from 0% to 100% over 3 seconds
 * - Subtle bottom end-to-end encryption tag
 * - Smooth fade transition out on completion
 */
export const SplashScreen = ({ isFadingOut = false }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Vilo Meeting Platform"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#090d16] select-none overflow-hidden transition-all duration-400 ease-out ${
        isFadingOut
          ? 'opacity-0 scale-[1.01] pointer-events-none'
          : 'opacity-100 scale-100 pointer-events-auto'
      }`}
    >
      {/* Subtle Ambient Radial Lighting in Center */}
      <div
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.12)_0%,rgba(9,13,22,1)_75%)] pointer-events-none"
        aria-hidden="true"
      />

      {/* Center Brand Identity Container */}
      <div className="relative z-10 flex flex-col items-center text-center px-4 -mt-6 sm:-mt-8">
        {/* Camera Ribbon Logo Mark with Ambient Glow */}
        <div className="relative mb-4 sm:mb-5">
          <div
            className="absolute -inset-5 bg-gradient-to-r from-violet-600/25 via-indigo-600/30 to-blue-600/25 rounded-full blur-2xl pointer-events-none"
            aria-hidden="true"
          />
          <ViloLogoMark className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 drop-shadow-[0_12px_28px_rgba(79,70,229,0.38)]" />
        </div>

        {/* Aerodynamic Winged VILO Wordmark */}
        <div className="mb-8 sm:mb-10 drop-shadow-md">
          <ViloWingedWordmark
            variant="white"
            className="h-7 sm:h-8.5 w-auto object-contain"
          />
        </div>

        {/* WhatsApp-Style Thin Horizontal Loading Line Container */}
        <div
          className="w-52 sm:w-64 h-[3.5px] bg-slate-800/80 rounded-full overflow-hidden relative shadow-inner"
          aria-hidden="true"
        >
          {/* Animated Progress Fill: 0% to 100% over 3.0 seconds */}
          <div
            className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400 rounded-full shadow-[0_0_10px_rgba(99,102,241,0.55)]"
            style={{
              animation: 'viloSplashProgress 3s cubic-bezier(0.25, 0.1, 0.25, 1) forwards',
              willChange: 'width',
            }}
          />
        </div>
      </div>

      {/* WhatsApp-Style Minimal Footer: End-to-end encrypted */}
      <div
        className="absolute bottom-8 sm:bottom-10 z-10 flex items-center gap-2 text-[11px] sm:text-xs font-medium text-slate-400/90 tracking-wide select-none"
        aria-hidden="true"
      >
        <Lock className="w-3.5 h-3.5 text-indigo-400/95 stroke-[2.2]" />
        <span>End-to-end encrypted video platform</span>
      </div>

      {/* Dedicated CSS Keyframes for the 3-Second Loading Line */}
      <style>{`
        @keyframes viloSplashProgress {
          0% {
            width: 0%;
          }
          100% {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
};

export default SplashScreen;
