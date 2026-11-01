import React, { useState } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { Calendar, Plus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useMeetings } from '../hooks/useMeetings.js';
import MeetingCard from '../components/MeetingCard.jsx';
import MeetingDetailsModal from '../components/MeetingDetailsModal.jsx';
import EditMeetingModal from '../components/EditMeetingModal.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export const UpcomingMeetingsPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { onOpenSchedule } = useOutletContext();
  const { meetings, loading, refreshMeetings, updateMeeting, cancelMeeting } = useMeetings();

  const [detailsMeeting, setDetailsMeeting] = useState(null);
  const [editingMeeting, setEditingMeeting] = useState(null);

  const upcomingList = meetings?.upcoming || [];

  const handleJoin = (meetingIdOrCode) => {
    navigate(`/meet/${meetingIdOrCode}`);
  };

  const handleCancel = async (meetingId) => {
    try {
      await cancelMeeting(meetingId);
      await refreshMeetings();
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to cancel meeting');
    }
  };

  const handleSaveEdit = async (meetingId, payload) => {
    try {
      await updateMeeting(meetingId, payload);
      await refreshMeetings();
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to save changes');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Upcoming Meetings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            All meetings you have scheduled or been invited to attend
          </p>
        </div>

        <button
          onClick={() => navigate('/meetings/schedule')}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule New</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <LoadingSpinner size="md" text="Loading upcoming meetings..." />
        </div>
      ) : upcomingList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <Calendar className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No upcoming meetings
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-5">
            You don't have any scheduled sessions on your calendar right now.
          </p>
          <button
            onClick={() => navigate('/meetings/schedule')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition shadow-sm cursor-pointer"
          >
            Schedule a Meeting
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {upcomingList.map((m) => (
            <MeetingCard
              key={m._id || m.meetingId || m.meetingCode}
              meeting={m}
              currentUser={user}
              onJoin={handleJoin}
              onDetails={setDetailsMeeting}
              onEdit={setEditingMeeting}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}

      <MeetingDetailsModal
        isOpen={Boolean(detailsMeeting)}
        meeting={detailsMeeting}
        currentUser={user}
        onClose={() => setDetailsMeeting(null)}
        onJoin={handleJoin}
        onEdit={setEditingMeeting}
        onCancel={handleCancel}
      />

      <EditMeetingModal
        isOpen={Boolean(editingMeeting)}
        meeting={editingMeeting}
        onClose={() => setEditingMeeting(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
};

export default UpcomingMeetingsPage;
