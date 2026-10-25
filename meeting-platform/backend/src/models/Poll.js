import mongoose from 'mongoose';

const pollOptionSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
  },
  text: {
    type: String,
    required: true,
    trim: true,
  },
  voteCount: {
    type: Number,
    default: 0,
  },
});

const pollVoteSchema = new mongoose.Schema({
  voterId: {
    type: String,
    required: true,
  },
  voterName: {
    type: String,
    default: 'Participant',
  },
  voterEmail: {
    type: String,
    default: '',
  },
  optionIds: {
    type: [String],
    required: true,
  },
  votedAt: {
    type: Date,
    default: Date.now,
  },
});

const pollSchema = new mongoose.Schema(
  {
    pollId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    meetingId: {
      type: String,
      required: true,
      index: true,
    },
    question: {
      type: String,
      required: [true, 'Poll question is required'],
      trim: true,
    },
    options: {
      type: [pollOptionSchema],
      required: true,
      validate: [
        (val) => Array.isArray(val) && val.length >= 2 && val.length <= 10,
        'Poll must have between 2 and 10 options',
      ],
    },
    type: {
      type: String,
      enum: ['single', 'multiple'],
      default: 'single',
    },
    isAnonymous: {
      type: Boolean,
      default: false,
    },
    showResultsLive: {
      type: Boolean,
      default: true,
    },
    allowChangeVote: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['draft', 'active', 'closed'],
      default: 'active',
      index: true,
    },
    closingMode: {
      type: String,
      enum: ['manual', 'duration'],
      default: 'manual',
    },
    durationMinutes: {
      type: Number,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    closedBy: {
      userId: { type: String },
      name: { type: String },
      role: { type: String },
    },
    createdBy: {
      userId: { type: String, required: true },
      name: { type: String, default: 'Host' },
      email: { type: String, default: '' },
      role: { type: String, default: 'HOST' },
    },
    votes: {
      type: [pollVoteSchema],
      default: [],
    },
    totalVoters: {
      type: Number,
      default: 0,
    },
    closedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

pollSchema.index({ meetingId: 1, createdAt: -1 });
pollSchema.index({ 'createdBy.userId': 1, createdAt: -1 });
pollSchema.index({ status: 1, expiresAt: 1 });

export const inMemoryPolls = [];

const Poll = mongoose.models.Poll || mongoose.model('Poll', pollSchema);

export default Poll;
