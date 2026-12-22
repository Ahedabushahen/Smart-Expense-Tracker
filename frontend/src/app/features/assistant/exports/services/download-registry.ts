import { Injectable } from '@angular/core';

/** The two browser functions the registry needs. Tests pass their own. */
export interface ObjectUrlApi {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

/**
 * Remembers the temporary download links the app made in this session.
 *
 * Only a link the app created itself is a link the chat may turn into a download button.
 * This stops a model (or a document) from putting any other address in front of the person.
 * The files stay in the browser: nothing is uploaded, and every link is released when the visit's chat is cleared.
 */
@Injectable({ providedIn: 'root', useFactory: () => new DownloadRegistry() })
export class DownloadRegistry {
  private readonly urls = new Set<string>();

  constructor(private readonly api: ObjectUrlApi = URL) {}

  /** Makes a temporary link for a file and remembers it. */
  create(blob: Blob): string {
    const url = this.api.createObjectURL(blob);
    this.urls.add(url);
    return url;
  }

  /** True only for a link this registry made and has not released yet. */
  owns(url: string | undefined | null): boolean {
    return typeof url === 'string' && this.urls.has(url);
  }

  /** Releases every link. Called when the visit's chat is cleared. */
  releaseAll(): void {
    for (const url of this.urls) {
      this.api.revokeObjectURL(url);
    }
    this.urls.clear();
  }
}
