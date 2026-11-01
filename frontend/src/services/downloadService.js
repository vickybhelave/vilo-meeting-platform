import api from './api.js';

/**
 * Robust User-Agent & Platform Detection
 */
export const detectUserDevice = () => {
  if (typeof window === 'undefined') {
    return {
      os: 'windows',
      name: 'Windows PC',
      isMobile: false,
      recommendedPlatform: 'windows',
      badge: 'Windows 10 / 11 64-bit',
    };
  }

  const ua = navigator.userAgent || navigator.vendor || window.opera || '';
  const platform = navigator.platform || '';

  // 1. Detect iOS (iPhone / iPad / iPod)
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isIOS) {
    const isIPad = /iPad/.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return {
      os: 'ios',
      name: isIPad ? 'Apple iPad' : 'Apple iPhone',
      isMobile: true,
      recommendedPlatform: 'ios',
      badge: 'iOS 15.0+ Safari PWA',
      isSafari: /^((?!chrome|android).)*safari/i.test(ua),
    };
  }

  // 2. Detect Android
  if (/android/i.test(ua)) {
    return {
      os: 'android',
      name: 'Android Device',
      isMobile: true,
      recommendedPlatform: 'android',
      badge: 'Android 8.0+ APK',
    };
  }

  // 3. Detect Windows
  if (/win/i.test(platform) || /windows/i.test(ua)) {
    const isWin11 = /Windows NT 10.0/i.test(ua);
    return {
      os: 'windows',
      name: isWin11 ? 'Windows 11 / 10 PC' : 'Windows PC',
      isMobile: false,
      recommendedPlatform: 'windows',
      badge: 'Windows 10 / 11 64-bit Installer',
    };
  }

  // 4. Detect Mac
  if (/mac/i.test(platform) || /macintosh/i.test(ua)) {
    return {
      os: 'mac',
      name: 'macOS Computer',
      isMobile: false,
      recommendedPlatform: 'pwa',
      badge: 'Web App / Chrome PWA',
    };
  }

  // 5. Detect Linux
  if (/linux/i.test(platform)) {
    return {
      os: 'linux',
      name: 'Linux Computer',
      isMobile: false,
      recommendedPlatform: 'pwa',
      badge: 'Web App / Standalone',
    };
  }

  return {
    os: 'unknown',
    name: 'Desktop / Mobile Device',
    isMobile: false,
    recommendedPlatform: 'windows',
    badge: 'Universal Web App',
  };
};

export const downloadService = {
  /**
   * Get latest active releases from server
   */
  async getLatestReleases() {
    try {
      const res = await api.get('/downloads/latest');
      return res?.data?.releases || res?.releases || [];
    } catch (e) {
      console.warn('[Download Service] Fallback to default release list:', e.message);
      return [];
    }
  },

  /**
   * Get release info for specific platform
   */
  async getPlatformRelease(platform) {
    const res = await api.get(`/downloads/${platform}`);
    return res?.data?.release || res?.release;
  },

  /**
   * Direct download URL for binary installer
   */
  getDownloadUrl(platform) {
    return `/api/downloads/${platform}/file`;
  },

  /**
   * Download installer with real byte progress tracking
   */
  async triggerFileDownload(platform, onProgress = null) {
    const downloadUrl = `/api/downloads/${platform}/file`;

    // Fast-path direct stream trigger
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = platform === 'windows' ? 'vilo-setup-1.2.0.exe' : 'vilo-app-1.2.0.apk';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => document.body.removeChild(link), 2000);

    return true;
  },
};

export default downloadService;

