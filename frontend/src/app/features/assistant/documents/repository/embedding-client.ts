export type EmbedPurpose = 'document' | 'query';

/** Turns texts into lists of numbers that stand for their meaning. The model sits behind the backend. */
export interface EmbeddingClient {
  /** One list of numbers per text, in the same order. `purpose` tells the model if the text is stored or a question. */
  embed(texts: string[], purpose: EmbedPurpose, signal?: AbortSignal): Promise<number[][]>;
}

/** The backend said no or could not be reached. `code` is "rate_limited", "daily_cap", "not_configured", and so on. */
export class EmbeddingError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = '',
  ) {
    super(message);
  }
}
