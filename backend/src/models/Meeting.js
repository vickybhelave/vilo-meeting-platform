import mongoose from 'mongoose';

const meetingSchema = new mongoose.Schema(
  {
    meetingId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    meetingCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    meetingUrl: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      required: [true, 'Meeting title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    host: {
      userId: { type: String, required: true, index: true },
      name: { type: String, required: true },
      email: { type: String, required: true },
      photo: { type: String, default: '' },
    },
    hostId: {
      type: String,
      required: true,
      index: true,
    },
    hostName: {
      type: String,
      required: true,
    },
    hostEmail: {
      type: String,
      required: true,
    },
    coHosts: {
      type: [String], // Array of user IDs designated as co-hosts
      default: [],
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    timeZone: {
      type: String,
      default: 'UTC',
    },
    meetingProvider: {
      type: String,
      enum: ['builtin', 'google_meet', 'zoom', 'external', 'none'],
      default: 'builtin',
    },
    externalMeetingUrl: {
      type: String,
      default: '',
    },
    sendReminders: {
      type: Boolean,
      default: true,
    },
    reminderMinutesBefore: {
      type: Number,
      default: 10,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
    reminderSentAt: {
      type: Date,
    },
    reminders: {
      type: [
        {
          minutesBefore: { type: Number, default: 10 },
          unit: { type: String, enum: ['minute', 'hour', 'day'], default: 'minute' },
          value: { type: Number, default: 10 },
          sent: { type: Boolean, default: false },
          sentAt: { type: Date, default: null },
        },
      ],
      default: [{ minutesBefore: 10, unit: 'minute', value: 10, sent: false }],
    },
    scheduledDate: {
      type: Date,
      required: true,
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
    },
    startDateTime: {
      type: Date,
    },
    endDateTime: {
      type: Date,
    },
    durationMinutes: {
      type: Number,
      default: 45,
    },
    passcode: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['upcoming', 'ongoing', 'completed', 'cancelled'],
      default: 'upcoming',
      index: true,
    },
    privacy: {
      type: String,
      enum: ['default', 'public', 'busy_only', 'private'],
      default: 'default',
    },
    eventType: {
      type: String,
      enum: ['meeting', 'goal', 'task', 'event', 'focus', 'booking'],
      default: 'meeting',
      index: true,
    },
    // Goal-specific metadata
    goalStatus: {
      type: String,
      enum: ['not_started', 'in_progress', 'completed'],
      default: 'not_started',
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    goalCategory: {
      type: String,
      default: '',
    },
    // Task-specific metadata
    taskStatus: {
      type: String,
      enum: ['pending', 'completed'],
      default: 'pending',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    // General Event metadata
    location: {
      type: String,
      default: '',
      trim: true,
    },
    hasVideoMeeting: {
      type: Boolean,
      default: false,
    },
    // Focus Time / Busy metadata
    availabilityStatus: {
      type: String,
      enum: ['busy', 'available'],
      default: 'busy',
    },
    isPrivate: {
      type: Boolean,
      default: true,
    },
    color: {
      type: String,
      default: '#0284c7',
    },
    isRecurring: {
      type: Boolean,
      default: false,
      index: true,
    },
    seriesId: {
      type: String,
      default: null,
      index: true,
    },
    seriesMeetingCode: {
      type: String,
      default: null,
    },
    seriesMeetingId: {
      type: String,
      default: null,
    },
    recurrenceRule: {
      pattern: {
        type: String,
        enum: ['none', 'daily', 'weekday', 'weekly', 'biweekly', 'monthly', 'yearly', 'custom'],
        default: 'none',
      },
      interval: {
        type: Number,
        default: 1,
      },
      unit: {
        type: String,
        enum: ['day', 'week', 'month', 'year'],
        default: 'week',
      },
      daysOfWeek: {
        type: [Number],
        default: [],
      },
      endType: {
        type: String,
        enum: ['never', 'date', 'count'],
        default: 'never',
      },
      endDate: {
        type: Date,
        default: null,
      },
      count: {
        type: Number,
        default: null,
      },
      summary: {
        type: String,
        default: '',
      },
    },
    occurrenceIndex: {
      type: Number,
      default: 0,
    },
    totalOccurrences: {
      type: Number,
      default: 1,
    },
    isException: {
      type: Boolean,
      default: false,
    },
    settings: {
      waitingRoom: {
        type: Boolean,
        default: false,
      },
      participantScreenShare: {
        type: Boolean,
        default: true,
      },
      chatEnabled: {
        type: Boolean,
        default: true,
      },
      muteOnEntry: {
        type: Boolean,
        default: false,
      },
    },
    participants: [
      {
        userId: String,
        email: { type: String, lowercase: true, trim: true },
        name: String,
        photo: { type: String, default: '' },
        role: { type: String, default: 'attendee' },
        invitationStatus: {
          type: String,
          enum: ['pending', 'accepted', 'declined', 'sent'],
          default: 'sent',
        },
        reminderStatus: {
          type: String,
          enum: ['pending', 'sent', 'failed'],
          default: 'pending',
        },
        status: {
          type: String,
          enum: ['pending', 'connected', 'disconnected', 'left'],
          default: 'pending',
        },
        joinedAt: { type: Date },
        leftAt: { type: Date },
        lastHeartbeatAt: { type: Date },
        sessionId: { type: String },
        missedEmailSent: { type: Boolean, default: false },
        missedEmailSentAt: { type: Date, default: null },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    recordings: [
      {
        id: String,
        title: String,
        duration: Number,
        size: Number,
        mimeType: String,
        blobUrl: String,
        createdAt: { type: Date, default: Date.now },
        recordedBy: {
          userId: String,
          name: String,
        },
      },
    ],
    transcripts: [
      {
        id: { type: String, default: () => 'tr_' + Date.now() + Math.random().toString(36).substring(2, 7) },
        speaker: { type: String, default: 'Speaker' },
        speakerId: { type: String, default: '' },
        text: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
        offsetSeconds: { type: Number, default: 0 },
        language: { type: String, default: 'auto' },
        engine: { type: String, default: 'multimodal' },
        chunkId: { type: String, default: '' },
        sequenceIndex: { type: Number, default: 0 },
        isVerbatim: { type: Boolean, default: true },
      },
    ],
    transcriptionDiagnostics: {
      totalChunksReceived: { type: Number, default: 0 },
      totalChunksProcessed: { type: Number, default: 0 },
      failedChunksCount: { type: Number, default: 0 },
      failedSegments: [
        {
          chunkId: String,
          speaker: String,
          speakerId: String,
          sequenceIndex: Number,
          timestamp: Date,
          error: String,
        },
      ],
      chunkQueue: [
        {
          chunkId: { type: String, required: true },
          sequenceIndex: { type: Number, default: 0 },
          speaker: { type: String, default: 'Participant' },
          speakerId: { type: String, default: '' },
          status: {
            type: String,
            enum: ['pending', 'processing', 'completed', 'failed'],
            default: 'pending',
          },
          retryCount: { type: Number, default: 0 },
          timestamp: { type: Date, default: Date.now },
          error: { type: String, default: '' },
          processedAt: { type: Date, default: null },
        },
      ],
      completenessScore: { type: Number, default: 100 },
      lastValidatedAt: { type: Date, default: null },
    },
    aiSummary: {
      status: {
        type: String,
        enum: ['idle', 'pending', 'processing', 'completed', 'partially_completed', 'failed'],
        default: 'idle',
      },
      progress: { type: Number, default: 0 },
      currentStage: { type: String, default: '' },
      totalBatches: { type: Number, default: 0 },
      completedBatches: { type: Number, default: 0 },
      intermediateSummaries: { type: Array, default: [] },
      overview: { type: String, default: '' },
      summary: { type: String, default: '' },
      discussionTopics: { type: [String], default: [] },
      keyPoints: { type: [String], default: [] },
      decisions: { type: [String], default: [] },
      nextSteps: { type: [String], default: [] },
      questions: { type: [String], default: [] },
      qaItems: [
        {
          question: { type: String, default: '' },
          askedBy: { type: String, default: '' },
          answer: { type: String, default: '' },
          answeredBy: { type: String, default: '' },
          timestamp: { type: String, default: '' },
        },
      ],
      discussionTimeline: [
        {
          timeRange: { type: String, default: '' },
          phaseTitle: { type: String, default: '' },
          summary: { type: String, default: '' },
          keyTopics: { type: [String], default: [] },
        },
      ],
      participantContributions: [
        {
          name: { type: String, default: '' },
          speakingTimeFormatted: { type: String, default: '' },
          durationSec: { type: Number, default: 0 },
          percentage: { type: Number, default: 0 },
          turns: { type: Number, default: 0 },
          words: { type: Number, default: 0 },
          keyContributions: { type: [String], default: [] },
        },
      ],
      actionItems: [
        {
          id: { type: String, default: () => 'act_' + Date.now() + Math.random().toString(36).substring(2, 7) },
          title: { type: String, required: true },
          description: { type: String, default: '' },
          assignee: { type: String, default: 'Unassigned' },
          deadline: { type: String, default: 'Not specified' },
          status: { type: String, enum: ['pending', 'in_progress', 'completed'], default: 'pending' },
          completedAt: { type: Date, default: null },
        },
      ],
      highlights: [
        {
          id: { type: String, default: () => 'hl_' + Date.now() + Math.random().toString(36).substring(2, 7) },
          time: { type: String, default: '00:00' },
          timestamp: { type: Date, default: Date.now },
          offsetSeconds: { type: Number, default: 0 },
          title: { type: String, default: '' },
          description: { type: String, default: '' },
          category: { type: String, enum: ['decision', 'announcement', 'key_moment', 'general'], default: 'key_moment' },
        },
      ],
      insights: {
        durationMinutes: { type: Number, default: 0 },
        totalParticipants: { type: Number, default: 0 },
        discussionPointsCount: { type: Number, default: 0 },
        actionItemsCount: { type: Number, default: 0 },
        speakers: [
          {
            name: { type: String, default: '' },
            durationSec: { type: Number, default: 0 },
            percentage: { type: Number, default: 0 },
          },
        ],
        engagementScore: { type: Number, default: 85 },
      },
      completenessScore: { type: Number, default: 100 },
      unprocessedChunksCount: { type: Number, default: 0 },
      failedChunksCount: { type: Number, default: 0 },
      isHeuristicFallback: { type: Boolean, default: false },
      generatorType: { type: String, default: 'gemini_multimodal_llm' },
      error: { type: String, default: '' },
      generatedAt: { type: Date },
      isGenerated: { type: Boolean, default: false },
    },
    missedCheckProcessed: {
      type: Boolean,
      default: false,
      index: true,
    },
    missedCheckProcessedAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

meetingSchema.index({ hostId: 1, scheduledDate: -1 });
meetingSchema.index({ 'host.userId': 1, scheduledDate: -1 });
meetingSchema.index({ 'participants.userId': 1, scheduledDate: -1 });
meetingSchema.index({ 'participants.email': 1, scheduledDate: -1 });
meetingSchema.index({ status: 1, scheduledDate: -1 });
meetingSchema.index({ seriesId: 1, startTime: 1 });

export const inMemoryMeetings = [];

const Meeting = mongoose.models.Meeting || mongoose.model('Meeting', meetingSchema);

export default Meeting;
