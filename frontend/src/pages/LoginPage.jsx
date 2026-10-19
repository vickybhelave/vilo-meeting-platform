import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { isFirebaseConfigured } from '../services/firebase.js';
import { ViloLogoMark } from '../components/ViloLogo.jsx';

export const LoginPage = () => {
  const { loginWithGoogle, authError } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleGoogleClick = async () => {
    setLoading(true);
    setError(null);
    try {
      await loginWithGoogle();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('Login failed:', err);
      setError(typeof err === 'string' ? err : err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-8 sm:p-10 shadow-2xl shadow-indigo-950/40 text-center relative overflow-hidden">
      {/* Decorative top border gradient */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-pink-500" />

      {/* Vilo Brand Icon */}
      <div className="flex justify-center mb-5">
        <div className="w-20 h-20 rounded-3xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center p-3 shadow-2xl shadow-indigo-600/30">
          <ViloLogoMark className="w-full h-full drop-shadow-md" />
        </div>
      </div>

      {/* Headings with Signature Purple Dot on the i */}
      <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-2">
        Welcome to V<span className="relative inline-block">i<span className="absolute -top-[0.22em] left-1/2 -translate-x-1/2 w-[0.25em] h-[0.25em] rounded-full bg-[#8B5CF6] pointer-events-none shadow-sm shadow-purple-500/50" /></span>lo
      </h1>
      <p className="text-sm text-slate-400 mb-8 max-w-xs mx-auto">
        Ultra-low latency real-time video meetings & enterprise collaboration
      </p>

      {/* Error display if any */}
      {(error || authError) && (
        <div className="mb-6 p-3.5 rounded-2xl bg-rose-950/60 border border-rose-800/80 text-rose-300 text-xs flex items-center gap-2.5 text-left animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error || authError}</span>
        </div>
      )}

      {/* Firebase Status Badge */}
      <div className="mb-6 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs bg-slate-800/80 border border-slate-700/60 text-slate-300">
        <span className={`w-2 h-2 rounded-full ${isFirebaseConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-indigo-400'}`} />
        <span>{isFirebaseConfigured ? 'Firebase Google Auth Active' : 'Google Auth Ready (Firebase SDK)'}</span>
      </div>

      {/* Single Sign-In Action: ONLY Continue with Google */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 py-3.5 px-6 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm transition-all duration-200 shadow-lg shadow-black/20 hover:shadow-indigo-500/10 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed group cursor-pointer"
        >
          {loading ? (
            <LoadingSpinner size="sm" />
          ) : (
            <>
              {/* Google official SVG logo */}
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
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
              <span className="tracking-wide">Continue with Google</span>
            </>
          )}
        </button>
      </div>

      {/* Security note */}
      <div className="mt-8 pt-6 border-t border-slate-800/80 flex items-center justify-center gap-2 text-xs text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>Enterprise single sign-on powered by Firebase & MongoDB</span>
      </div>
    </div>
  );
};

export default LoginPage;
