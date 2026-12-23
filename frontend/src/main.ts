import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { canonicalAppUrl, systemBrowserUrl } from './app/core/auth-environment';

const canonical = canonicalAppUrl(location.href, location.hostname);
if (canonical) {
  location.replace(canonical);
} else {
  openSystemBrowserOnce();
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
}

/** LinkedIn's browser cannot finish Google sign-in, so ask the phone to open Safari or Chrome. */
function openSystemBrowserOnce(): void {
  const target = systemBrowserUrl(location.href, navigator.userAgent);
  if (!target) {
    return;
  }

  try {
    if (sessionStorage.getItem('system-browser-attempt') === '1') {
      return;
    }
    sessionStorage.setItem('system-browser-attempt', '1');
  } catch {
    // Continue even when this browser blocks session storage.
  }

  location.href = target;
}
