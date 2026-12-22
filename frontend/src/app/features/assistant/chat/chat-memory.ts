import { Injectable, inject, signal } from '@angular/core';
import { DownloadRegistry } from '../exports/services/download-registry';
import { AttachmentStatus } from './models/attachment-status';
import { ChatMessage } from './models/chat-message';

/**
 * The chat the person is having in this visit.
 * Going back to the expenses page does not start a new conversation.
 * Signing out clears it, so the next person never sees the last visit's messages.
 */
@Injectable({ providedIn: 'root' })
export class ChatMemory {
  private readonly downloads = inject(DownloadRegistry);

  readonly messages = signal<ChatMessage[]>([]);
  readonly draft = signal('');
  readonly waiting = signal(false);
  /** True while the finished answer is still being typed onto the screen. */
  readonly writing = signal(false);
  readonly attachment = signal<AttachmentStatus | null>(null);
  readonly uploading = signal(false);
  readonly scrollTop = signal(0);
  /** True when the person was following the latest message. */
  readonly followLatest = signal(true);

  private inflight: AbortController | null = null;
  private visit = new AbortController();

  /** True when there is a conversation, a draft, or a reply still in progress. */
  hasOpenChat(): boolean {
    return this.messages().length > 0 || this.waiting() || this.writing() || this.draft().trim() !== '';
  }

  /** A signal that is aborted when the visit's chat is cleared (sign-out). */
  visitSignal(): AbortSignal {
    return this.visit.signal;
  }

  beginReply(): AbortController {
    const inflight = new AbortController();
    this.inflight = inflight;
    this.visit.signal.addEventListener('abort', () => inflight.abort(), { once: true });
    return inflight;
  }

  endReply(inflight: AbortController): void {
    if (this.inflight === inflight) {
      this.inflight = null;
    }
  }

  stopReply(): void {
    this.inflight?.abort();
  }

  /** Clears this visit's chat and releases the download links it made. */
  reset(): void {
    this.visit.abort();
    this.visit = new AbortController();
    this.inflight = null;
    this.messages.set([]);
    this.draft.set('');
    this.waiting.set(false);
    this.writing.set(false);
    this.attachment.set(null);
    this.uploading.set(false);
    this.scrollTop.set(0);
    this.followLatest.set(true);
    this.downloads.releaseAll();
  }
}
