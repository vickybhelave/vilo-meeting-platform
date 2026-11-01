import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * usePictureInPicture
 * Seamless automatic Google Meet-style Document Picture-in-Picture.
 * Features:
 * - Feature-detects Document Picture-in-Picture API (`window.documentPictureInPicture`).
 * - Automatically opens floating meeting window immediately when user switches tabs (document hidden).
 * - Restores main meeting interface cleanly and closes PiP when user returns to main tab.
 * - Integrates with Chrome MediaSession enterpictureinpicture action for native browser tab-switch support.
 * - Cleans up resources when meeting ends or unmounts.
 */
export const usePictureInPicture = ({
  inCall = false,
  autoPipEnabled = true,
} = {}) => {
  const isDocPipSupported = typeof window !== 'undefined' && 'documentPictureInPicture' in window;
  const isVideoPipSupported = typeof document !== 'undefined' && 'pictureInPictureEnabled' in document;
  const isPipSupported = isDocPipSupported || isVideoPipSupported;

  const [isPipActive, setIsPipActive] = useState(false);
  const [pipType, setPipType] = useState(null); // 'document' | 'video' | null
  const [pipWindow, setPipWindow] = useState(null);
  const [keepPipOnReturn, setKeepPipOnReturn] = useState(false);

  const pipWindowRef = useRef(null);
  const inCallRef = useRef(inCall);

  useEffect(() => {
    inCallRef.current = inCall;
    if (!inCall && pipWindowRef.current) {
      try {
        pipWindowRef.current.close();
      } catch (e) {}
      pipWindowRef.current = null;
      setPipWindow(null);
      setIsPipActive(false);
      setPipType(null);
    }
  }, [inCall]);

  /**
   * Close floating Picture-in-Picture window
   */
  const closePip = useCallback(() => {
    if (pipWindowRef.current) {
      try {
        pipWindowRef.current.close();
      } catch (e) {}
      pipWindowRef.current = null;
      setPipWindow(null);
    }

    if (typeof document !== 'undefined' && document.pictureInPictureElement) {
      try {
        document.exitPictureInPicture().catch(() => {});
      } catch (e) {}
    }

    setIsPipActive(false);
    setPipType(null);
  }, []);

  /**
   * Open floating Picture-in-Picture meeting window
   */
  const openPip = useCallback(
    async (fallbackVideoEl = null) => {
      if (!inCallRef.current) return null;

      // 1. Document Picture-in-Picture API (Preferred: Full custom meeting UI with controls)
      if (isDocPipSupported) {
        if (pipWindowRef.current && !pipWindowRef.current.closed) {
          try {
            pipWindowRef.current.focus();
            return pipWindowRef.current;
          } catch (e) {}
        }

        try {
          const win = await window.documentPictureInPicture.requestWindow({
            width: 380,
            height: 250,
            disallowReturnToOpener: false,
          });

          pipWindowRef.current = win;
          setPipWindow(win);
          setIsPipActive(true);
          setPipType('document');

          win.addEventListener('pagehide', () => {
            pipWindowRef.current = null;
            setPipWindow(null);
            setIsPipActive(false);
            setPipType(null);
          });

          return win;
        } catch (err) {
          console.warn('[PiP] Document PiP auto-open request:', err?.message || err);
        }
      }

      // 2. Fallback: Standard Video Picture-in-Picture API
      if (isVideoPipSupported && fallbackVideoEl && typeof fallbackVideoEl.requestPictureInPicture === 'function') {
        try {
          await fallbackVideoEl.requestPictureInPicture();
          setIsPipActive(true);
          setPipType('video');

          const handleLeave = () => {
            setIsPipActive(false);
            setPipType(null);
            fallbackVideoEl.removeEventListener('leavepictureinpicture', handleLeave);
          };
          fallbackVideoEl.addEventListener('leavepictureinpicture', handleLeave);
          return fallbackVideoEl;
        } catch (videoErr) {
          console.warn('[PiP] Video PiP request:', videoErr?.message || videoErr);
        }
      }

      return null;
    },
    [isDocPipSupported, isVideoPipSupported]
  );

  /**
   * Bring main browser tab to focus
   */
  const focusMainTab = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.focus();
      } catch (e) {}
    }
  }, []);

  /**
   * Listen for document visibilitychange and Chrome MediaSession auto-PiP:
   * When user switches tabs (document hidden) -> immediately opens PiP window automatically.
   * When user returns to main tab (document visible) -> cleanly closes PiP window.
   */
  useEffect(() => {
    if (!inCall || !autoPipEnabled || !isPipSupported) return;

    // Chrome Native Automatic PiP Handler
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', async () => {
          if (!pipWindowRef.current) {
            await openPip();
          }
        });
      } catch (e) {}
    }

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'hidden') {
        // Tab was switched away -> automatically open floating PiP window immediately
        if (!pipWindowRef.current) {
          try {
            await openPip();
          } catch (e) {}
        }
      } else if (document.visibilityState === 'visible') {
        // Returned to main Vilo meeting tab -> cleanly close floating PiP window
        if (pipWindowRef.current && !keepPipOnReturn) {
          closePip();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('enterpictureinpicture', null);
        } catch (e) {}
      }
    };
  }, [inCall, autoPipEnabled, isPipSupported, keepPipOnReturn, openPip, closePip]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (pipWindowRef.current) {
        try {
          pipWindowRef.current.close();
        } catch (e) {}
      }
    };
  }, []);

  return {
    isPipSupported,
    isDocPipSupported,
    isVideoPipSupported,
    isPipActive,
    pipType,
    pipWindow,
    keepPipOnReturn,
    setKeepPipOnReturn,
    openPip,
    closePip,
    focusMainTab,
  };
};

export default usePictureInPicture;
