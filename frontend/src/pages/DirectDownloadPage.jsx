import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Download,
  Laptop,
  Smartphone,
  Apple,
  CheckCircle2,
  Share,
  PlusSquare,
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  FileCheck,
  ExternalLink,
} from 'lucide-react';
import { downloadService } from '../services/downloadService.js';

export const DirectDownloadPage = ({ defaultPlatform = '' }) => {
  const { platform: routePlatform } = useParams();
  const platform = (routePlatform || defaultPlatform || 'windows').toLowerCase();

  const [downloadStarted, setDownloadStarted] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [release, setRelease] = useState(null);

  useEffect(() => {
    downloadService
      .getPlatformRelease(platform)
      .then((rel) => {
        if (rel) setRelease(rel);
      })
      .catch(() => {});
  }, [platform]);

  useEffect(() => {
    // Automatically initiate download for Windows and Android
    if (platform === 'windows' || platform === 'android') {
      const timer = setTimeout(() => {
        setDownloadStarted(true);
        setDownloadProgress(25);
        setTimeout(() => setDownloadProgress(60), 300);
        setTimeout(() => {
          setDownloadProgress(100);
          downloadService.triggerFileDownload(platform);
        }, 800);
      }, 700);

      return () => clearTimeout(timer);
    }
  }, [platform]);

  const handleManualDownload = () => {
    setDownloadStarted(true);
    setDownloadProgress(100);
    downloadService.triggerFileDownload(platform);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-[#090d16]/80 backdrop-blur-md sticky top-0 z-40 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <Link to="/download" className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Download Center</span>
        </Link>

        <Link to="/" className="flex items-center gap-2">
          <img src="/vilo-logo-white.png" alt="Vilo" className="h-6 w-auto" />
          <span className="font-bold text-sm text-white">Vilo</span>
        </Link>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-10">
        {/* WINDOWS PLATFORM */}
        {platform === 'windows' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center mx-auto shadow-lg shadow-sky-500/10">
                <Laptop className="w-8 h-8" />
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
                Downloading Vilo for Windows
              </h1>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Your direct download for <code>vilo-setup-1.2.0.exe</code> will begin automatically.
              </p>
            </div>

            {/* Progress Card */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 max-w-lg mx-auto text-center">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>File: <strong>{release?.fileName || (platform === 'windows' ? 'vilo-setup-1.2.0.exe' : 'vilo-app-1.2.0.apk')}</strong></span>
                <span>Size: <strong>{release?.fileSize || (platform === 'windows' ? '81.2 MB' : '18.4 MB')}</strong></span>
              </div>

              <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-sky-500 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>

              <p className="text-xs text-slate-400">
                {downloadProgress === 100
                  ? '✓ Download initiated! Check your browser downloads bar.'
                  : `Initiating secure download (${downloadProgress}%)...`}
              </p>

              <button
                onClick={handleManualDownload}
                className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline transition cursor-pointer"
              >
                Click here if the download did not start automatically
              </button>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-sky-400" />
                <span>Next: How to Install on Windows</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-sky-950 text-sky-400 font-bold flex items-center justify-center text-[11px]">1</span>
                  <p className="font-semibold text-white">Open the Installer</p>
                  <p className="text-slate-400 text-[11px]">Find <code>vilo-setup-1.2.0.exe</code> in your Downloads folder and double-click to run.</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-sky-950 text-sky-400 font-bold flex items-center justify-center text-[11px]">2</span>
                  <p className="font-semibold text-white">SmartScreen Notice</p>
                  <p className="text-slate-400 text-[11px]">If Windows Defender shows a prompt, click <strong>More info</strong> then <strong>Run anyway</strong>.</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-sky-950 text-sky-400 font-bold flex items-center justify-center text-[11px]">3</span>
                  <p className="font-semibold text-white">Start Meeting</p>
                  <p className="text-slate-400 text-[11px]">Launch Vilo from your Desktop shortcut and sign in with your Google account.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ANDROID PLATFORM */}
        {platform === 'android' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
                <Smartphone className="w-8 h-8" />
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
                Downloading Vilo for Android
              </h1>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Your direct APK download for <code>vilo-app-1.2.0.apk</code> will begin automatically.
              </p>
            </div>

            {/* Progress Card */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 max-w-lg mx-auto text-center">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>File: <strong>vilo-app-1.2.0.apk</strong></span>
                <span>Size: <strong>18.4 MB</strong></span>
              </div>

              <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>

              <p className="text-xs text-slate-400">
                {downloadProgress === 100
                  ? '✓ Download initiated! Check your Android notifications panel.'
                  : `Initiating secure download (${downloadProgress}%)...`}
              </p>

              <button
                onClick={handleManualDownload}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 underline transition cursor-pointer"
              >
                Click here if the download did not start automatically
              </button>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-400" />
                <span>Next: How to Install on Android</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-950 text-emerald-400 font-bold flex items-center justify-center text-[11px]">1</span>
                  <p className="font-semibold text-white">Tap Downloaded File</p>
                  <p className="text-slate-400 text-[11px]">Pull down your notification shade and tap <code>vilo-app-1.2.0.apk</code>.</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-950 text-emerald-400 font-bold flex items-center justify-center text-[11px]">2</span>
                  <p className="font-semibold text-white">Enable Unknown Sources</p>
                  <p className="text-slate-400 text-[11px]">If prompted by Android, go to Settings and toggle on <em>Allow installs from this source</em>.</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-800 space-y-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-950 text-emerald-400 font-bold flex items-center justify-center text-[11px]">3</span>
                  <p className="font-semibold text-white">Install and Open</p>
                  <p className="text-slate-400 text-[11px]">Tap <strong>Install</strong> on the prompt and open Vilo to join or host meetings.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* IPHONE / IOS PLATFORM (SAFARI PWA WALKTHROUGH) */}
        {platform === 'ios' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center mx-auto shadow-lg shadow-purple-500/10">
                <Apple className="w-8 h-8" />
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
                Install Vilo on iPhone & iPad
              </h1>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                On iOS, Vilo installs as a native-feel Progressive Web App directly through Apple Safari with zero App Store download required.
              </p>
            </div>

            {/* Step-by-Step Safari Walkthrough Cards */}
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-4">
                <span className="w-8 h-8 rounded-full bg-purple-950 text-purple-400 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5">
                  1
                </span>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-white">Open in Apple Safari</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Ensure you are browsing Vilo inside the official <strong>Safari</strong> browser on your iPhone or iPad.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-4">
                <span className="w-8 h-8 rounded-full bg-purple-950 text-purple-400 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5">
                  2
                </span>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                    <span>Tap the Share Button</span>
                    <Share className="w-4 h-4 text-purple-400" />
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Tap the <strong>Share icon</strong> (the square with an arrow pointing upward) located on Safari's bottom toolbar.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-4">
                <span className="w-8 h-8 rounded-full bg-purple-950 text-purple-400 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5">
                  3
                </span>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                    <span>Select "Add to Home Screen"</span>
                    <PlusSquare className="w-4 h-4 text-purple-400" />
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Scroll down the share sheet menu options and tap <strong>"Add to Home Screen"</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-4">
                <span className="w-8 h-8 rounded-full bg-purple-950 text-purple-400 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5">
                  4
                </span>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-white">Tap "Add" in Top-Right</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Confirm the app name <strong>Vilo</strong> and tap <strong>Add</strong> in the top-right corner. The Vilo icon will appear on your iPhone home screen!
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center pt-2">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md shadow-purple-600/30 transition"
              >
                <span>Launch Vilo Now</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default DirectDownloadPage;

