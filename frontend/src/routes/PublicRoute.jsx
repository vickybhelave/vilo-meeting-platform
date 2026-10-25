import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="h-screen w-full bg-[#0c0e14] flex items-center justify-center overflow-hidden">
        <LoadingSpinner size="lg" text="Checking session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="w-full h-screen overflow-hidden animate-fadeIn">
      {children}
    </div>
  );
};

export default PublicRoute;
