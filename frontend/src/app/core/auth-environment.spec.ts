import {
  canonicalAppUrl,
  isEmbeddedBrowser,
  prefersRedirectSignIn,
  shouldFallBackToRedirect,
  systemBrowserUrl,
} from './auth-environment';

describe('canonicalAppUrl', () => {
  it('moves web.app visits onto the firebaseapp.com address Google sign-in accepts', () => {
    expect(canonicalAppUrl('https://smart-expense-tracker-ffe86.web.app/sign-in', 'smart-expense-tracker-ffe86.web.app')).toBe(
      'https://smart-expense-tracker-ffe86.firebaseapp.com/sign-in',
    );
  });

  it('leaves the firebaseapp.com address unchanged', () => {
    expect(
      canonicalAppUrl('https://smart-expense-tracker-ffe86.firebaseapp.com/sign-in', 'smart-expense-tracker-ffe86.firebaseapp.com'),
    ).toBeNull();
  });
});

describe('browser sign-in choice', () => {
  it('recognises the LinkedIn in-app browser', () => {
    expect(isEmbeddedBrowser('Mozilla/5.0 LinkedInApp')).toBe(true);
    expect(isEmbeddedBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(false);
  });

  it('opens a LinkedIn iPhone visit in Safari', () => {
    expect(
      systemBrowserUrl(
        'https://smart-expense-tracker-ffe86.firebaseapp.com/sign-in',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LinkedInApp',
      ),
    ).toBe('x-safari-https://smart-expense-tracker-ffe86.firebaseapp.com/sign-in');
  });

  it('opens a LinkedIn Android visit in the system browser', () => {
    expect(
      systemBrowserUrl(
        'https://smart-expense-tracker-ffe86.firebaseapp.com/sign-in',
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 LinkedInApp',
      ),
    ).toContain('intent://smart-expense-tracker-ffe86.firebaseapp.com/sign-in');
  });

  it('uses a redirect on Safari, phones, and in-app browsers', () => {
    expect(prefersRedirectSignIn('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')).toBe(
      true,
    );
    expect(prefersRedirectSignIn('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toBe(
      true,
    );
    expect(prefersRedirectSignIn('Mozilla/5.0 LinkedInApp')).toBe(true);
  });

  it('keeps the pop-up on desktop Chrome', () => {
    expect(
      prefersRedirectSignIn(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe(false);
  });

  it('falls back to a redirect when the browser blocks the Google window', () => {
    expect(shouldFallBackToRedirect({ code: 'auth/popup-blocked' })).toBe(true);
    expect(shouldFallBackToRedirect({ code: 'auth/popup-closed-by-user' })).toBe(false);
  });
});
