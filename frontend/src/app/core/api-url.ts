/** Local dev talks to the backend on this machine. The live site calls `/ai` on the same host. */
export function apiUrl(path: string): string {
  const host = globalThis.location?.hostname;
  const local = host === 'localhost' || host === '127.0.0.1';
  return local ? `http://127.0.0.1:8787${path}` : path;
}
