import mongoose from 'mongoose';

const emailLogSchema = new mongoose.Schema(
  {
    meetingId: {
      type: String,
      required: true,
      index: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    recipientName: {
      type: String,
      default: '',
    },
    emailType: {
      type: String,
      enum: ['invitation', 'update', 'cancellation', 'reminder', 'missed_meeting'],
      required: true,
      index: true,
    },
    deliveryStatus: {
      type: String,
      enum: ['sent', 'failed'],
      required: true,
      index: true,
    },
    providerMessageId: {
      type: String,
      default: '',
    },
    errorMessage: {
      type: String,
      default: '',
    },
    subject: {
      type: String,
      default: '',
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export const inMemoryEmailLogs = [];

const EmailLog = mongoose.models.EmailLog || mongoose.model('EmailLog', emailLogSchema);

export default EmailLog;
