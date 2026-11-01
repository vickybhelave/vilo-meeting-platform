import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      required: [true, 'Firebase UID is required'],
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    profilePhoto: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: ['user', 'superadmin', 'host'],
      default: 'user',
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'busy', 'away'],
      default: 'active',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    lastLogin: {
      type: Date,
      default: Date.now,
    },
    preferences: {
      notifications: {
        invitations: { type: Boolean, default: true },
        responses: { type: Boolean, default: true },
        startingSoon: { type: Boolean, default: true },
        participantJoined: { type: Boolean, default: true },
        waitingRoom: { type: Boolean, default: true },
        soundAlerts: { type: Boolean, default: true },
        inApp: { type: Boolean, default: true },
        browserPush: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        defaultReminderMinutes: { type: Number, default: 10 },
        defaultReminderUnit: { type: String, default: 'minute' },
        defaultReminders: {
          type: [
            {
              minutesBefore: { type: Number, default: 10 },
              unit: { type: String, default: 'minute' },
              value: { type: Number, default: 10 },
            },
          ],
          default: [{ minutesBefore: 10, unit: 'minute', value: 10 }],
        },
        quietHours: {
          enabled: { type: Boolean, default: false },
          start: { type: String, default: '22:00' },
          end: { type: String, default: '08:00' },
        },
        pushSubscriptions: {
          type: [
            {
              endpoint: String,
              keys: {
                p256dh: String,
                auth: String,
              },
              createdAt: { type: Date, default: Date.now },
            },
          ],
          default: [],
        },
      },
      meeting: {
        waitingRoom: { type: Boolean, default: false },
        participantScreenShare: { type: Boolean, default: true },
        chatEnabled: { type: Boolean, default: true },
        muteOnEntry: { type: Boolean, default: false },
        defaultDuration: { type: Number, default: 45 },
      },
      audioVideo: {
        defaultAudio: { type: Boolean, default: true },
        defaultVideo: { type: Boolean, default: true },
        mirrorVideo: { type: Boolean, default: true },
        noiseSuppression: { type: Boolean, default: true },
        videoQuality: { type: String, default: '720p' },
      },
      privacy: {
        searchVisibility: { type: String, default: 'public' },
        retentionDays: { type: String, default: 'forever' },
      },
      security: {
        requirePasscode: { type: Boolean, default: false },
      },
      calendar: {
        sharingPermission: {
          type: String,
          enum: ['availability_only', 'details', 'private'],
          default: 'availability_only',
        },
        workingHours: {
          start: { type: String, default: '08:00' },
          end: { type: String, default: '23:30' },
          days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] }, // 0=Sun ... 6=Sat (All 7 days enabled)
        },
        timezone: { type: String, default: 'auto' },
        defaultView: { type: String, default: 'day' },
        firstDayOfWeek: { type: Number, default: 0 }, // 0=Sun, 1=Mon
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Search and directory query indexes
userSchema.index({ name: 1, email: 1 });
userSchema.index({ name: 1 });
userSchema.index({ 'preferences.privacy.searchVisibility': 1 });

// Fallback in-memory store for when MongoDB is disconnected during preview/local sandbox
export const inMemoryUsers = new Map();

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
