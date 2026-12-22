import { apiUrl } from './api-url';

describe('apiUrl', () => {
  it('uses the local backend while the app runs on this machine', () => {
    expect(apiUrl('/ai/chat')).toBe('http://127.0.0.1:8787/ai/chat');
  });
});
