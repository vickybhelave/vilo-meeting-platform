import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Check,
  X,
  Move,
  Crop,
  Image as ImageIcon,
} from 'lucide-react';

const CROP_VIEWPORT_SIZE = 280; // Size of circular crop window in CSS pixels
const OUTPUT_SIZE = 512;        // Clean high-resolution output size

export const ImageCropModal = ({
  isOpen,
  imageSrc,
  onClose,
  onCropComplete,
  userName = '',
}) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [naturalDimensions, setNaturalDimensions] = useState({ width: 0, height: 0 });

  const imageRef = useRef(null);
  const containerRef = useRef(null);

  // Reset state whenever new image is loaded
  useEffect(() => {
    if (isOpen && imageSrc) {
      setZoom(1);
      setRotation(0);
      setPan({ x: 0, y: 0 });
      setImageLoaded(false);
    }
  }, [isOpen, imageSrc]);

  // Handle image load to calculate natural dimensions
  const handleImageLoad = (e) => {
    const img = e.currentTarget;
    setNaturalDimensions({
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    });
    setImageLoaded(true);
  };

  // Base scale calculation to cover crop circle
  const baseScale = useCallback(() => {
    if (!naturalDimensions.width || !naturalDimensions.height) return 1;

    // Account for 90 or 270 deg rotation swapping width and height
    const isSideways = rotation === 90 || rotation === 270;
    const w = isSideways ? naturalDimensions.height : naturalDimensions.width;
    const h = isSideways ? naturalDimensions.width : naturalDimensions.height;

    return Math.max(CROP_VIEWPORT_SIZE / w, CROP_VIEWPORT_SIZE / h);
  }, [naturalDimensions, rotation]);

  const currentScale = baseScale() * zoom;

  // Pointer dragging handlers (Mouse & Mobile Touch)
  const handlePointerDown = (e) => {
    setIsDragging(true);
    setDragStart({
      x: e.clientX - pan.x,
      y: e.clientY - pan.y,
    });
    if (e.currentTarget.setPointerCapture) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;

    // Calculate maximum pan bounds to prevent image from leaving crop circle
    const isSideways = rotation === 90 || rotation === 270;
    const w = isSideways ? naturalDimensions.height : naturalDimensions.width;
    const h = isSideways ? naturalDimensions.width : naturalDimensions.height;

    const renderedWidth = w * currentScale;
    const renderedHeight = h * currentScale;

    const maxPanX = Math.max(0, (renderedWidth - CROP_VIEWPORT_SIZE) / 2 + 60);
    const maxPanY = Math.max(0, (renderedHeight - CROP_VIEWPORT_SIZE) / 2 + 60);

    const newX = e.clientX - dragStart.x;
    const newY = e.clientY - dragStart.y;

    setPan({
      x: Math.min(maxPanX, Math.max(-maxPanX, newX)),
      y: Math.min(maxPanY, Math.max(-maxPanY, newY)),
    });
  };

  const handlePointerUp = (e) => {
    setIsDragging(false);
    if (e?.currentTarget?.releasePointerCapture) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Safe ignore
      }
    }
  };

  // Mouse wheel zoom inside preview area
  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((prev) => Math.min(3, Math.max(1, +(prev + delta).toFixed(2))));
  };

  // Rotate 90 degrees clockwise
  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  // Reset to initial centered framing
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  };

  // Generate cropped output canvas
  const handleApplyCrop = () => {
    if (!imageRef.current) return;
    const img = imageRef.current;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');

    const scaleMultiplier = OUTPUT_SIZE / CROP_VIEWPORT_SIZE;

    // Clear canvas
    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    // High quality interpolation
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Move origin to center of destination canvas
    ctx.translate(OUTPUT_SIZE / 2, OUTPUT_SIZE / 2);

    // 2. Apply user pan in canvas coordinates
    ctx.translate(pan.x * scaleMultiplier, pan.y * scaleMultiplier);

    // 3. Apply rotation around center
    ctx.rotate((rotation * Math.PI) / 180);

    // 4. Apply scale
    const finalScale = currentScale * scaleMultiplier;
    ctx.scale(finalScale, finalScale);

    // 5. Draw image centered at origin
    ctx.drawImage(
      img,
      -img.naturalWidth / 2,
      -img.naturalHeight / 2,
      img.naturalWidth,
      img.naturalHeight
    );

    // Export as high quality JPEG
    const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    onCropComplete(croppedDataUrl);
    onClose();
  };

  if (!isOpen || !imageSrc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn select-none"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm sm:max-w-md w-full p-4 sm:p-6 shadow-2xl relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Adjust & Crop Photo
              </h3>
              <p className="text-[11px] text-slate-400">
                Drag to reposition • Zoom to frame
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Crop Viewport Area */}
        <div className="my-4 flex flex-col items-center justify-center">
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className={`relative rounded-full overflow-hidden border-2 border-indigo-500 shadow-2xl touch-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              width: `${CROP_VIEWPORT_SIZE}px`,
              height: `${CROP_VIEWPORT_SIZE}px`,
              backgroundColor: '#090d16',
            }}
          >
            {/* The Image being transformed */}
            <img
              ref={imageRef}
              src={imageSrc}
              alt="Crop target"
              onLoad={handleImageLoad}
              draggable={false}
              className="absolute select-none pointer-events-none origin-center"
              style={{
                top: '50%',
                left: '50%',
                transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${currentScale})`,
                transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                willChange: 'transform',
                maxWidth: 'none',
                maxHeight: 'none',
              }}
            />

            {/* Circular Viewfinder Overlay Guidelines (Rule of thirds grid) */}
            <div
              className={`absolute inset-0 pointer-events-none transition-opacity duration-150 ${
                isDragging ? 'opacity-40' : 'opacity-20'
              }`}
            >
              <div className="w-full h-full border border-white/50 rounded-full" />
              <div className="absolute inset-x-0 top-1/3 border-b border-white/40" />
              <div className="absolute inset-x-0 top-2/3 border-b border-white/40" />
              <div className="absolute inset-y-0 left-1/3 border-r border-white/40" />
              <div className="absolute inset-y-0 left-2/3 border-r border-white/40" />
            </div>

            {/* Move hint badge */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white/90 text-[10px] font-semibold flex items-center gap-1 pointer-events-none">
              <Move className="w-3 h-3" />
              <span>Drag to move</span>
            </div>
          </div>
        </div>

        {/* Zoom Slider & Adjustment Tools */}
        <div className="space-y-3 bg-slate-50 dark:bg-slate-800/60 p-3 sm:p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 mb-4">
          {/* Zoom Slider */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.15).toFixed(2)))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
            />

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 w-11 text-right">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Secondary Controls: Rotate & Reset */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-xs">
            <button
              type="button"
              onClick={handleRotate}
              className="flex items-center gap-1.5 py-1 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-indigo-500" />
              <span>Rotate 90°</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 py-1 px-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition cursor-pointer text-[11px]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer text-center"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApplyCrop}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shadow-md shadow-indigo-600/25 active:scale-[0.98]"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Apply Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageCropModal;
