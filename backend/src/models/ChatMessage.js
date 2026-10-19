import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    meetingId: {
      type: String,
      required: true,
      index: true,
    },
    meetingCode: {
      type: String,
      index: true,
    },
    type: {
      type: String,
      enum: ['user', 'system', 'private'],
      default: 'user',
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    sender: {
      userId: { type: String, default: 'system' },
      name: { type: String, default: 'System' },
      email: { type: String, default: '' },
      photo: { type: String, default: '' },
    },
    recipient: {
      userId: { type: String, default: null },
      name: { type: String, default: null },
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const inMemoryChatMessages = [];

const ChatMessage = mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatMessageSchema);

export default ChatMessage;
