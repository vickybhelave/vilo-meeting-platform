import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

import { getValidatedRedirectUrl } from '../utils/urlValidator.js';

export const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <LoadingSpinner size="lg" text="Authenticating session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    const fullPath = location.pathname + location.search;
    const validated = getValidatedRedirectUrl(fullPath) || fullPath;

    // Persist intended destination across page reloads or OAuth redirects
    try {
      sessionStorage.setItem('vilo_redirect_url', validated);
    } catch (e) {}

    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(validated)}`}
        state={{ from: location }}
        replace
      />
    );
  }

  return children;
};

export default ProtectedRoute;
