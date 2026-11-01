import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  RotateCcw,
  Sun,
  Contrast,
  Palette,
  Sliders,
  Check,
  VideoOff,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import {
  CAMERA_FILTERS,
  videoEffectsService,
} from '../services/videoEffectsService.js';

export const VisualEffectsModal = ({
  isOpen,
  onClose,
  activeEffect = {
    filterId: 'none',
    intensity: 100,
    adjustments: {
      brightness: 0,
      contrast: 0,
      saturation: 100,
      blurRadius: 4,
    },
  },
  onApplyEffect,
  localStream = null,
  isVideoMuted = false,
}) => {
  // Normalize initial activeEffect
  const normalizedInitial = {
    filterId: activeEffect?.filterId || activeEffect?.type || 'none',
    intensity: typeof activeEffect?.intensity === 'number' ? activeEffect.intensity : 100,
    adjustments: {
      brightness: activeEffect?.adjustments?.brightness ?? 0,
      contrast: activeEffect?.adjustments?.contrast ?? 0,
      saturation: activeEffect?.adjustments?.saturation ?? 100,
      blurRadius: activeEffect?.adjustments?.blurRadius ?? 4,
    },
  };

  const [selectedFilterId, setSelectedFilterId] = useState(normalizedInitial.filterId);
  const [intensity, setIntensity] = useState(normalizedInitial.intensity);
  const [adjustments, setAdjustments] = useState(normalizedInitial.adjustments);
  const [showAdjustments, setShowAdjustments] = useState(false);

  const previewVideoRef = useRef(null);
  const carouselRef = useRef(null);

  // Sync with prop changes
  useEffect(() => {
    if (activeEffect) {
      const fid = activeEffect.filterId || activeEffect.type || 'none';
      setSelectedFilterId(fid);
      setIntensity(typeof activeEffect.intensity === 'number' ? activeEffect.intensity : 100);
      setAdjustments({
        brightness: activeEffect.adjustments?.brightness ?? 0,
        contrast: activeEffect.adjustments?.contrast ?? 0,
        saturation: activeEffect.adjustments?.saturation ?? 100,
        blurRadius: activeEffect.adjustments?.blurRadius ?? 4,
      });
    }
  }, [activeEffect, isOpen]);

  // Hook up preview video
  useEffect(() => {
    if (isOpen && previewVideoRef.current && localStream) {
      previewVideoRef.current.srcObject = localStream;
      previewVideoRef.current.muted = true;
      previewVideoRef.current.defaultMuted = true;
      previewVideoRef.current.volume = 0;
      previewVideoRef.current.play().catch(() => {});
    }
  }, [isOpen, localStream]);

  if (!isOpen) return null;

  // Selected filter definition
  const currentFilterDef = CAMERA_FILTERS.find((f) => f.id === selectedFilterId) || CAMERA_FILTERS[0];

  // Helper to emit updated effect
  const emitEffect = (newFilterId, newIntensity, newAdjustments) => {
    const config = {
      filterId: newFilterId,
      intensity: newIntensity,
      adjustments: newAdjustments,
    };
    onApplyEffect?.(config);
  };

  // Handle filter selection
  const handleSelectFilter = (filterId) => {
    setSelectedFilterId(filterId);
    emitEffect(filterId, intensity, adjustments);
  };

  // Handle intensity slider
  const handleIntensityChange = (val) => {
    const num = Number(val);
    setIntensity(num);
    emitEffect(selectedFilterId, num, adjustments);
  };

  // Handle single adjustment slider
  const handleAdjustmentChange = (key, val) => {
    const nextAdjustments = {
      ...adjustments,
      [key]: Number(val),
    };
    setAdjustments(nextAdjustments);
    emitEffect(selectedFilterId, intensity, nextAdjustments);
  };

  // Reset everything back to Original
  const handleResetAll = () => {
    const defaultAdjustments = {
      brightness: 0,
      contrast: 0,
      saturation: 100,
      blurRadius: 4,
    };
    setSelectedFilterId('none');
    setIntensity(100);
    setAdjustments(defaultAdjustments);
    emitEffect('none', 100, defaultAdjustments);
  };

  // Reset adjustments sliders only
  const handleResetAdjustments = () => {
    const resetAdj = {
      brightness: 0,
      contrast: 0,
      saturation: 100,
      blurRadius: adjustments.blurRadius ?? 4,
    };
    setAdjustments(resetAdj);
    emitEffect(selectedFilterId, intensity, resetAdj);
  };

  // Carousel scroll helpers
  const scrollCarousel = (direction) => {
    if (carouselRef.current) {
      const scrollAmount = direction === 'left' ? -240 : 240;
      carouselRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const hasAnyAdjustmentActive =
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 100;

  const isEffectActive = selectedFilterId !== 'none' || hasAnyAdjustmentActive;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-slideUp sm:animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Instagram-style Gradient Branding */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between bg-slate-900/90 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 p-0.5 shadow-md flex items-center justify-center">
              <div className="w-full h-full bg-slate-950/40 rounded-[14px] flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4 fill-white" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white tracking-wide">Camera Filters</h3>
                {isEffectActive && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-300 border border-pink-500/30">
                    Active
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">Instagram-style live camera color grading</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isEffectActive && (
              <button
                type="button"
                onClick={handleResetAll}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700/80 transition flex items-center gap-1.5 cursor-pointer"
                title="Reset to Original camera"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              title="Close filter selector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Video Preview Box */}
        <div className="p-4 sm:p-5 pb-3">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner flex items-center justify-center group">
            {!isVideoMuted && localStream ? (
              <video
                ref={previewVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-500 p-6 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
                  <VideoOff className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-300">Camera is turned off</p>
                <p className="text-[11px] text-slate-400">Filters will apply when camera is switched on</p>
              </div>
            )}

            {/* Active Filter Overlay Pill */}
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold text-white bg-black/60 backdrop-blur-md border border-white/10 shadow-lg flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-gradient-to-r from-amber-400 to-pink-500 animate-pulse" />
                <span>{currentFilterDef.name}</span>
                {currentFilterDef.hasIntensity && (
                  <span className="text-[11px] text-pink-300 font-medium">· {intensity}%</span>
                )}
              </span>
            </div>

            {/* Live Indicator */}
            <div className="absolute top-3 right-3">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase text-emerald-400 bg-emerald-950/80 border border-emerald-500/30 backdrop-blur-md shadow">
                WebRTC Outgoing
              </span>
            </div>
          </div>
        </div>

        {/* Intensity Slider Bar (if selected filter supports intensity) */}
        {currentFilterDef.hasIntensity && (
          <div className="px-5 py-2.5 bg-slate-950/50 border-y border-slate-800/60 flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-300 whitespace-nowrap min-w-16">
              Intensity
            </span>
            <input
              type="range"
              min="0"
              max="100"
              value={intensity}
              onChange={(e) => handleIntensityChange(e.target.value)}
              className="w-full accent-pink-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer transition"
            />
            <span className="text-xs font-mono font-bold text-pink-400 min-w-10 text-right">
              {intensity}%
            </span>
          </div>
        )}

        {/* If Blur filter is active, provide Blur Radius Slider */}
        {currentFilterDef.isBlur && (
          <div className="px-5 py-2.5 bg-slate-950/50 border-b border-slate-800/60 flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-300 whitespace-nowrap min-w-16">
              Blur Radius
            </span>
            <input
              type="range"
              min="1"
              max="15"
              step="0.5"
              value={adjustments.blurRadius ?? 4}
              onChange={(e) => handleAdjustmentChange('blurRadius', e.target.value)}
              className="w-full accent-blue-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer transition"
            />
            <span className="text-xs font-mono font-bold text-blue-400 min-w-10 text-right">
              {adjustments.blurRadius ?? 4}px
            </span>
          </div>
        )}

        {/* Instagram Stories Filter Carousel */}
        <div className="relative p-4 sm:p-5">
          {/* Scroll arrow buttons for desktop */}
          <button
            type="button"
            onClick={() => scrollCarousel('left')}
            className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-800/90 hover:bg-slate-700 text-white shadow-lg items-center justify-center border border-white/10 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollCarousel('right')}
            className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-800/90 hover:bg-slate-700 text-white shadow-lg items-center justify-center border border-white/10 transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div
            ref={carouselRef}
            className="flex items-center gap-4 overflow-x-auto scrollbar-none py-2 px-1 scroll-smooth"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {CAMERA_FILTERS.map((filter) => {
              const isSelected = selectedFilterId === filter.id;

              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => handleSelectFilter(filter.id)}
                  className="flex flex-col items-center gap-2 shrink-0 group transition focus:outline-none cursor-pointer"
                >
                  {/* Instagram Story Gradient Ring when Selected */}
                  <div
                    className={`p-[2.5px] rounded-full transition-all duration-300 ${
                      isSelected
                        ? 'bg-gradient-to-tr from-yellow-400 via-rose-500 to-purple-600 scale-105 shadow-lg shadow-pink-500/20'
                        : 'bg-transparent hover:scale-102'
                    }`}
                  >
                    {/* Inner Lens Badge */}
                    <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-full p-1 bg-slate-900 border border-slate-800/80 flex items-center justify-center relative overflow-hidden">
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center text-white relative shadow-inner overflow-hidden"
                        style={{ background: filter.previewGradient }}
                      >
                        {isSelected && (
                          <div className="absolute inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center animate-fadeIn">
                            <Check className="w-5 h-5 text-white stroke-[2.5]" />
                          </div>
                        )}
                        {!isSelected && filter.id === 'none' && (
                          <span className="text-[10px] font-bold text-white/90 uppercase tracking-wider">
                            Raw
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Filter Name */}
                  <span
                    className={`text-xs font-semibold tracking-tight transition truncate max-w-[76px] ${
                      isSelected
                        ? 'text-white font-bold'
                        : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    {filter.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine-Tuning Adjustments Drawer Accordion */}
        <div className="border-t border-slate-800/80 bg-slate-950/40">
          <div className="px-5 py-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAdjustments((prev) => !prev)}
              className="text-xs font-bold text-slate-300 hover:text-white flex items-center gap-2 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-pink-400" />
              <span>Fine-Tune Sliders</span>
              {hasAnyAdjustmentActive && (
                <span className="w-2 h-2 rounded-full bg-pink-400 animate-pulse" />
              )}
            </button>

            {hasAnyAdjustmentActive && (
              <button
                type="button"
                onClick={handleResetAdjustments}
                className="text-[11px] font-semibold text-slate-400 hover:text-white transition cursor-pointer"
              >
                Reset Sliders
              </button>
            )}
          </div>

          {showAdjustments && (
            <div className="px-5 pb-5 pt-1 space-y-3.5 animate-fadeIn">
              {/* Brightness Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    Brightness
                  </span>
                  <span className="font-mono text-slate-400 text-[11px]">
                    {adjustments.brightness > 0 ? `+${adjustments.brightness}%` : `${adjustments.brightness}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  value={adjustments.brightness}
                  onChange={(e) => handleAdjustmentChange('brightness', e.target.value)}
                  className="w-full accent-amber-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Contrast Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium flex items-center gap-1.5">
                    <Contrast className="w-3.5 h-3.5 text-indigo-400" />
                    Contrast
                  </span>
                  <span className="font-mono text-slate-400 text-[11px]">
                    {adjustments.contrast > 0 ? `+${adjustments.contrast}%` : `${adjustments.contrast}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  value={adjustments.contrast}
                  onChange={(e) => handleAdjustmentChange('contrast', e.target.value)}
                  className="w-full accent-indigo-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Saturation Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-pink-400" />
                    Saturation
                  </span>
                  <span className="font-mono text-slate-400 text-[11px]">
                    {adjustments.saturation}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="200"
                  value={adjustments.saturation}
                  onChange={(e) => handleAdjustmentChange('saturation', e.target.value)}
                  className="w-full accent-pink-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer info note */}
        <div className="px-5 py-3 bg-slate-900 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Eye className="w-3.5 h-3.5 text-pink-400" />
            Applied in real-time to all call participants
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default VisualEffectsModal;
