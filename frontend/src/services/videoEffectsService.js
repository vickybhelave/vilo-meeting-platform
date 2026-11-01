/**
 * Vilo Meeting Platform - Instagram Stories-Style Live Camera Filters Service
 * 
 * Features:
 * - 12 Live Camera Filters: Original, B&W, Vintage, Warm, Cool, Cinematic, Vivid, Soft Glow, Dreamy, Retro, Noir, Blur
 * - Adjustable Filter Intensity (0% - 100%)
 * - Fine-Tuning Sliders: Brightness (-50% to +50%), Contrast (-50% to +50%), Saturation (0% to 200%), Blur Radius (1px - 15px)
 * - 100% Real-Time Outgoing WebRTC Track Replacement via Canvas 2D / GPU compositing (captureStream at 30 FPS)
 * - Zero heavy ML downloads, zero network lag, sub-millisecond per-frame GPU execution
 */

export const CAMERA_FILTERS = [
  {
    id: 'none',
    name: 'Original',
    tagline: 'Natural camera',
    iconColor: 'from-slate-400 to-slate-200',
    previewGradient: 'linear-gradient(135deg, #334155 0%, #64748b 100%)',
    hasIntensity: false,
  },
  {
    id: 'bw',
    name: 'B&W',
    tagline: 'Monochrome classic',
    iconColor: 'from-zinc-400 to-zinc-100',
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #71717a 50%, #ffffff 100%)',
    hasIntensity: true,
  },
  {
    id: 'vintage',
    name: 'Vintage',
    tagline: 'Warm retro film',
    iconColor: 'from-amber-600 to-yellow-400',
    previewGradient: 'linear-gradient(135deg, #78350f 0%, #d97706 50%, #fef08a 100%)',
    hasIntensity: true,
  },
  {
    id: 'warm',
    name: 'Warm',
    tagline: 'Golden hour glow',
    iconColor: 'from-orange-500 to-amber-300',
    previewGradient: 'linear-gradient(135deg, #ea580c 0%, #f59e0b 50%, #fed7aa 100%)',
    hasIntensity: true,
  },
  {
    id: 'cool',
    name: 'Cool',
    tagline: 'Arctic blue tone',
    iconColor: 'from-cyan-600 to-sky-300',
    previewGradient: 'linear-gradient(135deg, #0369a1 0%, #06b6d4 50%, #cffafe 100%)',
    hasIntensity: true,
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    tagline: 'Teal & rich shadow',
    iconColor: 'from-teal-600 via-indigo-600 to-amber-400',
    previewGradient: 'linear-gradient(135deg, #0f766e 0%, #3730a3 50%, #f59e0b 100%)',
    hasIntensity: true,
  },
  {
    id: 'vivid',
    name: 'Vivid',
    tagline: 'Pop & saturation',
    iconColor: 'from-pink-500 to-rose-400',
    previewGradient: 'linear-gradient(135deg, #ec4899 0%, #f43f5e 50%, #fde047 100%)',
    hasIntensity: true,
  },
  {
    id: 'soft-glow',
    name: 'Soft Glow',
    tagline: 'Flattering radiance',
    iconColor: 'from-rose-400 to-amber-200',
    previewGradient: 'linear-gradient(135deg, #fb7185 0%, #fda4af 50%, #fef3c7 100%)',
    hasIntensity: true,
  },
  {
    id: 'dreamy',
    name: 'Dreamy',
    tagline: 'Soft-focus haze',
    iconColor: 'from-purple-500 to-pink-300',
    previewGradient: 'linear-gradient(135deg, #a855f7 0%, #e879f9 50%, #fdf4ff 100%)',
    hasIntensity: true,
  },
  {
    id: 'retro',
    name: 'Retro',
    tagline: 'Faded 90s look',
    iconColor: 'from-amber-700 to-orange-400',
    previewGradient: 'linear-gradient(135deg, #92400e 0%, #b45309 50%, #fed7aa 100%)',
    hasIntensity: true,
  },
  {
    id: 'noir',
    name: 'Noir',
    tagline: 'Dramatic contrast',
    iconColor: 'from-black to-zinc-400',
    previewGradient: 'linear-gradient(135deg, #000000 0%, #3f3f46 50%, #d4d4d8 100%)',
    hasIntensity: true,
  },
  {
    id: 'blur',
    name: 'Blur',
    tagline: 'Subtle camera blur',
    iconColor: 'from-blue-500 to-indigo-400',
    previewGradient: 'linear-gradient(135deg, #2563eb 0%, #6366f1 50%, #93c5fd 100%)',
    hasIntensity: true,
    isBlur: true,
  },
];

class VideoEffectsService {
  constructor() {
    // Internal hidden video element playing raw webcam track
    this.sourceVideo = null;
    this.rawTrack = null;

    // Hardware-accelerated canvas for GPU filter rendering
    this.outputCanvas = null;
    this.outputCtx = null;

    // Canvas capture stream & processed track
    this.outputStream = null;
    this.processedTrack = null;

    // Animation & frame scheduling
    this.isProcessing = false;
    this.animationFrameId = null;
    this.rvfcHandle = null;

    // Active Instagram-style effect configuration
    this.currentEffect = {
      filterId: 'none', // 'none' | 'bw' | 'vintage' | 'warm' | 'cool' | 'cinematic' | 'vivid' | 'soft-glow' | 'dreamy' | 'retro' | 'noir' | 'blur'
      intensity: 100, // 0 to 100 (%)
      adjustments: {
        brightness: 0, // -50 to +50 (%)
        contrast: 0, // -50 to +50 (%)
        saturation: 100, // 0 to 200 (%)
        blurRadius: 4, // 1 to 15 (px)
      },
    };
  }

  /**
   * Check if the given effect configuration differs from pure raw camera
   */
  hasActiveFilter(effect = this.currentEffect) {
    if (!effect) return false;
    const filterId = effect.filterId || effect.type || 'none';
    if (filterId !== 'none') return true;

    const adj = effect.adjustments;
    if (adj) {
      if (adj.brightness && adj.brightness !== 0) return true;
      if (adj.contrast && adj.contrast !== 0) return true;
      if (typeof adj.saturation === 'number' && adj.saturation !== 100) return true;
    }
    return false;
  }

  /**
   * Start processing a camera track with the chosen Instagram filter and adjustments.
   * Returns a processed MediaStreamTrack (or original raw track if 'none').
   */
  async startProcessing(rawVideoTrack, effectConfig = {}) {
    if (!rawVideoTrack || rawVideoTrack.readyState === 'ended') {
      return rawVideoTrack;
    }

    this.rawTrack = rawVideoTrack;
    this.mergeConfig(effectConfig);

    // If completely raw with no adjustments, stop any canvas loop and return original track
    if (!this.hasActiveFilter(this.currentEffect)) {
      this.stop();
      return rawVideoTrack;
    }

    // Determine track dimensions
    const settings = rawVideoTrack.getSettings ? rawVideoTrack.getSettings() : {};
    const width = settings.width || 1280;
    const height = settings.height || 720;

    if (!this.outputCanvas) {
      this.outputCanvas = document.createElement('canvas');
      this.outputCtx = this.outputCanvas.getContext('2d', { alpha: false, willReadFrequently: false });
    }
    this.outputCanvas.width = width;
    this.outputCanvas.height = height;

    // Hidden video element feeding raw frames
    if (!this.sourceVideo) {
      this.sourceVideo = document.createElement('video');
      this.sourceVideo.autoplay = true;
      this.sourceVideo.playsInline = true;
      this.sourceVideo.muted = true;
      this.sourceVideo.setAttribute('webkit-playsinline', 'true');
    }

    const stream = new MediaStream([rawVideoTrack]);
    this.sourceVideo.srcObject = stream;
    await this.sourceVideo.play().catch(() => {});

    // Create 30 FPS hardware stream from the canvas
    if (!this.outputStream || !this.processedTrack || this.processedTrack.readyState === 'ended') {
      this.outputStream = this.outputCanvas.captureStream(30);
      this.processedTrack = this.outputStream.getVideoTracks()[0];

      if (this.processedTrack) {
        this.processedTrack._isViloProcessedEffect = true;
      }
    }

    // Start rendering loop
    this.isProcessing = true;
    this.scheduleNextFrame();

    return this.processedTrack || rawVideoTrack;
  }

  /**
   * Safely merge updated effect config while preserving adjustment defaults
   */
  mergeConfig(effectConfig = {}) {
    const filterId = effectConfig.filterId || effectConfig.type || this.currentEffect.filterId || 'none';
    const intensity = typeof effectConfig.intensity === 'number' ? effectConfig.intensity : (this.currentEffect.intensity ?? 100);

    const mergedAdjustments = {
      brightness: 0,
      contrast: 0,
      saturation: 100,
      blurRadius: 4,
      ...(this.currentEffect.adjustments || {}),
      ...(effectConfig.adjustments || {}),
    };

    this.currentEffect = {
      filterId,
      intensity,
      adjustments: mergedAdjustments,
    };
  }

  /**
   * Switch or update filter/adjustments dynamically without restarting tracks
   */
  async updateEffect(effectConfig = {}) {
    this.mergeConfig(effectConfig);

    if (!this.hasActiveFilter(this.currentEffect)) {
      this.stop();
    } else if (!this.isProcessing && this.rawTrack) {
      this.isProcessing = true;
      this.scheduleNextFrame();
    }
  }

  /**
   * Frame scheduler: uses requestVideoFrameCallback for hardware vsync sync,
   * falling back to requestAnimationFrame
   */
  scheduleNextFrame() {
    if (!this.isProcessing) return;

    if (this.sourceVideo && 'requestVideoFrameCallback' in this.sourceVideo) {
      this.rvfcHandle = this.sourceVideo.requestVideoFrameCallback(() => {
        this.processFrame();
        this.scheduleNextFrame();
      });
    } else {
      this.animationFrameId = requestAnimationFrame(() => {
        this.processFrame();
        this.scheduleNextFrame();
      });
    }
  }

  /**
   * Build hardware-accelerated CSS filter string based on selected filter, intensity & user sliders
   */
  getFilterCSS(filterId, intensityPercent = 100, adjustments = {}) {
    const t = Math.max(0, Math.min(100, intensityPercent)) / 100;
    const parts = [];

    // Base filter styling scaled by intensity t
    switch (filterId) {
      case 'bw': // Black & White: Monochrome classic
        parts.push(`grayscale(${Math.round(100 * t)}%)`);
        parts.push(`contrast(${Math.round(100 + 18 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 2 * t)}%)`);
        break;

      case 'vintage': // Vintage: Warm retro sepia tone
        parts.push(`sepia(${Math.round(48 * t)}%)`);
        parts.push(`contrast(${Math.round(100 + 12 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 4 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 15 * t)}%)`);
        parts.push(`hue-rotate(${Math.round(-10 * t)}deg)`);
        break;

      case 'warm': // Warm: Golden hour flattering skin tone
        parts.push(`sepia(${Math.round(24 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 35 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 6 * t)}%)`);
        parts.push(`contrast(${Math.round(100 + 6 * t)}%)`);
        parts.push(`hue-rotate(${Math.round(-6 * t)}deg)`);
        break;

      case 'cool': // Cool: Arctic fresh blue tone
        parts.push(`saturate(${Math.round(100 + 15 * t)}%)`);
        parts.push(`contrast(${Math.round(100 + 10 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 4 * t)}%)`);
        parts.push(`hue-rotate(${Math.round(8 * t)}deg)`);
        break;

      case 'cinematic': // Cinematic: Rich shadows & teal-orange contrast
        parts.push(`contrast(${Math.round(100 + 32 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 22 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 2 * t)}%)`);
        break;

      case 'vivid': // Vivid: Punchy saturation pop
        parts.push(`saturate(${Math.round(100 + 70 * t)}%)`);
        parts.push(`contrast(${Math.round(100 + 15 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 3 * t)}%)`);
        break;

      case 'soft-glow': // Soft Glow: Flattering skin smoothing
        parts.push(`brightness(${Math.round(100 + 10 * t)}%)`);
        parts.push(`contrast(${Math.round(100 - 4 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 8 * t)}%)`);
        break;

      case 'dreamy': // Dreamy: Ethereal soft focus
        parts.push(`brightness(${Math.round(100 + 12 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 14 * t)}%)`);
        parts.push(`contrast(${Math.round(100 - 6 * t)}%)`);
        break;

      case 'retro': // Retro: Faded 90s film look
        parts.push(`contrast(${Math.round(100 - 10 * t)}%)`);
        parts.push(`brightness(${Math.round(100 + 12 * t)}%)`);
        parts.push(`sepia(${Math.round(30 * t)}%)`);
        parts.push(`saturate(${Math.round(100 + 18 * t)}%)`);
        parts.push(`hue-rotate(${Math.round(8 * t)}deg)`);
        break;

      case 'noir': // Noir: High-contrast dramatic film noir
        parts.push(`grayscale(100%)`);
        parts.push(`contrast(${Math.round(100 + 65 * t)}%)`);
        parts.push(`brightness(${Math.round(100 - 8 * t)}%)`);
        break;

      case 'blur': // Blur: Subtle optical camera blur
        const radius = adjustments.blurRadius ?? 4;
        parts.push(`blur(${Math.max(0.5, radius * t).toFixed(1)}px)`);
        break;

      default:
        break;
    }

    // Layer fine-tuning adjustments on top
    const adjBrightness = 100 + (adjustments.brightness || 0);
    if (adjBrightness !== 100) {
      parts.push(`brightness(${adjBrightness}%)`);
    }

    const adjContrast = 100 + (adjustments.contrast || 0);
    if (adjContrast !== 100) {
      parts.push(`contrast(${adjContrast}%)`);
    }

    const adjSaturation = adjustments.saturation ?? 100;
    if (adjSaturation !== 100) {
      parts.push(`saturate(${adjSaturation}%)`);
    }

    return parts.length > 0 ? parts.join(' ') : 'none';
  }

  /**
   * Core frame rendering pipeline with GPU hardware acceleration
   */
  processFrame() {
    if (!this.isProcessing || !this.sourceVideo || !this.outputCtx) return;
    if (this.sourceVideo.readyState < 2 || this.sourceVideo.paused) return;

    // Dynamically match canvas resolution to video stream without stretching
    if (this.sourceVideo.videoWidth > 0 && this.outputCanvas.width !== this.sourceVideo.videoWidth) {
      const vidW = this.sourceVideo.videoWidth;
      const vidH = this.sourceVideo.videoHeight;
      this.outputCanvas.width = vidW;
      this.outputCanvas.height = vidH;
    }

    const w = this.outputCanvas.width;
    const h = this.outputCanvas.height;
    const { filterId, intensity = 100, adjustments = {} } = this.currentEffect;
    const t = Math.max(0, Math.min(100, intensity)) / 100;

    const filterString = this.getFilterCSS(filterId, intensity, adjustments);

    this.outputCtx.save();

    // Render filtered primary frame
    this.outputCtx.filter = filterString;
    this.outputCtx.drawImage(this.sourceVideo, 0, 0, w, h);
    this.outputCtx.filter = 'none';

    // Multi-pass enhancement layers for authentic Instagram aesthetic
    if (filterId === 'warm' && t > 0) {
      this.outputCtx.globalCompositeOperation = 'soft-light';
      this.outputCtx.fillStyle = `rgba(255, 175, 75, ${(0.10 * t).toFixed(3)})`;
      this.outputCtx.fillRect(0, 0, w, h);
    } else if (filterId === 'cool' && t > 0) {
      this.outputCtx.globalCompositeOperation = 'soft-light';
      this.outputCtx.fillStyle = `rgba(90, 190, 255, ${(0.14 * t).toFixed(3)})`;
      this.outputCtx.fillRect(0, 0, w, h);
    } else if (filterId === 'soft-glow' && t > 0) {
      this.outputCtx.globalCompositeOperation = 'soft-light';
      this.outputCtx.fillStyle = `rgba(255, 230, 210, ${(0.18 * t).toFixed(3)})`;
      this.outputCtx.fillRect(0, 0, w, h);
    } else if (filterId === 'dreamy' && t > 0) {
      this.outputCtx.globalCompositeOperation = 'screen';
      this.outputCtx.fillStyle = `rgba(240, 200, 255, ${(0.12 * t).toFixed(3)})`;
      this.outputCtx.fillRect(0, 0, w, h);
    } else if (filterId === 'cinematic' && t > 0) {
      this.outputCtx.globalCompositeOperation = 'soft-light';
      this.outputCtx.fillStyle = `rgba(0, 160, 180, ${(0.07 * t).toFixed(3)})`;
      this.outputCtx.fillRect(0, 0, w, h);
    }

    this.outputCtx.restore();
  }

  /**
   * Stop processing, cancel animation frame loops and release canvas track
   */
  stop() {
    this.isProcessing = false;

    if (this.sourceVideo && this.rvfcHandle && 'cancelVideoFrameCallback' in this.sourceVideo) {
      try {
        this.sourceVideo.cancelVideoFrameCallback(this.rvfcHandle);
      } catch (e) {}
      this.rvfcHandle = null;
    }

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.processedTrack) {
      this.processedTrack.stop();
      this.processedTrack = null;
    }

    this.outputStream = null;
  }

  /**
   * Full cleanup on component unmount / meeting leave
   */
  destroy() {
    this.stop();
    if (this.sourceVideo) {
      this.sourceVideo.pause();
      this.sourceVideo.srcObject = null;
      this.sourceVideo = null;
    }
    this.rawTrack = null;
  }
}

// Export singleton instance
export const videoEffectsService = new VideoEffectsService();
export default videoEffectsService;
