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
      required: true,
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
      enum: ['builtin', 'google_meet', 'zoom', 'external'],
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
      default: 15,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
    reminderSentAt: {
      type: Date,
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
      enum: ['meeting', 'event', 'booking', 'focus'],
      default: 'meeting',
    },
    color: {
      type: String,
      default: '#0284c7',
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
        id: String,
        speaker: String,
        speakerId: String,
        text: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    aiSummary: {
      summary: { type: String, default: '' },
      keyPoints: { type: [String], default: [] },
      decisions: { type: [String], default: [] },
      actionItems: { type: [String], default: [] },
      questions: { type: [String], default: [] },
      generatedAt: { type: Date },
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

export const inMemoryMeetings = [];

const Meeting = mongoose.models.Meeting || mongoose.model('Meeting', meetingSchema);

export default Meeting;
