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
        'waiting_room_request',
        'participant_joined',
        'meeting_cancelled',
        'meeting_rescheduled',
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

export const inMemoryNotifications = [];

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

export default Notification;
