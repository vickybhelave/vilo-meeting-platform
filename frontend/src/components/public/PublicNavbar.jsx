import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight, Video, Download, Sparkles } from 'lucide-react';
import { ViloLogoMark, ViloWingedWordmark } from '../ViloLogo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { STORAGE_KEYS } from '../../utils/constants.js';

export const PublicNavbar = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN));
  const loggedIn = isAuthenticated || hasToken;

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 16);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on navigation
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#FFF8EF]/95 backdrop-blur-md shadow-sm border-b border-[#EDE4D8]'
          : 'bg-[#FFF8EF]/80 backdrop-blur-sm border-b border-[#F5ECE0]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 sm:h-20 flex items-center justify-between">
        {/* Brand / Logo */}
        <Link
          to="/"
          className="flex items-center gap-2.5 sm:gap-3 group focus:outline-none focus:ring-2 focus:ring-[#F28C28]/40 rounded-xl px-1 py-0.5"
          title="Vilo - Home"
        >
          <ViloLogoMark className="w-9 h-9 sm:w-10 sm:h-10 group-hover:scale-105 transition-transform duration-200 drop-shadow-sm shrink-0" />
          <ViloWingedWordmark
            className="h-5 sm:h-6 w-auto object-contain select-none"
            variant="brand"
            alt="VILO"
          />
        </Link>

        {/* Desktop Minimal Navigation */}
        <nav className="hidden md:flex items-center gap-8">
          <Link
            to="/about"
            className={`text-sm font-semibold transition-colors duration-150 ${
              location.pathname === '/about' || location.pathname === '/'
                ? 'text-[#F28C28] font-bold'
                : 'text-[#242424] hover:text-[#F28C28]'
            }`}
          >
            About
          </Link>
          <Link
            to="/app"
            className="text-sm font-semibold text-[#242424] hover:text-[#F28C28] transition-colors duration-150 flex items-center gap-1.5"
          >
            <span>App</span>
            {loggedIn && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Active Session" />
            )}
          </Link>
          <a
            href="#download"
            className="text-sm font-semibold text-[#5A544E] hover:text-[#F28C28] transition-colors duration-150"
          >
            Download
          </a>
        </nav>

        {/* Desktop Action Buttons */}
        <div className="hidden md:flex items-center gap-3">
          {loggedIn ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F28C28] hover:bg-[#E07A16] active:bg-[#CC6B0F] text-white text-sm font-bold shadow-md shadow-[#F28C28]/25 transition-all duration-200 transform hover:-translate-y-0.5"
            >
              <Video className="w-4 h-4" />
              <span>Go to Dashboard</span>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-semibold text-[#242424] hover:text-[#F28C28] transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/app"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F28C28] hover:bg-[#E07A16] active:bg-[#CC6B0F] text-white text-sm font-bold shadow-md shadow-[#F28C28]/25 transition-all duration-200 transform hover:-translate-y-0.5"
              >
                <span>Launch App</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Toggle Button */}
        <div className="flex md:hidden items-center gap-2">
          <Link
            to="/app"
            className="px-3.5 py-1.5 rounded-full bg-[#F28C28] text-white text-xs font-bold shadow-sm"
          >
            App
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl text-[#242424] hover:bg-[#F2ECE1] transition-colors focus:outline-none focus:ring-2 focus:ring-[#F28C28]/50"
            aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#FFF8EF] border-b border-[#EDE4D8] px-4 pt-2 pb-6 space-y-3 shadow-xl transition-all animate-fadeIn">
          <div className="flex flex-col space-y-2 pt-2">
            <Link
              to="/about"
              className="px-4 py-2.5 rounded-xl text-base font-semibold text-[#242424] hover:bg-[#F5EBE0] hover:text-[#F28C28] transition-colors"
            >
              About
            </Link>
            <Link
              to="/app"
              className="px-4 py-2.5 rounded-xl text-base font-semibold text-[#242424] hover:bg-[#F5EBE0] hover:text-[#F28C28] transition-colors flex items-center justify-between"
            >
              <span>Vilo App</span>
              {loggedIn && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                  Signed In
                </span>
              )}
            </Link>
            <a
              href="#download"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-2.5 rounded-xl text-base font-semibold text-[#5A544E] hover:bg-[#F5EBE0] hover:text-[#F28C28] transition-colors"
            >
              Download App
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-2.5 rounded-xl text-base font-semibold text-[#5A544E] hover:bg-[#F5EBE0] hover:text-[#F28C28] transition-colors"
            >
              Features
            </a>
          </div>

          <div className="pt-4 border-t border-[#EDE4D8] flex flex-col gap-2.5">
            {loggedIn ? (
              <Link
                to="/dashboard"
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-bold text-center shadow-md shadow-[#F28C28]/25"
              >
                <Video className="w-4 h-4" />
                <span>Go to Dashboard</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="w-full py-2.5 rounded-xl border border-[#D9CFC4] text-[#242424] font-bold text-center hover:bg-[#F2ECE1] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/app"
                  className="w-full py-3 rounded-xl bg-[#F28C28] text-white font-bold text-center shadow-md shadow-[#F28C28]/25 flex items-center justify-center gap-2"
                >
                  <span>Launch Vilo App</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default PublicNavbar;

