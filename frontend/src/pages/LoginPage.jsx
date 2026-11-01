import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Users,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { ViloLogoMark, ViloWingedWordmark } from '../components/ViloLogo.jsx';
import JoinMeetingModal from '../components/JoinMeetingModal.jsx';

import { useLocation } from 'react-router-dom';
import { getValidatedRedirectUrl } from '../utils/urlValidator.js';

export const LoginPage = () => {
  const { loginWithGoogle, authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showJoinModal, setShowJoinModal] = useState(false);

  // Read return destination from URL query param, router state, or sessionStorage
  const searchParams = new URLSearchParams(location.search);
  const redirectParam =
    searchParams.get('redirect') ||
    location.state?.from?.pathname ||
    (typeof window !== 'undefined' ? sessionStorage.getItem('vilo_redirect_url') : null);

  const pendingMeetingTarget = getValidatedRedirectUrl(redirectParam);

  const handleGoogleClick = async () => {
    setLoading(true);
    setError(null);
    try {
      await loginWithGoogle();

      // Retrieve and validate target destination
      const target = pendingMeetingTarget || '/dashboard';
      try {
        sessionStorage.removeItem('vilo_redirect_url');
      } catch (e) {}

      navigate(target, { replace: true });
    } catch (err) {
      console.error('Login failed:', err);
      // Friendly message for cancelled or closed popups
      const isPopupClosed =
        err?.code === 'auth/popup-closed-by-user' ||
        err?.message?.includes('popup-closed-by-user');

      if (isPopupClosed) {
        setError('Sign-in cancelled. Please click the Google button to sign in and join your meeting.');
      } else {
        setError(typeof err === 'string' ? err : err.message || 'Authentication failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleJoinSuccess = (code) => {
    if (code) {
      navigate(`/meet/${code}`);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-gradient-to-br from-[#0a3899] via-[#02257d] to-[#01144a] lg:bg-white dark:lg:bg-[#0c0e14] selection:bg-blue-500 selection:text-white overflow-y-auto lg:overflow-hidden select-none">
      {/* ======================================================== */}
      {/* TOP / LEFT: Deep Royal Blue Brand & Features Showcase    */}
      {/* ======================================================== */}
      <div className="flex flex-col justify-between p-4 xs:p-6 sm:p-8 xl:p-12 2xl:p-14 pb-7 lg:pb-14 relative overflow-hidden bg-gradient-to-br from-[#0a3899] via-[#02257d] to-[#01144a] text-white shrink-0 lg:h-full">
        {/* Subtle Decorative Dot Matrix in Top-Right */}
        <div className="absolute top-4 right-4 lg:top-8 lg:right-8 grid grid-cols-6 gap-2 opacity-20 pointer-events-none select-none">
          {Array.from({ length: 36 }).map((_, i) => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-blue-300" />
          ))}
        </div>

        {/* Decorative Wave Glow Elements in Bottom-Right */}
        <div className="absolute -bottom-24 -right-24 w-[380px] h-[380px] rounded-full bg-blue-500/20 blur-3xl pointer-events-none select-none" />
        <div className="absolute -bottom-16 -right-16 w-72 h-72 rounded-tl-[160px] bg-gradient-to-tl from-blue-600/30 to-cyan-500/10 pointer-events-none select-none" />

        {/* Top Header Logo (Centered on mobile, left on desktop) */}
        <div className="flex items-center justify-center lg:justify-start gap-2.5 sm:gap-3 relative z-10 shrink-0 pt-1 lg:pt-0">
          <ViloLogoMark className="w-8 h-8 xs:w-9 xs:h-9 sm:w-11 sm:h-11 shrink-0 drop-shadow-md" />
          <ViloWingedWordmark variant="white" className="h-5.5 xs:h-6 sm:h-7.5 w-auto object-contain drop-shadow-sm" />
        </div>

        {/* Center Content Block - Fully Responsive */}
        <div className="my-auto py-2 sm:py-3 lg:py-2 relative z-10 max-w-lg mx-auto lg:mx-0 w-full">
          {/* Main Headline */}
          <h1 className="text-xl xs:text-2xl sm:text-[32px] xl:text-[38px] font-extrabold text-white leading-[1.2] mt-2 sm:mt-5 mb-3 sm:mb-6 xl:mb-7 tracking-tight text-center lg:text-left">
            Everything you need<br className="hidden xs:inline lg:inline" /> for great meetings
          </h1>

          {/* Mobile 2x2 Compact Feature Grid (lg:hidden) */}
          <div className="grid grid-cols-2 gap-2 xs:gap-2.5 text-left lg:hidden">
            {/* Feature 1 */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#092b77]/80 border border-blue-400/25 shadow-inner">
              <div className="w-7 h-7 xs:w-8 xs:h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                <Calendar className="w-3.5 h-3.5 xs:w-4 xs:h-4 text-white stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] xs:text-xs font-bold text-white truncate">Smart Scheduling</h3>
                <p className="text-[9px] xs:text-[10px] text-blue-200/80 truncate">Timely reminders</p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#092b77]/80 border border-blue-400/25 shadow-inner">
              <div className="w-7 h-7 xs:w-8 xs:h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 xs:w-4 xs:h-4 text-white stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] xs:text-xs font-bold text-white truncate">Collaboration</h3>
                <p className="text-[9px] xs:text-[10px] text-blue-200/80 truncate">Chat & screen share</p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#092b77]/80 border border-blue-400/25 shadow-inner">
              <div className="w-7 h-7 xs:w-8 xs:h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                <svg
                  className="w-3.5 h-3.5 xs:w-4 xs:h-4 text-white stroke-[1.8]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] xs:text-xs font-bold text-white truncate">AI Summaries</h3>
                <p className="text-[9px] xs:text-[10px] text-blue-200/80 truncate">Key takeaways</p>
              </div>
            </div>

            {/* Feature 4 */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#092b77]/80 border border-blue-400/25 shadow-inner">
              <div className="w-7 h-7 xs:w-8 xs:h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5 xs:w-4 xs:h-4 text-white stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] xs:text-xs font-bold text-white truncate">Meeting Insights</h3>
                <p className="text-[9px] xs:text-[10px] text-blue-200/80 truncate">Attendance & stats</p>
              </div>
            </div>
          </div>

          {/* Desktop Vertical Feature List (hidden on mobile, flex on lg:) */}
          <div className="hidden lg:flex flex-col space-y-4 xl:space-y-5 text-left">
            {/* Feature 1: Smart Scheduling & Reminders */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 xl:w-12 xl:h-12 rounded-2xl bg-[#092b77]/90 border border-blue-400/25 flex items-center justify-center shrink-0 shadow-inner">
                <Calendar className="w-5 h-5 text-white stroke-[1.8]" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-[15px] xl:text-base font-bold text-white tracking-tight">
                  Smart Scheduling & Reminders
                </h3>
                <p className="text-xs sm:text-[13px] text-blue-200/85 leading-relaxed font-normal">
                  Schedule meetings and stay on track with timely reminders.
                </p>
              </div>
            </div>

            {/* Feature 2: Real-Time Collaboration */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 xl:w-12 xl:h-12 rounded-2xl bg-[#092b77]/90 border border-blue-400/25 flex items-center justify-center shrink-0 shadow-inner">
                <Users className="w-5 h-5 text-white stroke-[1.8]" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-[15px] xl:text-base font-bold text-white tracking-tight">
                  Real-Time Collaboration
                </h3>
                <p className="text-xs sm:text-[13px] text-blue-200/85 leading-relaxed font-normal">
                  Chat, share your screen, and collaborate seamlessly.
                </p>
              </div>
            </div>

            {/* Feature 3: AI Meeting Summaries */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 xl:w-12 xl:h-12 rounded-2xl bg-[#092b77]/90 border border-blue-400/25 flex items-center justify-center shrink-0 shadow-inner">
                <svg
                  className="w-5 h-5 text-white stroke-[1.8]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <path d="M10 9l.5-1.5L12 7l-1.5-.5L10 5l-.5 1.5L8 7l1.5.5L10 9z" fill="currentColor" stroke="none" />
                </svg>
              </div>
              <div className="space-y-0.5">
                <h3 className="text-[15px] xl:text-base font-bold text-white tracking-tight">
                  AI Meeting Summaries
                </h3>
                <p className="text-xs sm:text-[13px] text-blue-200/85 leading-relaxed font-normal">
                  Get key discussion points, important takeaways, and action items after your meeting.
                </p>
              </div>
            </div>

            {/* Feature 4: Meeting Insights & Attendance */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 xl:w-12 xl:h-12 rounded-2xl bg-[#092b77]/90 border border-blue-400/25 flex items-center justify-center shrink-0 shadow-inner">
                <Clock className="w-5 h-5 text-white stroke-[1.8]" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-[15px] xl:text-base font-bold text-white tracking-tight">
                  Meeting Insights & Attendance
                </h3>
                <p className="text-xs sm:text-[13px] text-blue-200/85 leading-relaxed font-normal">
                  Review participant counts, attendance, meeting duration, and meeting history.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Empty bottom space to anchor layout */}
        <div className="h-1 lg:h-4 relative z-10 shrink-0" />
      </div>

      {/* ======================================================== */}
      {/* BOTTOM SHEET (MOBILE) / RIGHT COLUMN (DESKTOP)            */}
      {/* ======================================================== */}
      <div className="flex flex-col justify-center items-center px-4 xs:px-6 sm:px-12 lg:px-16 pt-5 xs:pt-6 pb-6 xs:pb-8 lg:py-8 bg-white dark:bg-[#0c0e14] relative rounded-t-[28px] xs:rounded-t-[34px] lg:rounded-none shadow-[0_-12px_40px_rgba(0,0,0,0.25)] lg:shadow-none -mt-3.5 lg:mt-0 z-20 shrink-0 lg:h-full lg:overflow-hidden">
        <div className="w-full max-w-[360px] sm:max-w-[420px] mx-auto text-center my-auto">
          {/* Top Centered Brand Logo */}
          <div className="flex items-center justify-center gap-2.5 mb-3 xs:mb-4 lg:mb-7">
            <ViloLogoMark className="w-9 h-9 xs:w-10 xs:h-10 sm:w-[50px] sm:h-[50px] shrink-0 drop-shadow-md" />
            <ViloWingedWordmark variant="brand" className="h-6 xs:h-7 sm:h-8.5 w-auto object-contain" />
          </div>

          {/* Welcome back / Join Meeting Header */}
          <h2 className="text-xl xs:text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white tracking-tight mb-1">
            {pendingMeetingTarget ? 'Join Meeting with Google' : 'Welcome back'}
          </h2>
          <p className="text-xs xs:text-sm text-slate-500 dark:text-slate-400 mb-4 xs:mb-5 lg:mb-8 font-normal">
            {pendingMeetingTarget
              ? 'Sign in with your Google account to access and join this meeting'
              : 'Sign in to continue to your account'}
          </p>

          {/* Error Alert Display */}
          {(error || authError) && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2.5 text-left animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error || authError}</span>
            </div>
          )}

          {/* Continue with Google Button */}
          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-xl xs:rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-900 dark:text-white font-bold text-sm xs:text-[15px] border-[1.5px] border-slate-300/90 hover:border-slate-400 dark:border-slate-600 dark:hover:border-slate-500 shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.1)] transition-all duration-150 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <LoadingSpinner size="sm" />
            ) : (
              <>
                {/* Official Google 4-Color SVG Logo */}
                <svg className="w-4.5 h-4.5 xs:w-5 xs:h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.03h3.88c2.27-2.09 3.66-5.17 3.66-9.12z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.03c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.27 21.43 7.34 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.13z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.27 2.57 1.25 6.58l4.03 3.13c.95-2.83 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Horizontal Divider with "or" */}
          <div className="relative my-3.5 xs:my-4.5 lg:my-7 flex items-center justify-center">
            <div className="w-full border-t border-slate-200 dark:border-slate-700" />
            <span className="absolute px-3 bg-white dark:bg-[#0c0e14] text-xs text-slate-500 dark:text-slate-400 font-medium">
              or
            </span>
          </div>

          {/* Secondary Action: Use meeting code to join */}
          <div>
            <button
              type="button"
              onClick={() => setShowJoinModal(true)}
              className="text-xs xs:text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition cursor-pointer"
            >
              Use meeting code to join
            </button>
          </div>

          {/* Download Center Banner Link */}
          <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 text-center">
            <Link
              to="/download"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-500 transition"
            >
              <span>Download Vilo for Windows, Android & iPhone</span>
              <span>&rarr;</span>
            </Link>
          </div>

          {/* Footer Terms & Privacy */}
          <div className="mt-4 xs:mt-5 lg:mt-10 text-[11px] xs:text-xs text-slate-500 dark:text-slate-400 font-medium space-y-0.5 text-center">
            <p>By continuing, you agree to VILO's</p>
            <p>
              <a
                href="#terms"
                onClick={(e) => {
                  e.preventDefault();
                  alert('VILO Terms of Service: Standard enterprise video conferencing terms apply.');
                }}
                className="text-blue-600 hover:underline dark:text-blue-400 font-medium"
              >
                Terms of Service
              </a>
              {' and '}
              <a
                href="#privacy"
                onClick={(e) => {
                  e.preventDefault();
                  alert('VILO Privacy Policy: We protect your meeting data and identity privacy.');
                }}
                className="text-blue-600 hover:underline dark:text-blue-400 font-medium"
              >
                Privacy Policy
              </a>
            </p>
          </div>
        </div>
      </div>

      {/* Modal for Joining via Meeting Code */}
      <JoinMeetingModal
        isOpen={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        onJoinSuccess={handleJoinSuccess}
      />
    </div>
  );
};

export default LoginPage;
