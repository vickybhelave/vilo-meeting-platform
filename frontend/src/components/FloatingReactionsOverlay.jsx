import React, { useState, useEffect, useRef } from 'react';

/**
 * Premium Left-Side Vertical Emoji Stream
 * - Emojis stream smoothly straight up along the LEFT side of the meeting viewport ("left baaju se")
 * - Zero horizontal swaying or shaking ("hilte hue nahi, side me jaana chahiye")
 * - Sleek sender name pill beside the emoji
 * - Dedicated pointer-events-none overlay
 */
export const FloatingReactionsOverlay = ({ reactions = [] }) => {
  const [particles, setParticles] = useState([]);
  const processedEventIdsRef = useRef(new Set());
  const timersRef = useRef(new Set());

  // Listen for incoming reactions and spawn left-side particles
  useEffect(() => {
    if (!reactions || reactions.length === 0) return;

    const newParticles = [];
    const now = Date.now();

    for (const r of reactions) {
      const eventKey = r.eventId || r.id;
      if (!eventKey || processedEventIdsRef.current.has(eventKey)) {
        continue;
      }
      processedEventIdsRef.current.add(eventKey);

      // Clean old processed event IDs periodically
      if (processedEventIdsRef.current.size > 200) {
        const arr = Array.from(processedEventIdsRef.current);
        processedEventIdsRef.current = new Set(arr.slice(-100));
      }

      const emoji = r.emoji || r.reaction || '❤️';
      const userName = r.userName || 'Participant';
      const isBurst = Boolean(r.isBurst);
      const burstCount = isBurst ? Math.min(15, Math.max(8, Number(r.burstCount) || 12)) : 1;

      // 1. Single Reaction Particle (Left Side, Straight Up, No Shaking)
      if (!isBurst) {
        const duration = 3.8; // smooth, steady rise from bottom to top
        const particleId = `p_${eventKey}_0`;

        newParticles.push({
          id: particleId,
          emoji,
          userName,
          showName: true,
          isBurst: false,
          laneX: '0px',
          duration: `${duration}s`,
          delay: '0s',
          fontSize: '36px',
          createdAt: now,
        });

        const timeoutMs = Math.round(duration * 1000 + 400);
        const t = setTimeout(() => {
          setParticles((prev) => prev.filter((p) => p.id !== particleId));
          timersRef.current.delete(t);
        }, timeoutMs);
        timersRef.current.add(t);
      } else {
        // 2. Celebratory Burst Stream (Rising along the left side column)
        const totalInBurst = burstCount;
        // Sub-lanes within the left column so burst emojis don't directly overlap
        const laneOffsets = [0, 18, 36, 10, 26, 42, 6, 20, 32, 14, 28, 40];

        for (let i = 0; i < totalInBurst; i++) {
          const particleId = `p_${eventKey}_${i}`;
          const laneX = `${laneOffsets[i % laneOffsets.length]}px`;
          const duration = 3.2 + (i % 3) * 0.25; // 3.2s - 3.7s
          const delayMs = i * 70; // Staggered upward flow

          newParticles.push({
            id: particleId,
            emoji,
            userName,
            showName: i === 0, // Only show name badge on the primary emoji in the burst
            isBurst: true,
            laneX,
            duration: `${duration}s`,
            delay: `${delayMs}ms`,
            fontSize: `${32 + (i % 3) * 4}px`,
            createdAt: now,
          });

          const timeoutMs = Math.round(delayMs + duration * 1000 + 400);
          const t = setTimeout(() => {
            setParticles((prev) => prev.filter((p) => p.id !== particleId));
            timersRef.current.delete(t);
          }, timeoutMs);
          timersRef.current.add(t);
        }
      }
    }

    if (newParticles.length > 0) {
      setParticles((prev) => {
        // Enforce maximum concurrent active particles
        const combined = [...prev, ...newParticles];
        if (combined.length > 45) {
          return combined.slice(-45);
        }
        return combined;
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
    // CRITICAL: Stop bubbling from any inner elements (e.g. badges or spans)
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
          className="absolute bottom-20 left-4 sm:left-6 md:left-8 pointer-events-none flex items-center gap-2 emoji-float-particle will-change-transform"
          style={{
            animationName: p.isBurst ? 'emojiBurstUp' : 'emojiFloatUp',
            animationDuration: p.duration,
            animationDelay: p.delay,
            animationTimingFunction: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
            animationFillMode: 'forwards',
            '--lane-x': p.laneX,
          }}
        >
          {/* Animated Emoji Glyph - Left Side, Steady & Smooth */}
          <span
            className="inline-block drop-shadow-lg select-none shrink-0"
            style={{
              fontSize: p.fontSize,
              lineHeight: 1,
            }}
          >
            {p.emoji}
          </span>

          {/* Clean Sender Name Badge - beside the emoji, without inner keyframe animation */}
          {p.showName && p.userName && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-950/85 backdrop-blur-md text-white border border-white/10 shadow-xl truncate max-w-[150px] pointer-events-none transition-opacity duration-200">
              {p.userName}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

export default FloatingReactionsOverlay;
