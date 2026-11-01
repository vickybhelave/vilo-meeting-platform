import React, { useState, useEffect, useRef } from 'react';

/**
 * FloatingReactionsOverlay
 * Real-time video meeting emoji reactions.
 * - Travels 100% straight upward from its starting position.
 * - Horizontal X position remains completely fixed throughout the animation.
 * - Strictly animates vertical Y translation and smooth fade opacity.
 * - Zero wobbling, shaking, random drifting, rotation, bouncing, or zigzag motion.
 * - Preserves native emoji appearance, shapes, and proportions.
 * - Supports concurrent reactions smoothly along clean parallel vertical tracks.
 * - Full reduced-motion accessibility support.
 */
export const FloatingReactionsOverlay = ({ reactions = [] }) => {
  const [particles, setParticles] = useState([]);
  const processedEventIdsRef = useRef(new Set());
  const timersRef = useRef(new Set());
  const laneIndexRef = useRef(0);


  // Listen for incoming reactions and spawn strictly vertical particles
  useEffect(() => {
    if (!reactions || reactions.length === 0) return;

    const newParticles = [];
    const now = Date.now();

    for (const r of reactions) {
      const eventKey = r.eventId || r.id;
      if (!eventKey || processedEventIdsRef.current.has(eventKey)) {
        continue;1
      }
      processedEventIdsRef.current.add(eventKey);

      
      // Clean old processed event IDs periodically
      if (processedEventIdsRef.current.size > 200) {
        const arr = Array.from(processedEventIdsRef.current);
        processedEventIdsRef.current = new Set(arr.slice(-100));
      }

      const emoji = r.emoji || r.reaction || '❤️';
      const userName = r.userName || 'Participant';

      // Distribute concurrent reactions across 4 fixed parallel vertical lanes
      // Each lane has a fixed horizontal position from the left edge:
      // Lane 0: 24px, Lane 1: 64px, Lane 2: 104px, Lane 3: 144px
      const lane = laneIndexRef.current % 4;
      laneIndexRef.current = (laneIndexRef.current + 1) % 4;
      const leftOffset = `calc(1.5rem + ${lane * 40}px)`;

      const durationSec = 3.2;
      const particleId = `p_${eventKey}_${now}`;

      newParticles.push({
        id: particleId,
        emoji,
        userName,
        showName: Boolean(userName),
        left: leftOffset,
        duration: `${durationSec}s`,
        createdAt: now,
      });

      // Cleanup safety timeout
      const timeoutMs = Math.round(durationSec * 1000 + 300);
      const t = setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.id !== particleId));
        timersRef.current.delete(t);
      }, timeoutMs);
      timersRef.current.add(t);
    }

    if (newParticles.length > 0) {
      setParticles((prev) => {
        const combined = [...prev, ...newParticles];
        // Enforce maximum concurrent active particles
        return combined.slice(-40);
      });
    }
  }, [reactions]);

  // Clean up all active timers on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current.clear();
    };
  }, []);

  const handleParticleAnimationEnd = (e, particleId) => {
    // Only handle animationend bubbling from the particle container itself
    if (e.target !== e.currentTarget) return;
    setParticles((prev) => prev.filter((p) => p.id !== particleId));
  };
  
  return (
    <div
      className="fixed inset-0 pointer-events-none z-50 overflow-hidden select-none"
      aria-hidden="true"
    >
      {particles.map((p) => (
        <div
          key={p.id}
          onAnimationEnd={(e) => handleParticleAnimationEnd(e, p.id)}
          className="absolute bottom-24 pointer-events-none flex items-center gap-2 emoji-float-particle will-change-transform"
          style={{
            left: p.left,
            animationName: 'emojiStraightUp',
            animationDuration: p.duration,
            animationTimingFunction: 'cubic-bezier(0.2, 0.6, 0.35, 1)',
            animationFillMode: 'forwards',
          }}
        >
          {/* Native Emoji Glyph - Fixed proportions, zero distortion */}
          <span
            className="inline-block drop-shadow-md select-none shrink-0 text-3xl sm:text-4xl"
            style={{ lineHeight: 1 }}
          >
            {p.emoji}
          </span>

          {/* Clean Sender Name Badge */}
          {p.showName && p.userName && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-950/85 backdrop-blur-md text-slate-200 border border-white/10 shadow-lg truncate max-w-[130px] pointer-events-none">
              {p.userName}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

export default FloatingReactionsOverlay;
