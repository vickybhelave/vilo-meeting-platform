import React, { useState, useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import AppRoutes from './routes/AppRoutes.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import SplashScreen, {
  hasSeenSplashInSession,
  markSplashSeenInSession,
} from './components/SplashScreen.jsx';

export default function App() {
  const [showSplash, setShowSplash] = useState(() => !hasSeenSplashInSession());
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    if (!showSplash) return;

    let fadeTimer = null;
    // Animate smoothly over exactly 3 seconds (3000ms)
    const timer = setTimeout(() => {
      setIsFadingOut(true);
      // Subtle 400ms fade transition out
      fadeTimer = setTimeout(() => {
        markSplashSeenInSession();
        setShowSplash(false);
      }, 400);
    }, 3000);

    return () => {
      clearTimeout(timer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [showSplash]);

  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ErrorBoundary>
            {showSplash && <SplashScreen isFadingOut={isFadingOut} />}
            <div
              className={`w-full min-h-screen transition-opacity duration-400 ease-out ${
                showSplash && !isFadingOut
                  ? 'opacity-0 pointer-events-none'
                  : 'opacity-100 pointer-events-auto'
              }`}
            >
              <AppRoutes />
            </div>
          </ErrorBoundary>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
