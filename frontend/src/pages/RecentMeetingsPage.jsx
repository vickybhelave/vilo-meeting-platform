import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useMeetings } from '../hooks/useMeetings.js';
import MeetingCard from '../components/MeetingCard.jsx';
import MeetingDetailsModal from '../components/MeetingDetailsModal.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export const RecentMeetingsPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { meetings, loading } = useMeetings();
  const [detailsMeeting, setDetailsMeeting] = useState(null);

  const recentList = meetings?.recent || [];

  const handleJoin = (meetingIdOrCode) => {
    navigate(`/meet/${meetingIdOrCode}`);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Recent Meetings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Recent calls and discussions you participated in
        </p>
      </div>

      {loading ? (
        <div className="py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <LoadingSpinner size="md" text="Loading recent meetings..." />
        </div>
      ) : recentList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <Clock className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No recent meetings
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
            After you host or join calls, your recent sessions will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {recentList.map((m) => (
            <MeetingCard
              key={m._id || m.meetingId || m.meetingCode}
              meeting={m}
              currentUser={user}
              isRecent={true}
              onJoin={handleJoin}
              onDetails={setDetailsMeeting}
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
      />
    </div>
  );
};

export default RecentMeetingsPage;
