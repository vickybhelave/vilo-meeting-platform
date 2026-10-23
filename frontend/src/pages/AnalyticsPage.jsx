import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  TrendingUp,
  Download,
  AlertCircle,
  RefreshCw,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import analyticsService from '../services/analyticsService.js';
import AnalyticsOverviewCards from '../components/analytics/AnalyticsOverviewCards.jsx';
import AnalyticsCharts from '../components/analytics/AnalyticsCharts.jsx';
import AttendanceAnalyticsSection from '../components/analytics/AttendanceAnalyticsSection.jsx';
import PollAnalyticsSection from '../components/analytics/PollAnalyticsSection.jsx';
import MeetingAnalyticsTable from '../components/analytics/MeetingAnalyticsTable.jsx';
import DateRangeSelector from '../components/analytics/DateRangeSelector.jsx';
import MeetingDetailModal from '../components/analytics/MeetingDetailModal.jsx';

export const AnalyticsPage = () => {
  // Filters state
  const [timeframe, setTimeframe] = useState('30d');
  const [customRange, setCustomRange] = useState({ startDate: '', endDate: '' });
  const [role, setRole] = useState('all');

  // Table specific state
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);

  // Drilldown modal
  const [selectedMeetingId, setSelectedMeetingId] = useState(null);

  // Data states
  const [overviewData, setOverviewData] = useState(null);
  const [trendsData, setTrendsData] = useState(null);
  const [pollsData, setPollsData] = useState(null);
  const [tableData, setTableData] = useState(null);

  // Loading states
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingTrends, setLoadingTrends] = useState(true);
  const [loadingPolls, setLoadingPolls] = useState(true);
  const [loadingTable, setLoadingTable] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Error states
  const [errorOverview, setErrorOverview] = useState(null);
  const [errorTrends, setErrorTrends] = useState(null);
  const [errorPolls, setErrorPolls] = useState(null);
  const [errorTable, setErrorTable] = useState(null);

  const getQueryPayload = useCallback(() => {
    const payload = { timeframe, role };
    if (timeframe === 'custom' && customRange.startDate && customRange.endDate) {
      payload.startDate = customRange.startDate;
      payload.endDate = customRange.endDate;
    }
    return payload;
  }, [timeframe, customRange, role]);

  // Load Overview Data
  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setErrorOverview(null);
    try {
      const res = await analyticsService.getOverview(getQueryPayload());
      setOverviewData(res);
    } catch (err) {
      setErrorOverview(err?.response?.data?.message || err?.message || 'Failed to load overview');
    } finally {
      setLoadingOverview(false);
    }
  }, [getQueryPayload]);

  // Load Trends Data
  const loadTrends = useCallback(async () => {
    setLoadingTrends(true);
    setErrorTrends(null);
    try {
      const res = await analyticsService.getTrends(getQueryPayload());
      setTrendsData(res);
    } catch (err) {
      setErrorTrends(err?.response?.data?.message || err?.message || 'Failed to load trends');
    } finally {
      setLoadingTrends(false);
    }
  }, [getQueryPayload]);

  // Load Polls Data
  const loadPolls = useCallback(async () => {
    setLoadingPolls(true);
    setErrorPolls(null);
    try {
      const res = await analyticsService.getPolls(getQueryPayload());
      setPollsData(res);
    } catch (err) {
      setErrorPolls(err?.response?.data?.message || err?.message || 'Failed to load polls');
    } finally {
      setLoadingPolls(false);
    }
  }, [getQueryPayload]);

  // Load Table Data
  const loadTable = useCallback(async () => {
    setLoadingTable(true);
    setErrorTable(null);
    try {
      const payload = {
        ...getQueryPayload(),
        search,
        status,
        sortBy,
        sortOrder,
        page,
        limit,
      };
      const res = await analyticsService.getMeetingsTable(payload);
      setTableData(res);
    } catch (err) {
      setErrorTable(err?.response?.data?.message || err?.message || 'Failed to load meetings table');
    } finally {
      setLoadingTable(false);
    }
  }, [getQueryPayload, search, status, sortBy, sortOrder, page, limit]);

  // Initial and reactive fetch on filter change
  useEffect(() => {
    loadOverview();
    loadTrends();
    loadPolls();
  }, [loadOverview, loadTrends, loadPolls]);

  // Table fetch
  useEffect(() => {
    loadTable();
  }, [loadTable]);

  // Manual Refresh
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([loadOverview(), loadTrends(), loadPolls(), loadTable()]);
    setIsRefreshing(false);
  };

  // CSV Export handler
  const handleExportCsv = () => {
    const meetings = tableData?.meetings || [];
    if (meetings.length === 0) {
      alert('No meeting data to export for the selected filters.');
      return;
    }

    const headers = [
      'Meeting ID',
      'Title',
      'Status',
      'Date',
      'Start Time',
      'End Time',
      'Duration (Mins)',
      'Host Name',
      'Host Email',
      'Attendees Count',
      'Invited Count',
      'Attendance Rate (%)',
      'Polls Count',
      'Poll Votes Cast',
    ];

    const rows = meetings.map((m) => [
      `"${m.meetingId || m.meetingCode || ''}"`,
      `"${(m.title || '').replace(/"/g, '""')}"`,
      `"${m.status || ''}"`,
      `"${m.date ? new Date(m.date).toISOString().split('T')[0] : ''}"`,
      `"${m.startTime || ''}"`,
      `"${m.endTime || ''}"`,
      m.durationMinutes || 0,
      `"${(m.host?.name || '').replace(/"/g, '""')}"`,
      `"${(m.host?.email || '').replace(/"/g, '""')}"`,
      m.attendeesCount || 0,
      m.invitedCount || 0,
      m.attendanceRate || 0,
      m.pollsCount || 0,
      m.pollVotesCount || 0,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `vilo_meeting_analytics_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
                <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6" />
              </span>
              Meeting Analytics & Intelligence
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Database
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track meeting hours, attendance turnouts, live poll engagement, and historical collaboration trends
          </p>
        </div>
      </div>

      {/* Global Filter Bar */}
      <DateRangeSelector
        timeframe={timeframe}
        onTimeframeChange={(val) => {
          setTimeframe(val);
          setPage(1);
        }}
        customRange={customRange}
        onCustomRangeChange={(val) => {
          setCustomRange(val);
          setPage(1);
        }}
        role={role}
        onRoleChange={(val) => {
          setRole(val);
          setPage(1);
        }}
        onRefresh={handleRefresh}
        onExportCsv={handleExportCsv}
        isRefreshing={isRefreshing}
      />

      {/* Section 1: Overview Metric Cards */}
      <section aria-label="Analytics Overview">
        <AnalyticsOverviewCards
          data={overviewData}
          loading={loadingOverview}
          error={errorOverview}
        />
      </section>

      {/* Section 2: Time-series & Distribution Charts */}
      <section aria-label="Interactive Charts">
        <AnalyticsCharts
          data={trendsData}
          loading={loadingTrends}
          error={errorTrends}
        />
      </section>

      {/* Section 3: Attendance Analytics & Highest Turnout */}
      <section aria-label="Attendance Analytics">
        <AttendanceAnalyticsSection
          overviewData={overviewData}
          loading={loadingOverview}
          onSelectMeeting={(mId) => setSelectedMeetingId(mId)}
        />
      </section>

      {/* Section 4: Live Polls Analytics */}
      <section aria-label="Live Polls Analytics">
        <PollAnalyticsSection
          data={pollsData}
          loading={loadingPolls}
          error={errorPolls}
          onSelectMeeting={(mId) => setSelectedMeetingId(mId)}
        />
      </section>

      {/* Section 5: Meetings Analytics Table */}
      <section aria-label="Meeting Directory">
        <MeetingAnalyticsTable
          data={tableData}
          loading={loadingTable}
          error={errorTable}
          search={search}
          onSearchChange={(q) => {
            setSearch(q);
            setPage(1);
          }}
          status={status}
          onStatusChange={(s) => {
            setStatus(s);
            setPage(1);
          }}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(field, order) => {
            setSortBy(field);
            setSortOrder(order);
          }}
          page={page}
          limit={limit}
          onPageChange={(p) => setPage(p)}
          onSelectMeeting={(mId) => setSelectedMeetingId(mId)}
        />
      </section>

      {/* Meeting Deep-Dive Modal */}
      {selectedMeetingId && (
        <MeetingDetailModal
          meetingId={selectedMeetingId}
          onClose={() => setSelectedMeetingId(null)}
        />
      )}
    </div>
  );
};

export default AnalyticsPage;
