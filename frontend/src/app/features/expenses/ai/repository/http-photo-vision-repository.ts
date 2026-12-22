import { apiUrl } from '../../../../core/api-url';
import { IdTokenProvider, bearerHeader, firebaseIdToken } from '../../../../core/id-token';
import { defaultCategories } from '../models/categories';
import { ReceiptScanResult } from '../models/receipt-scan-result';
import { PhotoVisionRepository, PhotoVisionUnavailable } from './photo-vision-repository';

const scanPhotoUrl = apiUrl('/ai/scan-photo');

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/** Sends a receipt photo to the local AI backend. The photo is not stored. */
export class HttpPhotoVisionRepository implements PhotoVisionRepository {
  constructor(
    private readonly fetchFunction: FetchFunction = (input, init) => fetch(input, init),
    private readonly getToken: IdTokenProvider = firebaseIdToken,
  ) {}

  async scan(photo: Blob): Promise<ReceiptScanResult> {
    const form = new FormData();
    const file = photo instanceof File ? photo : new File([photo], 'receipt.jpg', { type: photo.type || 'image/jpeg' });
    form.append('file', file, file.name);

    let response: Response;
    try {
      response = await this.fetchFunction(scanPhotoUrl, {
        method: 'POST',
        body: form,
        headers: await bearerHeader(this.getToken),
      });
    } catch {
      throw new PhotoVisionUnavailable('The AI backend is not reachable.');
    }

    if (response.status === 503 || response.status === 502) {
      throw new PhotoVisionUnavailable(await errorMessage(response));
    }

    if (!response.ok) {
      throw new Error(await errorMessage(response));
    }

    return toScan(await response.json());
  }
}

function toScan(value: unknown): ReceiptScanResult {
  const data = value as Partial<ReceiptScanResult> | null;
  if (!data || typeof data.rawText !== 'string') {
    throw new Error('The AI backend sent an answer the app could not read.');
  }

  const category = typeof data.category === 'string' && (defaultCategories as readonly string[]).includes(data.category)
    ? data.category
    : '';

  return {
    amountMinor: typeof data.amountMinor === 'number' ? data.amountMinor : null,
    currency: data.currency === 'ILS' || data.currency === 'USD' ? data.currency : '',
    category,
    place: typeof data.place === 'string' ? data.place : '',
    note: '',
    spentOn: typeof data.spentOn === 'string' ? data.spentOn : '',
    rawText: data.rawText,
    source: 'photo-ai',
  };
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

  return `The photo could not be scanned (status ${response.status}).`;
}
