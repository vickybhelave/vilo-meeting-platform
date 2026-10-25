import mongoose from 'mongoose';

const platformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global_config',
      unique: true,
      index: true,
    },
    platformName: {
      type: String,
      default: 'Vilo Meeting Platform',
    },
    notifications: {
      soundAlertsEnabled: { type: Boolean, default: true },
      defaultReminderMinutes: { type: Number, default: 10 },
      emailInvitesEnabled: { type: Boolean, default: true },
      browserPushEnabled: { type: Boolean, default: true },
      systemNotificationBanner: { type: String, default: '' },
    },
    meetings: {
      defaultDurationMinutes: { type: Number, default: 45 },
      maxParticipantsDefault: { type: Number, default: 50 },
      waitingRoomDefault: { type: Boolean, default: false },
      screenShareAllowedDefault: { type: Boolean, default: true },
      chatEnabledDefault: { type: Boolean, default: true },
    },
    calendar: {
      defaultReminderUnit: { type: String, default: 'minute' },
      defaultReminderValue: { type: Number, default: 10 },
      defaultView: { type: String, default: 'day' },
      firstDayOfWeek: { type: Number, default: 0 },
    },
    superAdminEmail: {
      type: String,
      default: 'bhelavevicky66@gmail.com',
    },
    updatedBy: {
      type: String,
      default: 'system',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// In-memory fallback config
export const inMemoryPlatformSettings = {
  key: 'global_config',
  platformName: 'Vilo Meeting Platform',
  notifications: {
    soundAlertsEnabled: true,
    defaultReminderMinutes: 10,
    emailInvitesEnabled: true,
    browserPushEnabled: true,
    systemNotificationBanner: '',
  },
  meetings: {
    defaultDurationMinutes: 45,
    maxParticipantsDefault: 50,
    waitingRoomDefault: false,
    screenShareAllowedDefault: true,
    chatEnabledDefault: true,
  },
  calendar: {
    defaultReminderUnit: 'minute',
    defaultReminderValue: 10,
    defaultView: 'day',
    firstDayOfWeek: 0,
  },
  superAdminEmail: 'bhelavevicky66@gmail.com',
  updatedBy: 'system',
};

const PlatformSettings =
  mongoose.models.PlatformSettings ||
  mongoose.model('PlatformSettings', platformSettingsSchema);

export default PlatformSettings;
