/**
 * NammaMayur — Shared Web Global Style Normalizer & Focus Shield
 *
 * Removes native browser blue focus artifacts, WebKit tap highlights,
 * and autofill styling while preserving WCAG-compliant :focus-visible
 * accessibility for keyboard users across Customer, Admin, and Rider apps.
 * Injects Poppins font-display: swap and shields against FontFaceObserver timeout exceptions.
 */

import { Platform } from 'react-native';

const WEB_GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap');

/* Global tap highlight reset */
* {
  -webkit-tap-highlight-color: transparent !important;
}

/* Base typography font fallback stack */
body, input, button, select, textarea {
  font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
}

/* Clean form inputs across WebKit / Safari / Blink / Gecko */
input, textarea, select {
  outline: none !important;
  outline-style: none !important;
  -webkit-appearance: none !important;
  -moz-appearance: none !important;
  appearance: none !important;
}

/* Remove default browser focus outline, box shadows, and duplicate focus rectangles */
input:focus, textarea:focus, select:focus,
input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: none !important;
  outline-style: none !important;
  box-shadow: none !important;
  -webkit-box-shadow: none !important;
}

/* WCAG Accessible Focus Indicator for Keyboard Navigation Only on Buttons and Links */
button:focus-visible, a:focus-visible, [role="button"]:focus-visible {
  outline: 2px solid #1B5E20 !important;
  outline-offset: 2px !important;
  border-radius: 6px !important;
}

/* Neutralize WebKit/Safari/Chrome autofill blue/yellow background rectangles */
input:-webkit-autofill,
input:-webkit-autofill:hover, 
input:-webkit-autofill:focus, 
input:-webkit-autofill:active {
  -webkit-box-shadow: 0 0 0 1000px white inset !important;
  -webkit-text-fill-color: #1e293b !important;
  box-shadow: 0 0 0 1000px white inset !important;
  transition: background-color 5000s ease-in-out 0s;
}

/* Custom NammaMayur brand selection */
::selection {
  background-color: rgba(27, 94, 32, 0.25) !important;
  color: inherit !important;
}

::-moz-selection {
  background-color: rgba(27, 94, 32, 0.25) !important;
  color: inherit !important;
}
`;

export function injectWebGlobalStyles() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return;
  }

  // 1. Install Unhandled Rejection Shield for FontFaceObserver timeouts
  if (typeof window !== 'undefined' && !window.__nammamayur_font_shield_installed) {
    window.__nammamayur_font_shield_installed = true;
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event?.reason;
      const msg = typeof reason === 'string' ? reason : reason?.message || '';
      if (
        msg.includes('timeout exceeded') ||
        msg.includes('fontfaceobserver') ||
        msg.includes('FontFaceObserver') ||
        msg.includes('ERR_FONT')
      ) {
        event.preventDefault(); // Silently suppress transient font timeout rejection
      }
    });
  }

  // 2. Inject Web CSS
  const STYLE_ID = 'nammamayur-web-global-styles';
  if (document.getElementById(STYLE_ID)) {
    return;
  }

  const styleElement = document.createElement('style');
  styleElement.id = STYLE_ID;
  styleElement.type = 'text/css';
  styleElement.appendChild(document.createTextNode(WEB_GLOBAL_CSS));
  document.head.appendChild(styleElement);
}
