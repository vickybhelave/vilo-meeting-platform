/**
 * Validates and sanitizes internal redirect URLs to prevent Open Redirect attacks.
 * Only allows relative paths matching recognized internal Vilo application routes.
 *
 * @param {string} url - The untrusted target redirect URL
 * @returns {string|null} - The validated safe internal path, or null if invalid
 */
export const getValidatedRedirectUrl = (url) => {
  if (!url || typeof url !== 'string') return null;

  const trimmed = url.trim();

  // Reject URLs starting with protocols (http:, https:, javascript:, data:)
  // or protocol-relative slashes (//) or backslashes (\)
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return null;
  }

  // Allow meeting URLs: /meet/:id or /meeting/:id with optional query params
  const isMeetPath = /^\/meet\/[a-zA-Z0-9_.-]+(\?.*)?$/i.test(trimmed);
  const isMeetingPath = /^\/meeting\/[a-zA-Z0-9_.-]+(\?.*)?$/i.test(trimmed);

  // Allow recognized dashboard & feature paths
  const isDashboardPath = /^\/(dashboard|invitations|calendar|settings|history|meetings\/[a-zA-Z0-9_.-]+)(\?.*)?$/i.test(
    trimmed
  );

  if (isMeetPath || isMeetingPath || isDashboardPath) {
    // Standardize /meeting/:id to canonical /meet/:id
    if (trimmed.toLowerCase().startsWith('/meeting/')) {
      return trimmed.replace(/^\/meeting\//i, '/meet/');
    }
    return trimmed;
  }

  return null;
};

export default getValidatedRedirectUrl;
