import { apiUrl } from '../../../../core/api-url';
import { IdTokenProvider, bearerHeader, firebaseIdToken } from '../../../../core/id-token';
import { PdfText, PdfTextRepository } from './pdf-text-repository';

const scanPdfUrl = apiUrl('/ai/scan-pdf');

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/** Sends a PDF to the local AI backend and returns its text. The PDF is not stored anywhere. */
export class HttpPdfTextRepository implements PdfTextRepository {
  constructor(
    private readonly fetchFunction: FetchFunction = (input, init) => fetch(input, init),
    private readonly getToken: IdTokenProvider = firebaseIdToken,
  ) {}

  async extractText(file: File): Promise<PdfText> {
    const form = new FormData();
    form.append('file', file, file.name);

    const headers = await bearerHeader(this.getToken);

    let response: Response;
    try {
      response = await this.fetchFunction(scanPdfUrl, { method: 'POST', body: form, headers });
    } catch {
      throw new Error(
        'The AI backend is not reachable. Start it with "npm start" in the backend folder.',
      );
    }

    if (!response.ok) {
      throw new Error(await errorMessage(response));
    }

    const data = (await response.json()) as Partial<PdfText> | null;
    if (!data || typeof data.rawText !== 'string') {
      throw new Error('The AI backend sent an answer the app could not read.');
    }

    return { rawText: data.rawText, message: typeof data.message === 'string' ? data.message : '' };
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // Fall through to the generic message.
  }

  return `The PDF could not be scanned (status ${response.status}).`;
}
