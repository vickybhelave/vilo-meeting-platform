import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Users,
  BarChart2,
  TrendingUp,
  Layers,
  ChevronDown,
  LineChart as LineChartIcon,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export const AnalyticsCharts = ({
  data,
  trendsData,
  loading = false,
  error = null,
}) => {
  const actualData = data || trendsData;
  const [activeMetric, setActiveMetric] = useState('meetings'); // 'meetings' | 'hours' | 'attendance' | 'polls'
  const [chartView, setChartView] = useState('timeline'); // 'timeline' | 'weekly' | 'monthly'
  const [chartType, setChartType] = useState('area'); // 'area' | 'bar'
  const [hoveredPoint, setHoveredPoint] = useState(null);

  const series = actualData?.series || [];
  const currentWeekDaily = actualData?.currentWeekDaily || [];
  const monthlyBreakdown = actualData?.monthlyBreakdown || [];
  const weekdayDistribution = actualData?.weekdayDistribution || [];
  const granularity = actualData?.granularity || 'daily';

  // Metrics definitions for switching views
  const metricConfigs = {
    meetings: {
      label: 'Meetings Held',
      key: 'meetingsCount',
      unit: '',
      color: '#6366f1', // indigo
      gradientId: 'meetingsGradient',
      icon: Calendar,
      description: 'Total live meeting sessions conducted',
    },
    hours: {
      label: 'Meeting Hours',
      key: 'meetingHours',
      unit: 'hrs',
      color: '#3b82f6', // blue
      gradientId: 'hoursGradient',
      icon: Clock,
      description: 'Total actual duration across completed and ongoing sessions',
    },
    attendance: {
      label: 'Participant Attendance',
      key: 'attendeesCount',
      unit: 'attendees',
      color: '#10b981', // emerald
      gradientId: 'attendanceGradient',
      icon: Users,
      description: 'Actual participant turnout across meetings',
    },
    polls: {
      label: 'Poll Engagement',
      key: 'votesCount',
      unit: 'votes',
      color: '#f59e0b', // amber
      gradientId: 'pollsGradient',
      icon: BarChart2,
      description: 'Audience votes cast across active live polls',
    },
  };

  const currentConfig = metricConfigs[activeMetric];

  // Select active data array based on active view tab
  const activeDataset = useMemo(() => {
    if (chartView === 'weekly') {
      return currentWeekDaily.map((d) => ({
        ...d,
        label: d.day,
        votesCount: 0,
      }));
    }
    if (chartView === 'monthly') {
      return monthlyBreakdown.map((d) => ({
        ...d,
        votesCount: 0,
      }));
    }
    return series;
  }, [chartView, currentWeekDaily, monthlyBreakdown, series]);

  // Compute scale boundaries for SVG chart
  const { maxVal, minVal, chartData } = useMemo(() => {
    if (!activeDataset || activeDataset.length === 0) {
      return { maxVal: 5, minVal: 0, chartData: [] };
    }

    const key = currentConfig.key;
    const values = activeDataset.map((s) => s[key] || 0);
    const max = Math.max(...values, 4);
    const min = 0;

    return { maxVal: max, minVal: min, chartData: activeDataset };
  }, [activeDataset, currentConfig]);

  // SVG Chart Dimensions with generous spacing per point
  const pointSpacing = Math.max(42, chartData.length > 20 ? 46 : 56);
  const svgWidth = Math.max(780, chartData.length * pointSpacing);
  const svgHeight = 260;
  // Padding with right: 90 and top: 38 so points and badges are never cramped against borders
  const padding = { top: 38, right: 90, bottom: 45, left: 50 };
  const innerWidth = svgWidth - padding.left - padding.right;
  const innerHeight = svgHeight - padding.top - padding.bottom;

  // Generate SVG coordinates for line/area
  const points = useMemo(() => {
    if (chartData.length === 0) return [];
    const stepX = chartData.length > 1 ? innerWidth / (chartData.length - 1) : innerWidth / 2;

    return chartData.map((d, i) => {
      const val = d[currentConfig.key] || 0;
      const x = padding.left + (chartData.length === 1 ? innerWidth / 2 : i * stepX);
      const y = padding.top + innerHeight - ((val - minVal) / (maxVal - minVal || 1)) * innerHeight;
      return { x, y, val, data: d, index: i };
    });
  }, [chartData, currentConfig, innerWidth, innerHeight, maxVal, minVal, padding]);

  // Generate smooth SVG curve path with Monotone Cubic Spline (Fritsch-Carlson)
  // Strictly prevents any curve dipping below the 0 baseline or overshooting
  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) {
      return `M ${points[0].x - 15} ${points[0].y} L ${points[0].x + 15} ${points[0].y}`;
    }
    if (points.length === 2) {
      return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
    }

    const n = points.length;
    const baseY = padding.top + innerHeight;
    const topY = padding.top;

    const d = new Float64Array(n - 1);
    const dx = new Float64Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = points[i + 1].x - points[i].x;
      d[i] = dx[i] === 0 ? 0 : (points[i + 1].y - points[i].y) / dx[i];
    }

    const m = new Float64Array(n);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) {
        m[i] = 0;
      } else {
        m[i] = (d[i - 1] + d[i]) / 2;
      }
    }

    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const alpha = m[i] / d[i];
        const beta = m[i + 1] / d[i];
        const dist = alpha * alpha + beta * beta;
        if (dist > 9) {
          const tau = 3 / Math.sqrt(dist);
          m[i] = tau * alpha * d[i];
          m[i + 1] = tau * beta * d[i];
        }
      }
    }

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < n - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const segDx = dx[i];

      let cp1x = p1.x + segDx / 3;
      let cp1y = p1.y + (m[i] * segDx) / 3;
      let cp2x = p2.x - segDx / 3;
      let cp2y = p2.y - (m[i + 1] * segDx) / 3;

      // Safety clamp Y to strictly remain between [topY, baseY]
      cp1y = Math.min(baseY, Math.max(topY, cp1y));
      cp2y = Math.min(baseY, Math.max(topY, cp2y));

      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return path;
  }, [points, padding.top, innerHeight]);

  // Area path closing at baseline
  const areaPath = useMemo(() => {
    if (!linePath || points.length === 0) return '';
    const firstX = points[0].x;
    const lastX = points[points.length - 1].x;
    const baseY = padding.top + innerHeight;
    return `${linePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [linePath, points, innerHeight, padding]);

  const scrollContainerRef = useRef(null);

  // Auto-scroll so the latest data (today's spike) is centered in the visible card
  useEffect(() => {
    if (scrollContainerRef.current) {
      const el = scrollContainerRef.current;
      requestAnimationFrame(() => {
        if (el) {
          el.scrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        }
      });
    }
  }, [chartData.length, chartView, activeMetric]);

  const handleScrollBy = (direction) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -350 : 350,
        behavior: 'smooth',
      });
    }
  };

  const latestPoint = points.length > 0 ? points[points.length - 1] : null;

  // Y-axis tick intervals (4 steps)
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((pct) => {
    const rawVal = minVal + pct * (maxVal - minVal);
    const val = Number.isInteger(rawVal) ? rawVal : Number(rawVal.toFixed(1));
    const y = padding.top + innerHeight - pct * innerHeight;
    return { val, y };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Main Interactive Chart (2 Columns on Large Screens) */}
      <div className="lg:col-span-2 bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
        {/* Chart Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold text-slate-900 dark:text-white">
                Interactive Analytics Charts
              </span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60">
                {chartView === 'weekly' ? 'This Week' : chartView === 'monthly' ? '12 Months' : granularity}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {currentConfig.description}
            </p>
          </div>

          {/* View Toggles & Style Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* View Selector (Timeline / Weekly / Monthly) */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setChartView('timeline');
                  setHoveredPoint(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  chartView === 'timeline'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Date Range
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartView('weekly');
                  setHoveredPoint(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  chartView === 'weekly'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Current Week
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartView('monthly');
                  setHoveredPoint(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  chartView === 'monthly'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                12 Months
              </button>
            </div>

            {/* Area vs Bar Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setChartType('area')}
                title="Area / Line View"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  chartType === 'area'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                title="Bar Chart View"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  chartType === 'bar'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Scroll Navigation Arrows */}
            {chartData.length > 10 && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/80 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleScrollBy('left')}
                  title="Scroll to older dates"
                  className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleScrollBy('right')}
                  title="Scroll to recent dates"
                  className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Metric Selector Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 pb-1">
          {Object.entries(metricConfigs).map(([key, config]) => {
            const Icon = config.icon;
            const isActive = activeMetric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveMetric(key);
                  setHoveredPoint(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" style={{ color: config.color }} />
                <span>{config.label}</span>
              </button>
            );
          })}
        </div>

        {/* SVG Chart Rendering Area */}
        <div className="relative pt-4 flex-1 min-h-[260px] flex items-center justify-center">
          {loading ? (
            <div className="w-full h-56 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
              <span className="text-xs text-slate-400">Loading trend records...</span>
            </div>
          ) : error ? (
            <div className="text-center py-12 text-rose-400 text-xs font-semibold">
              Failed to load trends: {error}
            </div>
          ) : chartData.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              No meetings recorded for this timeframe.
            </div>
          ) : (
            <div
              ref={scrollContainerRef}
              className="w-full overflow-x-auto relative rounded-2xl pb-3 select-none transition-all scroll-smooth"
              style={{
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
              }}
            >
              <div className="relative" style={{ width: `${svgWidth}px`, minWidth: '100%' }}>
                <svg
                  width={svgWidth}
                  height={svgHeight}
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="overflow-visible block"
                >
                  <defs>
                    <linearGradient id={currentConfig.gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={currentConfig.color} stopOpacity="0.4" />
                      <stop offset="100%" stopColor={currentConfig.color} stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id={`${currentConfig.gradientId}_bar`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={currentConfig.color} stopOpacity="0.9" />
                      <stop offset="100%" stopColor={currentConfig.color} stopOpacity="0.4" />
                    </linearGradient>
                  </defs>

                  {/* Y-axis gridlines */}
                  {yTicks.map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={padding.left}
                        y1={tick.y}
                        x2={svgWidth - padding.right}
                        y2={tick.y}
                        stroke="currentColor"
                        className="text-slate-100 dark:text-slate-800/60"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={padding.left - 8}
                        y={tick.y + 4}
                        textAnchor="end"
                        className="text-[10px] fill-slate-400 font-mono"
                      >
                        {tick.val}
                      </text>
                    </g>
                  ))}

                  {/* Bar Chart Mode */}
                  {chartType === 'bar' ? (
                    chartData.map((d, i) => {
                      const val = d[currentConfig.key] || 0;
                      const barWidth = Math.max(8, Math.min(36, (innerWidth / chartData.length) * 0.65));
                      const stepX = innerWidth / chartData.length;
                      const x = padding.left + i * stepX + (stepX - barWidth) / 2;
                      const barHeight = Math.max(3, ((val - minVal) / (maxVal - minVal || 1)) * innerHeight);
                      const y = padding.top + innerHeight - barHeight;
                      const isHovered = hoveredPoint?.index === i;

                      return (
                        <g key={i}>
                          <rect
                            x={x}
                            y={y}
                            width={barWidth}
                            height={barHeight}
                            rx={4}
                            fill={`url(#${currentConfig.gradientId}_bar)`}
                            stroke={currentConfig.color}
                            strokeWidth={isHovered ? 2 : 1}
                            className="transition-all duration-150 cursor-pointer"
                            onMouseEnter={() =>
                              setHoveredPoint({
                                x: x + barWidth / 2,
                                y,
                                val,
                                data: d,
                                index: i,
                              })
                            }
                            onMouseLeave={() => setHoveredPoint(null)}
                          />
                          {/* X-axis label */}
                          {(chartData.length <= 14 || i % Math.ceil(chartData.length / 10) === 0 || i === chartData.length - 1) && (
                            <text
                              x={x + barWidth / 2}
                              y={padding.top + innerHeight + 20}
                              textAnchor="middle"
                              className="text-[10px] fill-slate-400 font-medium"
                            >
                              {d.label || d.date}
                            </text>
                          )}
                        </g>
                      );
                    })
                  ) : (
                    <>
                      {/* Area Gradient Fill */}
                      <path d={areaPath} fill={`url(#${currentConfig.gradientId})`} />

                      {/* Main Curve Line */}
                      <path
                        d={linePath}
                        fill="none"
                        stroke={currentConfig.color}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* Interactive Points */}
                      {points.map((pt, i) => {
                        const isHovered = hoveredPoint?.index === i;
                        const isLatest = i === points.length - 1;
                        return (
                          <g key={i}>
                            {isHovered && (
                              <line
                                x1={pt.x}
                                y1={padding.top}
                                x2={pt.x}
                                y2={padding.top + innerHeight}
                                stroke={currentConfig.color}
                                strokeWidth="1.5"
                                strokeDasharray="3 3"
                                opacity="0.6"
                              />
                            )}

                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isHovered ? 6 : isLatest && pt.val > 0 ? 5 : 3.5}
                              fill={isHovered || (isLatest && pt.val > 0) ? currentConfig.color : '#ffffff'}
                              stroke={currentConfig.color}
                              strokeWidth={isHovered ? 2.5 : 2}
                              className="transition-all duration-150 cursor-pointer"
                            />

                            <rect
                              x={pt.x - 15}
                              y={padding.top}
                              width={30}
                              height={innerHeight}
                              fill="transparent"
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredPoint(pt)}
                              onMouseLeave={() => setHoveredPoint(null)}
                            />

                            {(points.length <= 14 || i % Math.ceil(points.length / 10) === 0 || isLatest) && (
                              <text
                                x={pt.x}
                                y={padding.top + innerHeight + 20}
                                textAnchor="middle"
                                className={`text-[10px] font-medium ${
                                  isLatest ? 'fill-indigo-600 dark:fill-indigo-400 font-bold' : 'fill-slate-400'
                                }`}
                              >
                                {pt.data.label || pt.data.date}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Latest Active Point Highlight Badge with Boundary Clamping */}
                      {latestPoint && latestPoint.val > 0 && (() => {
                        const badgeWidth = 46;
                        const badgeHeight = 20;
                        const badgeX = Math.min(
                          svgWidth - badgeWidth - 10,
                          Math.max(padding.left, latestPoint.x - badgeWidth / 2)
                        );
                        const badgeY = Math.max(8, latestPoint.y - 28);

                        return (
                          <g className="pointer-events-none">
                            <circle
                              cx={latestPoint.x}
                              cy={latestPoint.y}
                              r="9"
                              fill={currentConfig.color}
                              opacity="0.25"
                              className="animate-ping"
                            />
                            <rect
                              x={badgeX}
                              y={badgeY}
                              width={badgeWidth}
                              height={badgeHeight}
                              rx="10"
                              fill={currentConfig.color}
                            />
                            <text
                              x={badgeX + badgeWidth / 2}
                              y={badgeY + 14}
                              textAnchor="middle"
                              fill="#ffffff"
                              className="text-[10px] font-bold tracking-tight"
                            >
                              {latestPoint.val} {currentConfig.unit || ''}
                            </text>
                          </g>
                        );
                      })()}
                    </>
                  )}
                </svg>

                {/* Hover Tooltip Overlay (Pixel-perfect aligned with smart directional positioning) */}
                {hoveredPoint && (() => {
                  // Smart directional positioning: flip inward so tooltip is never cut off
                  const isNearRight = hoveredPoint.x > svgWidth - 170;
                  const isNearLeft = hoveredPoint.x < 140;
                  const isNearTop = hoveredPoint.y < 125;

                  // Shift horizontally inward into available width
                  const transformX = isNearRight ? '-94%' : isNearLeft ? '-6%' : '-50%';
                  // Flip vertically downward if near top edge to avoid cutting off header
                  const transformY = isNearTop ? '14px' : 'calc(-100% - 14px)';

                  return (
                    <div
                      className="absolute pointer-events-none z-30 bg-[#1e2029] text-white border border-slate-700/80 rounded-xl p-2.5 shadow-2xl text-xs transition-transform duration-100 ease-out min-w-[136px]"
                      style={{
                        left: `${hoveredPoint.x}px`,
                        top: `${hoveredPoint.y}px`,
                        transform: `translate(${transformX}, ${transformY})`,
                      }}
                    >
                      <div className="font-semibold text-slate-300 text-[11px] mb-1">
                        {hoveredPoint.data.label || hoveredPoint.data.date}
                      </div>
                      <div className="flex items-center gap-1.5 font-bold text-white text-sm">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: currentConfig.color }}
                        />
                        <span>
                          {hoveredPoint.val} {currentConfig.unit}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1 space-y-0.5 border-t border-slate-800 pt-1">
                        <div>Meetings: {hoveredPoint.data.meetingsCount || 0}</div>
                        <div>Hours: {hoveredPoint.data.meetingHours || 0}h</div>
                        <div>Attendees: {hoveredPoint.data.attendeesCount || 0}</div>
                        {hoveredPoint.data.pollsCount > 0 && (
                          <div>
                            Polls: {hoveredPoint.data.pollsCount} ({hoveredPoint.data.votesCount} votes)
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Weekday Distribution Chart (1 Column) */}
      <div className="bg-white dark:bg-[#12141a] border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/60">
            <div>
              <span className="text-base font-bold text-slate-900 dark:text-white">
                Day of Week
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Meeting volume distribution by weekday
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>

          {/* Weekday Horizontal Bars */}
          <div className="space-y-3 pt-4">
            {weekdayDistribution.map((item) => {
              const maxDayCount = Math.max(...weekdayDistribution.map((w) => w.count), 1);
              const pct = Math.round((item.count / maxDayCount) * 100);

              return (
                <div key={item.day} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-700 dark:text-slate-300 w-10 font-mono">
                      {item.day}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 text-[11px] font-mono">
                        {item.hours}h
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white text-xs font-mono w-6 text-right">
                        {item.count}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-700 ease-out"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 text-[11px] text-slate-400 flex items-center justify-between">
          <span>
            Peak day:{' '}
            {weekdayDistribution.reduce(
              (max, cur) => (cur.count > max.count ? cur : max),
              weekdayDistribution[0] || {}
            ).day || 'N/A'}
          </span>
          <span>Actual session volume</span>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsCharts;
