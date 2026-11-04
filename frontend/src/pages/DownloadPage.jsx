import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Download,
  Laptop,
  Smartphone,
  Apple,
  Globe,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  ArrowRight,
  HelpCircle,
  Share,
  PlusSquare,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileCheck,
} from 'lucide-react';
import { downloadService, detectUserDevice } from '../services/downloadService.js';

export const DownloadPage = () => {
  const navigate = useNavigate();
  const [deviceInfo, setDeviceInfo] = useState(() => detectUserDevice());
  const [releases, setReleases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePlatformFilter, setActivePlatformFilter] = useState('all'); // 'all' | 'windows' | 'android' | 'ios'
  const [downloadingPlatform, setDownloadingPlatform] = useState(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [expandedInstructions, setExpandedInstructions] = useState({
    windows: false,
    android: false,
    ios: false,
  });

  useEffect(() => {
    setDeviceInfo(detectUserDevice());

    downloadService.getLatestReleases().then((data) => {
      if (Array.isArray(data) && data.length > 0) {
        setReleases(data);
      } else {
        // Fallback default releases
        setReleases([
          {
            platform: 'windows',
            version: '1.2.0',
            title: 'Vilo for Windows',
            description: 'Standalone desktop meeting app for Windows 10 & 11 with system audio, floating window, and auto-updates.',
            fileSize: '81.2 MB',
            fileSizeBytes: 85094667,
            sha256: '5aae293bad75567398d7ba56a04d0c8c41f9964d58e23cc4806936dce9c100cc',
            fileName: 'vilo-setup-1.2.0.exe',
            minOsVersion: 'Windows 10 / 11 (64-bit)',
            releaseNotes: [
              'Crystal-clear WebRTC video & multi-participant audio pipeline',
              'Multilingual live transcription with Gemini AI summaries',
              'Screen sharing and picture-in-picture floating window',
              'Direct desktop notifications and auto-updates',
            ],
            downloadCount: 342,
          },
          {
            platform: 'android',
            version: '1.2.0',
            title: 'Vilo for Android',
            description: 'Installable APK package optimized for mobile meetings, swipe controls, and adaptive video stream quality.',
            fileSize: '18.4 MB',
            fileName: 'vilo-app-1.2.0.apk',
            minOsVersion: 'Android 8.0 (Oreo) or later',
            releaseNotes: [
              'Touch-optimized meeting layout with mobile swipe gestures',
              'Adaptive video streaming for cellular and Wi-Fi networks',
              'Verbatim speech capture in Hindi, Marathi, and Hinglish',
              'One-tap meeting joining with room codes',
            ],
            downloadCount: 528,
          },
          {
            platform: 'ios',
            version: '1.2.0',
            title: 'Vilo for iPhone & iPad',
            description: 'Safari Progressive Web App with standalone full-screen display, notch support, and zero App Store delay.',
            fileSize: 'Lightweight PWA (< 2 MB)',
            fileName: 'PWA Web App',
            minOsVersion: 'iOS 15.0+ (Safari)',
            releaseNotes: [
              'Native-like standalone full-screen UI with iOS notch support',
              'Instant Add to Home Screen via Safari Share menu',
              'Hardware-accelerated WebRTC video and audio in Safari',
              'Always synchronized with your existing account',
            ],
            downloadCount: 412,
          },
        ]);
      }
      setLoading(false);
    });
  }, []);

  const toggleInstructions = (platform) => {
    setExpandedInstructions((prev) => ({
      ...prev,
      [platform]: !prev[platform],
    }));
  };

  const handleDownload = async (platform) => {
    if (platform === 'ios') {
      navigate('/download/ios');
      return;
    }

    setDownloadingPlatform(platform);
    setDownloadProgress(15);

    const timer1 = setTimeout(() => setDownloadProgress(45), 250);
    const timer2 = setTimeout(() => setDownloadProgress(80), 600);
    const timer3 = setTimeout(() => {
      setDownloadProgress(100);
      downloadService.triggerFileDownload(platform);
      setTimeout(() => {
        setDownloadingPlatform(null);
        setDownloadProgress(0);
      }, 1500);
    }, 1000);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  };

  const windowsRelease = releases.find((r) => r.platform === 'windows') || {};
  const androidRelease = releases.find((r) => r.platform === 'android') || {};
  const iosRelease = releases.find((r) => r.platform === 'ios') || {};

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-[#090d16]/80 backdrop-blur-md sticky top-0 z-40 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/vilo-logo-white.png" alt="Vilo" className="h-7 w-auto object-contain" />
          <span className="font-extrabold text-base tracking-tight text-white hidden sm:inline">Vilo</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="px-3.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-xs font-semibold text-slate-200 transition"
          >
            Open Web App
          </Link>
          <Link
            to="/login"
            className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white shadow-sm shadow-purple-600/30 transition"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        {/* Hero Section */}
        <div className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-950/60 border border-purple-800/60 text-purple-400 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Official Multi-Platform Download Center • v1.2.0</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Download Vilo for All Your Devices
          </h1>

          <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl mx-auto">
            Experience ultra-smooth video meetings, live verbatim transcription in Indian languages, and Gemini AI meeting summaries natively on Windows laptops, Android phones, and iPhones.
          </p>
        </div>

        {/* Auto-Detected Device Hero Recommendation Banner */}
        <div className="p-6 rounded-3xl bg-gradient-to-r from-purple-950/40 via-indigo-950/40 to-slate-900 border border-purple-500/30 shadow-xl shadow-purple-950/20 relative overflow-hidden">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/20 border border-purple-500/40 text-purple-400 flex items-center justify-center shrink-0">
                {deviceInfo.os === 'windows' ? (
                  <Laptop className="w-7 h-7" />
                ) : deviceInfo.os === 'android' ? (
                  <Smartphone className="w-7 h-7" />
                ) : (
                  <Apple className="w-7 h-7" />
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/60">
                    Recommended for Your Device
                  </span>
                  <span className="text-xs text-slate-400">Detected: <strong>{deviceInfo.name}</strong></span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white">
                  {deviceInfo.os === 'windows'
                    ? 'Vilo for Windows 10 & 11 (64-bit)'
                    : deviceInfo.os === 'android'
                    ? 'Vilo for Android (.apk)'
                    : 'Vilo for iPhone & iPad (Safari PWA)'}
                </h3>
                <p className="text-xs text-slate-400 max-w-xl">
                  {deviceInfo.os === 'windows'
                    ? 'Native desktop application with standalone window, screen sharing, and live AI summary support.'
                    : deviceInfo.os === 'android'
                    ? 'Direct APK package with mobile touch gestures, background audio, and low-latency WebRTC streams.'
                    : 'Fast install via Safari Add to Home Screen with full-screen experience and zero App Store delay.'}
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full md:w-auto">
              <button
                onClick={() => handleDownload(deviceInfo.recommendedPlatform)}
                disabled={Boolean(downloadingPlatform)}
                className="w-full md:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-purple-600/30 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {downloadingPlatform === deviceInfo.recommendedPlatform ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Preparing Download ({downloadProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>
                      {deviceInfo.os === 'ios' ? 'View iPhone Installation Guide' : 'Download Now'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Platform Filter Buttons */}
        <div className="flex items-center justify-center gap-2 pt-2">
          {[
            { id: 'all', label: 'All Platforms' },
            { id: 'windows', label: 'Windows', icon: Laptop },
            { id: 'android', label: 'Android', icon: Smartphone },
            { id: 'ios', label: 'iPhone / iOS', icon: Apple },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = activePlatformFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActivePlatformFilter(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/30'
                    : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3 Platform Download Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card 1: Windows Application */}
          {(activePlatformFilter === 'all' || activePlatformFilter === 'windows') && (
            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center font-bold">
                    <Laptop className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-950/60 text-sky-400 border border-sky-800/60">
                    Windows 10 / 11
                  </span>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-white">Vilo for Windows</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Native desktop client with standalone window, custom titlebar, and system notifications.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>File Format:</span>
                    <span className="font-semibold text-slate-200">.exe Installer</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>File Size:</span>
                    <span className="font-semibold text-slate-200">{windowsRelease.fileSize || '81.2 MB'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Version:</span>
                    <span className="font-semibold text-slate-200">v{windowsRelease.version || '1.2.0'}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Key Features:
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                      <span>Standalone desktop application window</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                      <span>Direct screen & tab audio sharing</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                      <span>Live speech transcription & AI summaries</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-800">
                <button
                  onClick={() => handleDownload('windows')}
                  disabled={downloadingPlatform === 'windows'}
                  className="w-full py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {downloadingPlatform === 'windows' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Downloading ({downloadProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Download for Windows (.exe)</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => toggleInstructions('windows')}
                  className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition flex items-center justify-center gap-1"
                >
                  <span>Installation Instructions</span>
                  {expandedInstructions.windows ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {expandedInstructions.windows && (
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300 space-y-1.5 animate-fadeIn">
                    <p>1. Click <strong>Download for Windows</strong> above to get <code>vilo-setup-1.2.0.exe</code>.</p>
                    <p>2. Double-click the downloaded file in your Downloads folder.</p>
                    <p>3. If Windows SmartScreen appears, click <em>More Info</em> &rarr; <em>Run anyway</em>.</p>
                    <p>4. Follow setup wizard and sign in with your Google account.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Card 2: Android Application */}
          {(activePlatformFilter === 'all' || activePlatformFilter === 'android') && (
            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-bold">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
                    Android 8.0+
                  </span>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-white">Vilo for Android</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Installable APK package tailored for Android smartphones and tablets with gesture navigation.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>File Format:</span>
                    <span className="font-semibold text-slate-200">.apk Package</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>File Size:</span>
                    <span className="font-semibold text-slate-200">{androidRelease.fileSize || '18.4 MB'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Version:</span>
                    <span className="font-semibold text-slate-200">v{androidRelease.version || '1.2.0'}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Key Features:
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Adaptive mobile video bandwidth optimizer</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Touch-optimized participant video grid</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>One-tap joining via meeting room codes</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-800">
                <button
                  onClick={() => handleDownload('android')}
                  disabled={downloadingPlatform === 'android'}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {downloadingPlatform === 'android' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Downloading ({downloadProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Download Android APK</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => toggleInstructions('android')}
                  className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition flex items-center justify-center gap-1"
                >
                  <span>Installation Instructions</span>
                  {expandedInstructions.android ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {expandedInstructions.android && (
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300 space-y-1.5 animate-fadeIn">
                    <p>1. Tap <strong>Download Android APK</strong> to save <code>vilo-app-1.2.0.apk</code>.</p>
                    <p>2. Open your notification panel or <em>Downloads</em> folder.</p>
                    <p>3. If prompted, toggle on <em>Allow installs from this source</em>.</p>
                    <p>4. Tap <strong>Install</strong> and launch Vilo on your Android device.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Card 3: iPhone / iOS Application */}
          {(activePlatformFilter === 'all' || activePlatformFilter === 'ios') && (
            <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center font-bold">
                    <Apple className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-950/60 text-purple-400 border border-purple-800/60">
                    iOS 15.0+ Safari PWA
                  </span>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-white">Vilo for iPhone & iPad</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Installable Progressive Web App via Safari Add to Home Screen with full-screen standalone display.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Installation Type:</span>
                    <span className="font-semibold text-slate-200">Safari Home Screen PWA</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>App Store Delay:</span>
                    <span className="font-semibold text-emerald-400">Zero (Instant Install)</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Compatibility:</span>
                    <span className="font-semibold text-slate-200">iPhone, iPad (iOS 15+)</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Key Features:
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                      <span>Full screen edge-to-edge UI with iOS notch support</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                      <span>WebRTC audio & video acceleration in Safari</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                      <span>Instant launch from iPhone home screen</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-800">
                <Link
                  to="/download/ios"
                  className="w-full py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md shadow-purple-600/20 transition flex items-center justify-center gap-2"
                >
                  <Share className="w-4 h-4" />
                  <span>How to Install on iPhone (Safari)</span>
                </Link>

                <button
                  onClick={() => toggleInstructions('ios')}
                  className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>Quick Safari Instructions</span>
                  {expandedInstructions.ios ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {expandedInstructions.ios && (
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300 space-y-1.5 animate-fadeIn">
                    <p>1. Open this website in <strong>Apple Safari</strong> on your iPhone.</p>
                    <p>2. Tap the <strong>Share button</strong> (square with arrow up) at the bottom toolbar.</p>
                    <p>3. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                    <p>4. Tap <strong>Add</strong> in the top-right corner to place Vilo on your home screen.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Security & Verification Footer Banner */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>
              All Vilo application packages are digitally signed and verified with SHA-256 integrity checksums.
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-300">
            <Link to="/download/windows" className="hover:text-white transition">Windows Hub</Link>
            <span>•</span>
            <Link to="/download/android" className="hover:text-white transition">Android Hub</Link>
            <span>•</span>
            <Link to="/download/ios" className="hover:text-white transition">iPhone Hub</Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default DownloadPage;

