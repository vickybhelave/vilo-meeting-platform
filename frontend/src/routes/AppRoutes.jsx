import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute.jsx';
import PublicRoute from './PublicRoute.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';
import UpcomingMeetingsPage from '../pages/UpcomingMeetingsPage.jsx';
import RecentMeetingsPage from '../pages/RecentMeetingsPage.jsx';
import MeetingHistoryPage from '../pages/MeetingHistoryPage.jsx';
import InvitationsPage from '../pages/InvitationsPage.jsx';
import SettingsPage from '../pages/SettingsPage.jsx';
import ScheduleMeetingPage from '../pages/ScheduleMeetingPage.jsx';
import MeetingRoomPage from '../pages/MeetingRoomPage.jsx';
import CalendarPage from '../pages/CalendarPage.jsx';
import AnalyticsPage from '../pages/AnalyticsPage.jsx';
import AdminPage from '../pages/AdminPage.jsx';
import MeetingSummaryPage from '../pages/MeetingSummaryPage.jsx';
import AboutPage from '../pages/AboutPage.jsx';
import DownloadPage from '../pages/DownloadPage.jsx';
import DirectDownloadPage from '../pages/DirectDownloadPage.jsx';
import SuperAdminRoute from './SuperAdminRoute.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { STORAGE_KEYS } from '../utils/constants.js';

/**
 * App Entry Point (/app):
 * - If user has an active session -> directly routes to Dashboard
 * - If unauthenticated -> redirects to Login with redirect to Dashboard
 */
const AppEntryPoint = () => {
  const { isAuthenticated } = useAuth();
  const hasToken =
    typeof window !== 'undefined' && Boolean(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN));

  if (hasToken || isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Navigate to="/login?redirect=/dashboard" replace />;
};

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Marketing & About Pages */}
      <Route path="/" element={<AboutPage />} />
      <Route path="/about" element={<AboutPage />} />

      {/* Vilo App Entry Route */}
      <Route path="/app" element={<AppEntryPoint />} />

      {/* Public Auth Routes */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <AuthLayout />
          </PublicRoute>
        }
      >
        <Route index element={<LoginPage />} />
      </Route>

      {/* Public Multi-Platform Download Center Routes */}
      <Route path="/download" element={<DownloadPage />} />
      <Route path="/download/windows" element={<DirectDownloadPage defaultPlatform="windows" />} />
      <Route path="/download/android" element={<DirectDownloadPage defaultPlatform="android" />} />
      <Route path="/download/ios" element={<DirectDownloadPage defaultPlatform="ios" />} />
      <Route path="/download/:platform" element={<DirectDownloadPage />} />

      {/* Protected Meeting Room Routes (Requires authenticated Google session) */}
      <Route
        path="/meet/:meetingId"
        element={
          <ProtectedRoute>
            <MeetingRoomPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/meeting/:meetingId"
        element={
          <ProtectedRoute>
            <MeetingRoomPage />
          </ProtectedRoute>
        }
      />

      {/* Protected Dashboard Routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="meetings/upcoming" element={<UpcomingMeetingsPage />} />
        <Route path="meetings/recent" element={<RecentMeetingsPage />} />
        <Route path="meetings/history" element={<MeetingHistoryPage />} />
        <Route path="history" element={<MeetingHistoryPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="meetings/schedule" element={<ScheduleMeetingPage />} />
        <Route path="schedule" element={<ScheduleMeetingPage />} />
        <Route path="invitations" element={<InvitationsPage />} />
        <Route path="meetings/:id/summary" element={<MeetingSummaryPage />} />
        <Route path="meeting-summary/:id" element={<MeetingSummaryPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
          path="admin"
          element={
            <SuperAdminRoute>
              <AdminPage />
            </SuperAdminRoute>
          }
        />
      </Route>

      {/* 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default AppRoutes;
