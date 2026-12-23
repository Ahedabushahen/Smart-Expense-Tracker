const WEB_APP_HOST = 'smart-expense-tracker-ffe86.web.app';
const AUTH_HOST = 'smart-expense-tracker-ffe86.firebaseapp.com';

/**
 * Google sign-in is registered for the firebaseapp.com helper.
 * The web.app helper is rejected with redirect_uri_mismatch, so every
 * hosted visit uses the firebaseapp.com address.
 */
export function canonicalAppUrl(href: string, hostname: string): string | null {
  if (hostname !== WEB_APP_HOST) {
    return null;
  }

  return href.replace(`https://${WEB_APP_HOST}`, `https://${AUTH_HOST}`);
}

/** LinkedIn, Facebook, and similar apps open links in their own browser. */
export function isEmbeddedBrowser(userAgent = globalThis.navigator?.userAgent ?? ''): boolean {
  return /LinkedInApp|FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|MicroMessenger|Snapchat|GSA\/|BytedanceWebView|TikTok|;\s*wv\)/i.test(
    userAgent,
  );
}

/**
 * Google blocks sign-in inside LinkedIn's browser. These links ask the phone
 * to open the same page in Safari or Chrome, where sign-in can finish.
 */
export function systemBrowserUrl(href: string, userAgent = globalThis.navigator?.userAgent ?? ''): string | null {
  if (!isEmbeddedBrowser(userAgent) || !href.startsWith('https://')) {
    return null;
  }

  if (/iPhone|iPad|iPod/.test(userAgent)) {
    return `x-safari-${href}`;
  }

  if (/Android/.test(userAgent)) {
    const withoutScheme = href.replace(/^https:\/\//, '');
    return `intent://${withoutScheme}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
  }

  return null;
}

export function systemBrowserName(userAgent = globalThis.navigator?.userAgent ?? ''): string {
  return /Android/.test(userAgent) ? 'Chrome' : 'Safari';
}

/**
 * Pop-up windows are unreliable on phones and in Safari.
 * Those browsers finish Google sign-in by leaving the page and coming back.
 */
export function prefersRedirectSignIn(
  userAgent = globalThis.navigator?.userAgent ?? '',
  maxTouchPoints = globalThis.navigator?.maxTouchPoints ?? 0,
): boolean {
  const iPadOs = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || iPadOs;
  const safari = /Safari/i.test(userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Android/i.test(userAgent);

  return phone || safari || isEmbeddedBrowser(userAgent);
}

export function shouldFallBackToRedirect(error: unknown): boolean {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}
