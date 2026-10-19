import mongoose from 'mongoose';

const invitationSchema = new mongoose.Schema(
  {
    meetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meeting',
      required: true,
      index: true,
    },
    meetingIdString: {
      type: String, // String meetingId (e.g. 'meet_xyz' or meetingCode)
      index: true,
    },
    meetingTitle: {
      type: String,
      required: true,
    },
    meetingCode: {
      type: String,
      required: true,
    },
    meetingUrl: {
      type: String,
      default: '',
    },
    sender: {
      userId: { type: String, required: true },
      name: { type: String, required: true },
      email: { type: String, required: true },
      photo: { type: String, default: '' },
    },
    receiver: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
      email: { type: String, required: true, lowercase: true, index: true },
      photo: { type: String, default: '' },
    },
    scheduledDate: {
      type: Date,
      required: true,
    },
    startTime: {
      type: Date,
    },
    endTime: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending',
      index: true,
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

export const inMemoryInvitations = [];

const Invitation = mongoose.models.Invitation || mongoose.model('Invitation', invitationSchema);

export default Invitation;
