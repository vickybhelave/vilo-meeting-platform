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
import NotFoundPage from '../pages/NotFoundPage.jsx';

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Root redirect */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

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

      {/* Direct Meeting Room Route /meet/:meetingId */}
      <Route
        path="/meet/:meetingId"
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
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default AppRoutes;
