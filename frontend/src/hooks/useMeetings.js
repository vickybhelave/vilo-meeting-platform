import { useState, useEffect, useCallback } from 'react';
import { meetingService } from '../services/meetingService.js';

export const useMeetings = () => {
  const [meetings, setMeetings] = useState({
    today: [],
    upcoming: [],
    recent: [],
    missed: [],
    all: [],
  });
  const [invitations, setInvitations] = useState({
    all: [],
    pending: [],
    accepted: [],
    declined: [],
    unreadCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        meetingService.getMeetings(),
        meetingService.getInvitations(),
      ]);

      const meetingsData = results[0].status === 'fulfilled' ? results[0].value : null;
      const invitesData = results[1].status === 'fulfilled' ? results[1].value : null;

      if (results[0].status === 'rejected') {
        console.warn('Meetings fetch notice:', results[0].reason?.message || results[0].reason);
      }
      if (results[1].status === 'rejected') {
        console.warn('Invitations fetch notice:', results[1].reason?.message || results[1].reason);
      }

      setMeetings(
        meetingsData || { today: [], upcoming: [], recent: [], missed: [], all: [] }
      );

      // Handle array or categorized object
      if (Array.isArray(invitesData)) {
        const pending = invitesData.filter((i) => i.status === 'pending');
        setInvitations({
          all: invitesData,
          pending,
          accepted: invitesData.filter((i) => i.status === 'accepted'),
          declined: invitesData.filter((i) => i.status === 'declined'),
          unreadCount: pending.length,
        });
      } else if (invitesData && typeof invitesData === 'object') {
        setInvitations({
          all: invitesData.all || [],
          pending: invitesData.pending || [],
          accepted: invitesData.accepted || [],
          declined: invitesData.declined || [],
          unreadCount: invitesData.unreadCount || (invitesData.pending?.length || 0),
        });
      }
    } catch (err) {
      console.error('Error fetching meetings:', err);
      setError(typeof err === 'string' ? err : err.message || 'Failed to fetch meetings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const createInstantMeeting = async (title, description, settings) => {
    const meeting = await meetingService.createInstantMeeting(title, description, settings);
    await fetchMeetings();
    return meeting;
  };

  const scheduleMeeting = async (data) => {
    const meeting = await meetingService.scheduleMeeting(data);
    await fetchMeetings();
    return meeting;
  };

  const updateMeeting = async (id, data) => {
    const updated = await meetingService.updateMeeting(id, data);
    await fetchMeetings();
    return updated;
  };

  const cancelMeeting = async (id, options = {}) => {
    const cancelled = await meetingService.cancelMeeting(id, options);
    await fetchMeetings();
    return cancelled;
  };

  const respondToInvitation = async (id, status) => {
    const res = await meetingService.respondToInvitation(id, status);
    await fetchMeetings();
    return res;
  };

  const sendInvitations = async (meetingId, invitees) => {
    const res = await meetingService.sendInvitations(meetingId, invitees);
    await fetchMeetings();
    return res;
  };

  return {
    meetings,
    invitations,
    loading,
    error,
    refreshMeetings: fetchMeetings,
    createInstantMeeting,
    scheduleMeeting,
    updateMeeting,
    cancelMeeting,
    respondToInvitation,
    sendInvitations,
    getMeetingDetails: meetingService.getMeetingDetails,
  };
};
