import { HttpPdfTextRepository } from './http-pdf-text-repository';

type Fetch = ConstructorParameters<typeof HttpPdfTextRepository>[0];
const makeRepository = (fetchFunction: Fetch) => new HttpPdfTextRepository(fetchFunction, () => Promise.resolve('test-token'));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const pdf = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' });

describe('HttpPdfTextRepository', () => {
  it('posts the PDF as multipart form data and returns the text', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const repository = makeRepository((url, init) => {
      calls.push({ url, init });
      return Promise.resolve(jsonResponse({ rawText: 'Cafe\nTotal 12.50' }));
    });

    const result = await repository.extractText(pdf);

    expect(result.rawText).toBe('Cafe\nTotal 12.50');
    expect(calls[0]?.url).toBe('http://127.0.0.1:8787/ai/scan-pdf');
    expect(calls[0]?.init?.method).toBe('POST');
    const form = calls[0]?.init?.body as FormData;
    expect((form.get('file') as File).name).toBe('receipt.pdf');
  });

  it('passes along the message for a PDF with no text', async () => {
    const repository = makeRepository(() =>
      Promise.resolve(jsonResponse({ rawText: '', message: 'No text to read.' })),
    );

    expect(await repository.extractText(pdf)).toEqual({ rawText: '', message: 'No text to read.' });
  });

  it('shows the backend error message', async () => {
    const repository = makeRepository(() =>
      Promise.resolve(jsonResponse({ error: 'The file is not a PDF.' }, 400)),
    );

    await expect(repository.extractText(pdf)).rejects.toThrow('The file is not a PDF.');
  });

  it('explains a backend outage', async () => {
    const repository = makeRepository(() => Promise.reject(new TypeError('fail')));

    await expect(repository.extractText(pdf)).rejects.toThrow('not reachable');
  });

  it('sends the signed-in person\'s token', async () => {
    let headers: HeadersInit | undefined;
    const repository = makeRepository((_url, init) => {
      headers = init?.headers;
      return Promise.resolve(jsonResponse({ rawText: 'x' }));
    });

    await repository.extractText(pdf);

    expect(headers).toMatchObject({ Authorization: 'Bearer test-token' });
  });
});
