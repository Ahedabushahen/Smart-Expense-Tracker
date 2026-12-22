import { HttpPhotoVisionRepository } from './http-photo-vision-repository';
import { PhotoVisionUnavailable } from './photo-vision-repository';

type Fetch = ConstructorParameters<typeof HttpPhotoVisionRepository>[0];
const makeRepository = (fetchFunction: Fetch) => new HttpPhotoVisionRepository(fetchFunction, () => Promise.resolve('test-token'));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const photo = new Blob([new Uint8Array(10)], { type: 'image/jpeg' });

describe('HttpPhotoVisionRepository', () => {
  it('posts the photo and returns the fields', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const repository = makeRepository((url, init) => {
      calls.push({ url, init });
      return Promise.resolve(
        jsonResponse({
          amountMinor: 3050,
          currency: 'ILS',
          category: 'Food & Dining',
          place: 'Cafe Aroma',
          spentOn: '2026-03-15',
          rawText: 'Cafe Aroma\nTotal 30.50',
        }),
      );
    });

    const result = await repository.scan(photo);

    expect(result.amountMinor).toBe(3050);
    expect(result.place).toBe('Cafe Aroma');
    expect(result.source).toBe('photo-ai');
    expect(calls[0]?.url).toBe('http://127.0.0.1:8787/ai/scan-photo');
    expect(calls[0]?.init?.method).toBe('POST');
  });

  it('marks a missing AI reader as unavailable so OCR can take over', async () => {
    const repository = makeRepository(() => Promise.resolve(jsonResponse({ error: 'off', code: 'not_configured' }, 503)));

    await expect(repository.scan(photo)).rejects.toBeInstanceOf(PhotoVisionUnavailable);
  });
});
