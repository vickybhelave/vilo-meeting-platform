import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Heart, ExternalLink, X, FileText, CheckCircle2 } from 'lucide-react';
import { ViloLogoMark, ViloWingedWordmark } from '../ViloLogo.jsx';

export const PublicFooter = () => {
  const [activeModal, setActiveModal] = useState(null); // 'terms' | 'privacy' | null

  return (
    <>
      <footer className="bg-[#FAF4EB] border-t border-[#EDE4D8] text-[#242424] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 lg:gap-12 mb-12">
            {/* Column 1: Brand & Tagline */}
            <div className="md:col-span-2 space-y-4">
              <Link to="/" className="inline-flex items-center gap-3">
                <ViloLogoMark className="w-9 h-9 drop-shadow-sm shrink-0" />
                <ViloWingedWordmark
                  className="h-5 sm:h-6 w-auto object-contain select-none"
                  variant="brand"
                  alt="VILO"
                />
              </Link>
              <p className="text-sm text-[#666059] max-w-md leading-relaxed">
                Vilo is the intelligent real-time video meeting platform built for seamless
                collaboration, crystal-clear WebRTC audio & video, live multilingual transcription,
                and instant AI-generated executive summaries.
              </p>
              <div className="flex items-center gap-2 text-xs text-[#8A837A] pt-2">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Production Server Active & Operational</span>
              </div>
            </div>

            {/* Column 2: Platform Navigation */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#999085]">
                Platform
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/about" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    About Vilo
                  </Link>
                </li>
                <li>
                  <Link to="/app" className="text-[#4D4741] hover:text-[#F28C28] transition-colors font-medium">
                    Open Vilo App
                  </Link>
                </li>
                <li>
                  <a href="#features" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    All 14 Features
                  </a>
                </li>
                <li>
                  <a href="#preview" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    Product Previews
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    How Vilo Works
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Apps & Legal */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#999085]">
                Downloads & Trust
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#download" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    Windows Desktop Installer
                  </a>
                </li>
                <li>
                  <a href="#download" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    Mobile & Web Access
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal('privacy')}
                    className="text-[#4D4741] hover:text-[#F28C28] transition-colors text-left"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal('terms')}
                    className="text-[#4D4741] hover:text-[#F28C28] transition-colors text-left"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <a href="#faq" className="text-[#4D4741] hover:text-[#F28C28] transition-colors">
                    Frequently Asked Questions
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="pt-8 border-t border-[#EDE4D8] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#77716A]">
            <p>© {new Date().getFullYear()} Vilo Real-Time Meeting Platform. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>WebRTC Encrypted Peer Connections</span>
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* Privacy Policy Modal */}
      {activeModal === 'privacy' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#FFFDF9] rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-[#EDE4D8] max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-[#EDE4D8]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#F28C28]" />
                <h3 className="text-lg font-bold text-[#242424]">Vilo Privacy Policy</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-[#F2ECE1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto py-4 space-y-4 text-sm text-[#4D4741] leading-relaxed pr-2">
              <p>
                <strong>Effective Date:</strong> November 2026
              </p>
              <h4 className="font-bold text-[#242424]">1. Zero Unsolicited Data Harvesting</h4>
              <p>
                Vilo connects audio and video streams directly between participants using peer-to-peer
                WebRTC encryption. Video and raw audio streams are never stored permanently on our servers.
              </p>
              <h4 className="font-bold text-[#242424]">2. Multilingual AI Transcriptions & Summaries</h4>
              <p>
                Live audio transcription chunks are processed securely in memory to produce real-time
                subtitles and Gemini executive summaries. Once the meeting ends and summaries are saved to
                your private account, intermediate raw audio chunks are immediately purged.
              </p>
              <h4 className="font-bold text-[#242424]">3. User Authentication</h4>
              <p>
                Authentication is handled securely via Firebase Google Sign-In. We only store your email
                address, display name, and profile avatar for session management and meeting invitations.
              </p>
              <h4 className="font-bold text-[#242424]">4. Desktop Telemetry</h4>
              <p>
                The Vilo Windows Electron application does not collect background system telemetry or
                keystrokes. All local configuration is stored strictly within your user profile directory.
              </p>
            </div>
            <div className="pt-4 border-t border-[#EDE4D8] flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-5 py-2 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#E07A16] transition-colors"
              >
                Understood & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms of Service Modal */}
      {activeModal === 'terms' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#FFFDF9] rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-[#EDE4D8] max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-[#EDE4D8]">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F28C28]" />
                <h3 className="text-lg font-bold text-[#242424]">Vilo Terms of Service</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-[#F2ECE1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto py-4 space-y-4 text-sm text-[#4D4741] leading-relaxed pr-2">
              <h4 className="font-bold text-[#242424]">1. Acceptance of Terms</h4>
              <p>
                By accessing or using Vilo in your browser or through the desktop installer, you agree to
                comply with these terms of service and all applicable laws.
              </p>
              <h4 className="font-bold text-[#242424]">2. Permitted Use</h4>
              <p>
                Vilo is provided for personal, educational, and business video communication. Users must not
                conduct illegal activities, transmit malicious content, or attempt unauthorized penetration of
                the WebRTC signaling or meeting rooms.
              </p>
              <h4 className="font-bold text-[#242424]">3. AI Generated Content Notice</h4>
              <p>
                AI summaries and transcription services are provided as productivity aids. While Vilo utilizes
                high-accuracy Gemini AI models, participants should verify critical details and action items
                independently.
              </p>
              <h4 className="font-bold text-[#242424]">4. Availability</h4>
              <p>
                Vilo is provided "as is" with continuous efforts to maintain 99.9% uptime, peer-to-peer WebRTC
                quality, and rapid low-latency response times.
              </p>
            </div>
            <div className="pt-4 border-t border-[#EDE4D8] flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-5 py-2 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#E07A16] transition-colors"
              >
                I Agree & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PublicFooter;

