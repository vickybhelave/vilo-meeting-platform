import React from 'react';

/**
 * Vilo Camera Logo Mark (Icon Only)
 * High-fidelity vector recreation of the 3D stylized rounded triangle video camera ribbon
 */
export const ViloLogoMark = ({ className = 'w-[38px] h-[38px] sm:w-[42px] sm:h-[42px] shrink-0', ...props }) => {
  return (
    <svg
      viewBox="18 16 85 66"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <defs>
        {/* Main Ribbon Loop Gradient: Violet -> Indigo -> Blue */}
        <linearGradient id="viloRibbonMain" x1="15%" y1="85%" x2="85%" y2="15%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="35%" stopColor="#6366F1" />
          <stop offset="70%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>

        {/* Top-Right Highlight Curve */}
        <linearGradient id="viloRibbonTop" x1="20%" y1="20%" x2="90%" y2="40%">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="50%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>

        {/* Bottom Fold Shadow/Depth */}
        <linearGradient id="viloRibbonBottom" x1="30%" y1="40%" x2="60%" y2="95%">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="50%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>

        {/* Projector / Camera Lens Cone on the right */}
        <linearGradient id="viloLensGrad" x1="0%" y1="30%" x2="100%" y2="70%">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="60%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* Camera Lens Cone on Right */}
      <path
        d="M 76 38 L 94 30 C 97.5 28.5 101 31 101 35 L 101 61 C 101 65 97.5 67.5 94 66 L 76 58 Z"
        fill="url(#viloLensGrad)"
      />

      {/* Base Ribbon Loop (Outer Rounded Triangle with Inner Cutout) */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 36 18 C 30 18 24 22 22 28 C 20 34 21 41 25 47 L 42 74 C 45 79 51 82 57 80 C 62 78 65 73 67 68 L 79 38 C 81 33 80 27 76 23 C 72 19 66 18 60 18 Z M 40 32 C 37 32 35 34 36 37 L 45 56 C 46 58 49 60 52 59 C 55 58 56 55 57 53 L 64 36 C 65 33 63 32 60 32 Z"
        fill="url(#viloRibbonMain)"
      />

      {/* Top Overlap Highlight for 3D Dimension */}
      <path
        d="M 28 24 C 33 19 40 18 50 18 L 68 18 C 74 18 79 22 80 28 C 81 34 78 42 75 48 C 69 40 63 34 52 32 C 43 30 35 29 28 24 Z"
        fill="url(#viloRibbonTop)"
        opacity="0.85"
      />

      {/* Subtle Inner Glow/Reflection */}
      <path
        d="M 37 34 C 42 33 52 33 61 34 C 58 40 54 48 49 55 C 44 46 40 39 37 34 Z"
        fill="#FFFFFF"
        opacity="0.22"
      />
    </svg>
  );
};

import viloLogoBrand from '../assets/vilo-logo-brand.png';
import viloLogoMidnight from '../assets/vilo-logo-midnight.png';
import viloLogoVibrant from '../assets/vilo-logo-vibrant.png';
import viloLogoWhite from '../assets/vilo-logo-white.png';
import viloLogoBlack from '../assets/vilo-logo-black.png';

/**
 * Custom Winged VILO Brand Wordmark Component
 * Renders the exact aerodynamic winged 'VILO' logo with the signature teal speed streak
 * Supports: 'brand' (Violet/Indigo/Blue gradient), 'midnight', 'white', or 'black'
 */
export const ViloWingedWordmark = ({
  className = 'h-5 sm:h-6 w-auto object-contain select-none',
  variant = 'brand',
  alt = 'VILO',
  ...props
}) => {
  if (variant === 'midnight') {
    return (
      <img
        src={viloLogoMidnight}
        alt={alt}
        className={className}
        draggable={false}
        {...props}
      />
    );
  }

  if (variant === 'black') {
    return (
      <img
        src={viloLogoBlack}
        alt={alt}
        className={className}
        draggable={false}
        {...props}
      />
    );
  }

  if (variant === 'white') {
    return (
      <img
        src={viloLogoWhite}
        alt={alt}
        className={className}
        draggable={false}
        {...props}
      />
    );
  }

  // Default: 'brand' / 'auto' - Royal Indigo-Violet-Blue Gradient in light mode, Vibrant in dark mode
  return (
    <>
      <img
        src={viloLogoBrand}
        alt={alt}
        className={`${className} dark:hidden drop-shadow-sm`}
        draggable={false}
        {...props}
      />
      <img
        src={viloLogoVibrant}
        alt={alt}
        className={`${className} hidden dark:block drop-shadow-sm`}
        draggable={false}
        {...props}
      />
    </>
  );
};

export const ViloWingedLogo = ViloWingedWordmark;

/**
 * Vilo Brand Header Component (App Camera Logo Mark + Custom Winged VILO Wordmark)
 */
export const ViloBrand = ({
  className = 'flex items-center gap-2.5 sm:gap-3',
  showLogoMark = true,
  logoClassName = 'w-[38px] h-[38px] sm:w-[42px] sm:h-[42px] shrink-0 drop-shadow-md',
  wordmarkClassName = 'h-5 sm:h-6 w-auto object-contain select-none',
  variant = 'brand',
  showText = true,
}) => {
  return (
    <div className={className}>
      {showLogoMark && <ViloLogoMark className={logoClassName} />}
      {showText && (
        <ViloWingedWordmark
          className={wordmarkClassName}
          variant={variant}
          alt="VILO"
        />
      )}
    </div>
  );
};

export default ViloBrand;
