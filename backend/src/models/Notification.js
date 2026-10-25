import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'invitation_received',
        'meeting_invitation',
        'invitation_accepted',
        'invitation_declined',
        'meeting_starting_soon',
        'meeting_reminder',
        'task_reminder',
        'goal_reminder',
        'event_reminder',
        'event_updated',
        'meeting_updated',
        'meeting_cancelled',
        'meeting_rescheduled',
        'waiting_room_request',
        'participant_joined',
        'meeting_missed',
        'general',
      ],
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    itemType: {
      type: String,
      enum: ['meeting', 'goal', 'task', 'event', 'focus', ''],
      default: 'meeting',
      index: true,
    },
    itemId: {
      type: String,
      default: '',
      index: true,
    },
    itemDate: {
      type: Date,
      default: null,
    },
    itemTimeStr: {
      type: String,
      default: '',
    },
    reminderOffsetMinutes: {
      type: Number,
      default: 10,
    },
    meetingId: {
      type: String,
      default: '',
      index: true,
    },
    meetingTitle: {
      type: String,
      default: '',
    },
    actor: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
      photo: { type: String, default: '' },
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    dismissed: {
      type: Boolean,
      default: false,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, read: 1, dismissed: 1, createdAt: -1 });

export const inMemoryNotifications = [];

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

export default Notification;
