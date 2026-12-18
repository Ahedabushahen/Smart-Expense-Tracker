import { describe, expect, it, vi } from 'vitest';
import { DownloadRegistry, ObjectUrlApi } from './download-registry';

function fakeApi(): ObjectUrlApi & { revoked: string[] } {
  let counter = 0;
  const revoked: string[] = [];

  return {
    revoked,
    createObjectURL: vi.fn(() => `blob:test/${(counter += 1)}`),
    revokeObjectURL: (url: string) => {
      revoked.push(url);
    },
  };
}

describe('DownloadRegistry', () => {
  it('owns the links it created and nothing else', () => {
    const registry = new DownloadRegistry(fakeApi());
    const url = registry.create(new Blob(['x']));

    expect(registry.owns(url)).toBe(true);
    expect(registry.owns('blob:test/999')).toBe(false);
    expect(registry.owns('https://evil.example/file.pdf')).toBe(false);
    expect(registry.owns('')).toBe(false);
    expect(registry.owns(undefined)).toBe(false);
  });

  it('releases every link and forgets them', () => {
    const api = fakeApi();
    const registry = new DownloadRegistry(api);
    const first = registry.create(new Blob(['a']));
    const second = registry.create(new Blob(['b']));

    registry.releaseAll();

    expect(api.revoked).toEqual([first, second]);
    expect(registry.owns(first)).toBe(false);
    expect(registry.owns(second)).toBe(false);
  });
});
