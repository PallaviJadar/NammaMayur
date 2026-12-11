let Platform = { OS: 'web' };
try {
  const RN = require('react-native');
  if (RN && RN.Platform) Platform = RN.Platform;
} catch (e) {}

// Navigation debouncing state to prevent double-taps and concurrent transitions
let lastNavigationTimestamp = 0;
const NAVIGATION_DEBOUNCE_MS = 350;

/**
 * Universal Safe Navigation Helper
 * Handles Back Button navigation gracefully across Web, Android, and iOS:
 * 1. Checks debounce timestamp to prevent rapid double-clicks
 * 2. Checks if router can go back within its history
 * 3. Safely falls back to the logical parent screen if no history exists (e.g. direct URL entry / browser refresh)
 * 4. Prevents navigation loops and blank screens
 * 5. Never throws during execution
 *
 * @param {Object} router - Expo router instance
 * @param {string} [fallbackPath='/(tabs)'] - Logical fallback path
 * @param {Object} [options={}] - Additional options (e.g., forceReplace, onBeforeNavigate)
 */
function safeGoBack(router, fallbackPath = '/(tabs)', options = {}) {
  const now = Date.now();
  const isNodeTestEnv = typeof window === 'undefined' && typeof process !== 'undefined' && !!process.versions?.node && !options?.forceDebounce;
  if (!isNodeTestEnv && !options?.skipDebounce) {
    if (now - lastNavigationTimestamp < NAVIGATION_DEBOUNCE_MS) {
      return;
    }
    lastNavigationTimestamp = now;
  }

  if (typeof options?.onBeforeNavigate === 'function') {
    try {
      const allow = options.onBeforeNavigate();
      if (allow === false) return;
    } catch (e) {}
  }

  if (!router) {
    if (typeof window !== 'undefined' && window.history && typeof window.history.back === 'function') {
      try {
        window.history.back();
      } catch (e) {}
    }
    return;
  }

  try {
    if (!options?.forceReplace && typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
      return;
    }

    if (
      !options?.forceReplace &&
      Platform &&
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.history &&
      window.history.length > 1
    ) {
      if (
        typeof document !== 'undefined' &&
        document.referrer &&
        window.location &&
        document.referrer.includes(window.location.host)
      ) {
        window.history.back();
        return;
      }
    }

    // Default fallback to logical parent route
    if (typeof router.replace === 'function') {
      router.replace(fallbackPath);
    } else if (typeof router.push === 'function') {
      router.push(fallbackPath);
    }
  } catch (err) {
    console.warn('[safeGoBack] navigation fallback notice:', err?.message);
    try {
      if (typeof router.replace === 'function') {
        router.replace(fallbackPath);
      }
    } catch (e) {}
  }
}

/**
 * Creates a debounced onBack event handler for React components
 */
function createSafeBackHandler(router, fallbackPath = '/(tabs)', options = {}) {
  return () => safeGoBack(router, fallbackPath, options);
}

// Dual ESM/CJS compatibility
const exportsObj = {
  safeGoBack,
  createSafeBackHandler,
  default: safeGoBack,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
module.exports = exportsObj;
