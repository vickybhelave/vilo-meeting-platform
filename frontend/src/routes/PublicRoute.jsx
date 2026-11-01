import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { getValidatedRedirectUrl } from '../utils/urlValidator.js';

export const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="h-screen w-full bg-[#0c0e14] flex items-center justify-center overflow-hidden">
        <LoadingSpinner size="lg" text="Checking session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    // If an authenticated user arrives at /login, check if there was a return meeting destination
    const searchParams = new URLSearchParams(location.search);
    const redirectParam =
      searchParams.get('redirect') ||
      location.state?.from?.pathname ||
      (typeof window !== 'undefined' ? sessionStorage.getItem('vilo_redirect_url') : null);

    const safeTarget = getValidatedRedirectUrl(redirectParam);
    if (safeTarget) {
      try {
        sessionStorage.removeItem('vilo_redirect_url');
      } catch (e) {}
      return <Navigate to={safeTarget} replace />;
    }

    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="w-full h-screen overflow-hidden animate-fadeIn">
      {children}
    </div>
  );
};

export default PublicRoute;
