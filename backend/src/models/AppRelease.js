import mongoose from 'mongoose';

const appReleaseSchema = new mongoose.Schema(
  {
    platform: {
      type: String,
      enum: ['windows', 'android', 'ios'],
      required: true,
      index: true,
    },
    version: {
      type: String,
      required: true,
      default: '1.2.0',
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: '',
    },
    releaseNotes: {
      type: [String],
      default: [],
    },
    fileUrl: {
      type: String,
      required: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    fileSize: {
      type: String,
      default: '25 MB',
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
    },
    minOsVersion: {
      type: String,
      default: '',
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    isLatest: {
      type: Boolean,
      default: true,
    },
    downloadCount: {
      type: Number,
      default: 0,
    },
    sha256: {
      type: String,
      default: '',
    },
    releaseDate: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const DEFAULT_APP_RELEASES = [
  {
    platform: 'windows',
    version: '1.2.0',
    title: 'Vilo for Windows',
    description: 'High-performance native desktop meeting application for Windows 10 and Windows 11 with standalone window and system audio.',
    releaseNotes: [
      'Crystal-clear WebRTC video and multi-participant audio pipeline',
      'Multilingual live speech-to-text with Gemini AI executive summaries',
      'Native screen sharing and picture-in-picture floating window',
      'Background camera effects and low-latency audio processing',
      'Seamless auto-updates and system tray integration',
    ],
    fileUrl: '/downloads/vilo-setup-1.2.0.exe',
    fileName: 'vilo-setup-1.2.0.exe',
    fileSize: '81.2 MB',
    fileSizeBytes: 85094667,
    sha256: '5aae293bad75567398d7ba56a04d0c8c41f9964d58e23cc4806936dce9c100cc',
    minOsVersion: 'Windows 10 / 11 (64-bit)',
    isPublished: true,
    isLatest: true,
    downloadCount: 342,
    releaseDate: new Date('2026-11-01T00:00:00Z'),
  },
  {
    platform: 'android',
    version: '1.2.0',
    title: 'Vilo for Android',
    description: 'Installable Android APK with touch-optimized controls, mobile push notifications, and adaptive video stream quality.',
    releaseNotes: [
      'Touch-friendly mobile meeting room layout with swipe gestures',
      'Low-bandwidth adaptive video stream optimization',
      'Verbatim speech capture in Hindi, Marathi, English, Hinglish, and Bhojpuri',
      'One-tap meeting joining with room code or invitation links',
      'Background audio support when minimizing the app',
    ],
    fileUrl: '/downloads/vilo-app-1.2.0.apk',
    fileName: 'vilo-app-1.2.0.apk',
    fileSize: '18.4 MB',
    fileSizeBytes: 19293798,
    minOsVersion: 'Android 8.0 (Oreo) or later',
    isPublished: true,
    isLatest: true,
    downloadCount: 528,
    releaseDate: new Date('2026-11-01T00:00:00Z'),
  },
  {
    platform: 'ios',
    version: '1.2.0',
    title: 'Vilo for iPhone & iPad',
    description: 'Safari-compatible Progressive Web App (PWA) with Add to Home Screen support, full-screen standalone UI, and zero App Store delay.',
    releaseNotes: [
      'Native-like standalone full-screen experience with iOS notch support',
      'Instant Add to Home Screen via Safari Share menu',
      'WebRTC hardware-accelerated video & audio in Safari',
      'Ultra-fast load times with service worker offline caching',
      'Synchronized with your existing Vilo account and meeting history',
    ],
    fileUrl: '/download/ios',
    fileName: 'PWA Web App',
    fileSize: 'Lightweight PWA (< 2 MB)',
    fileSizeBytes: 2097152,
    minOsVersion: 'iOS 15.0+ (Safari)',
    isPublished: true,
    isLatest: true,
    downloadCount: 412,
    releaseDate: new Date('2026-11-01T00:00:00Z'),
  },
];

export let inMemoryAppReleases = [...DEFAULT_APP_RELEASES];

const AppRelease = mongoose.models.AppRelease || mongoose.model('AppRelease', appReleaseSchema);

export default AppRelease;

