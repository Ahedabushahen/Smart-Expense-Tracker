import { Component, ElementRef, Injector, OnDestroy, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../../../core/auth-session';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { DocumentsPanel } from '../../documents/components/documents-panel';
import { DocumentLibrary, DocumentSource, UploadError } from '../../documents/services/document-library';
import { maxMessageChars } from '../chat-limits';
import { ChatComposer } from '../components/chat-composer';
import { ChatEmptyState } from '../components/chat-empty-state';
import { ChatMessageList } from '../components/chat-message-list';
import { AttachmentStatus, attachmentKind } from '../models/attachment-status';
import { ChatMessage } from '../models/chat-message';
import { CHAT_REPOSITORY } from '../repository/chat-repository';
import { Brand } from '../../../../shared/brand';

const errorText = 'Sorry, something went wrong on my side. Please try again.';
const uploadFailedText = 'Sorry, that file could not be added. Please try again.';

/**
 * Where the person talks to the expense helper.
 * It depends on the ChatRepository contract only, so the engine behind it can change.
 * Messages live here and disappear on refresh.
 */
@Component({
  selector: 'app-chat-page',
  imports: [Brand, ChatComposer, ChatEmptyState, ChatMessageList, DocumentsPanel, RouterLink],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.css',
})
export class ChatPage implements OnDestroy {
  private readonly repository = inject(CHAT_REPOSITORY);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly downloads = inject(DownloadRegistry);
  private readonly library = inject(DocumentLibrary);
  private readonly injector = inject(Injector);
  private readonly leaving = new AbortController();
  /** Stops the answer that is still being made when the person presses Stop. */
  private inflight: AbortController | null = null;

  private readonly conversation = viewChild<ElementRef<HTMLElement>>('conversation');
  private readonly composer = viewChild(ChatComposer);

  protected readonly maxMessageChars = maxMessageChars;

  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly draft = signal('');
  protected readonly waiting = signal(false);
  protected readonly sources = signal<DocumentSource[]>([]);
  protected readonly uploading = signal(false);
  protected readonly removing = signal(false);
  protected readonly documentsError = signal<string | null>(null);
  /** The file the person added last, shown above the message box until they dismiss it. */
  protected readonly attachment = signal<AttachmentStatus | null>(null);
  /** True while a file is being dragged over the page. */
  protected readonly dragging = signal(false);
  /** Documents stay in a side drawer so the conversation can stay centered. */
  protected readonly documentsOpen = signal(false);
  /**
   * When true, new messages keep the view at the bottom.
   * Scrolling up to read older messages turns this off so replies do not yank the page.
   */
  private stickToBottom = true;
  /** True while the person has scrolled up in a long conversation. */
  protected readonly jumpToLatest = signal(false);

  constructor() {
    void this.refreshSources();

    // Follow the newest message only while the person is already near the bottom.
    effect(() => {
      this.messages();
      this.waiting();
      afterNextRender(() => {
        if (this.stickToBottom) {
          this.scrollToEnd();
        } else {
          this.syncJumpButton();
        }
      }, { injector: this.injector });
    });
  }

  protected setDraft(text: string): void {
    this.draft.set(text);
  }

  /** A suggestion card was pressed: it is sent exactly as if it had been typed. */
  protected ask(question: string): void {
    if (this.waiting()) {
      return;
    }

    this.draft.set(question);
    void this.send();
  }

  protected async send(): Promise<void> {
    const text = this.draft().trim();
    if (text === '' || text.length > maxMessageChars || this.waiting()) {
      return;
    }

    const mine: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
      sentAt: new Date().toISOString(),
    };

    this.messages.update((list) => [...list, mine]);
    this.draft.set('');
    this.waiting.set(true);
    // A new send always returns to the latest messages.
    this.stickToBottom = true;
    this.jumpToLatest.set(false);

    const inflight = new AbortController();
    this.inflight = inflight;
    const onLeave = () => inflight.abort();
    this.leaving.signal.addEventListener('abort', onLeave);

    let answer: ChatMessage;
    try {
      answer = await this.repository.reply(this.messages(), { signal: inflight.signal });
    } catch {
      // Stopped on purpose, or the person left the page: do not show an error.
      if (inflight.signal.aborted) {
        return;
      }

      answer = {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: errorText,
        sentAt: new Date().toISOString(),
      };
    } finally {
      this.leaving.signal.removeEventListener('abort', onLeave);
      if (this.inflight === inflight) {
        this.inflight = null;
      }
      // Leaving the page: skip updating the screen that is already gone.
      if (!this.leaving.signal.aborted) {
        this.waiting.set(false);
      }
    }

    if (inflight.signal.aborted || this.leaving.signal.aborted) {
      return;
    }

    this.messages.update((list) => [...list, answer!]);
  }

  /** Stops the answer that is still being made, so the person can send something new. */
  protected stopReply(): void {
    this.inflight?.abort();
  }

  /** Stops any answer still being made and releases the download links made in this chat. */
  ngOnDestroy(): void {
    this.leaving.abort();
    this.inflight?.abort();
    this.downloads.releaseAll();
  }

  /** Adds the PDF or Excel file the person picked or dropped, then tells them in the chat how it went. */
  protected async addFile(file: File): Promise<void> {
    if (this.uploading()) {
      return;
    }

    this.uploading.set(true);
    const status = { name: file.name, kind: attachmentKind(file.name) };
    this.attachment.set({ ...status, state: 'uploading', message: 'Reading the file…' });

    try {
      const added = await this.library.addFile(file, this.leaving.signal);
      const pieces = `${added.pieces} ${added.pieces === 1 ? 'piece' : 'pieces'}`;
      const cutNote = added.cut ? ' The file was long, so only the first rows were added.' : '';
      this.attachment.set({ ...status, state: 'done', message: `Added · ${pieces}` });
      this.say(`"${added.label}" is ready. I added ${pieces} to your documents, so you can ask me about it.${cutNote}`);
      await this.refreshSources();
    } catch (error) {
      if (this.leaving.signal.aborted) {
        return;
      }

      // An UploadError is written for the person. Anything else gets a general message.
      const message = error instanceof UploadError ? error.message : uploadFailedText;
      this.attachment.set({ ...status, state: 'error', message });
      this.say(message);
    } finally {
      this.uploading.set(false);
    }
  }

  protected dismissAttachment(): void {
    this.attachment.set(null);
  }

  protected openFilePicker(): void {
    this.composer()?.openFilePicker();
  }

  protected toggleDocuments(): void {
    this.documentsOpen.update((open) => !open);
  }

  protected closeDocuments(): void {
    this.documentsOpen.set(false);
  }

  // Dropping a file anywhere on the chat area adds it, the same as the attach button.
  protected onDragOver(event: DragEvent): void {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      this.dragging.set(true);
    }
  }

  protected onDragLeave(event: DragEvent): void {
    const entering = event.relatedTarget as Node | null;
    if (!entering || !(event.currentTarget as HTMLElement).contains(entering)) {
      this.dragging.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.addFile(file);
    }
  }

  protected async removeSource(source: DocumentSource): Promise<void> {
    await this.changeDocuments(() => this.library.removeSource(source));
  }

  protected async removeAllSources(): Promise<void> {
    await this.changeDocuments(() => this.library.removeAll());
  }

  private async changeDocuments(change: () => Promise<void>): Promise<void> {
    this.documentsError.set(null);
    this.removing.set(true);

    try {
      await change();
    } catch {
      this.documentsError.set('The documents could not be removed. Please try again.');
    } finally {
      this.removing.set(false);
    }

    await this.refreshSources();
  }

  private async refreshSources(): Promise<void> {
    try {
      this.sources.set(await this.library.listSources());
    } catch {
      this.sources.set([]);
      this.documentsError.set('Your documents could not be loaded.');
    }
  }

  /** Remembers whether the person is reading older messages or following the latest ones. */
  protected onConversationScroll(): void {
    const element = this.conversation()?.nativeElement;
    if (!element || (this.messages().length === 0 && !this.waiting())) {
      this.stickToBottom = true;
      this.jumpToLatest.set(false);
      return;
    }

    this.stickToBottom = nearBottom(element);
    this.jumpToLatest.set(!this.stickToBottom);
  }

  /** One tap back to the newest message after scrolling up. */
  protected goToLatest(): void {
    this.stickToBottom = true;
    this.jumpToLatest.set(false);
    this.scrollToEnd();
  }

  private scrollToEnd(): void {
    const element = this.conversation()?.nativeElement;
    // The welcome screen stays at its top; only a real conversation follows its newest message.
    if (element && (this.messages().length > 0 || this.waiting())) {
      element.scrollTop = element.scrollHeight;
      this.jumpToLatest.set(false);
    }
  }

  private syncJumpButton(): void {
    const element = this.conversation()?.nativeElement;
    if (!element) {
      return;
    }

    this.jumpToLatest.set(!nearBottom(element));
  }

  /** Adds an assistant message to the conversation. */
  private say(text: string): void {
    this.messages.update((list) => [
      ...list,
      { id: crypto.randomUUID(), role: 'assistant', text, sentAt: new Date().toISOString() },
    ]);
  }

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/sign-in');
  }
}

/** How far from the bottom still counts as "following" the chat (px). */
const bottomSlack = 96;

function nearBottom(element: HTMLElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= bottomSlack;
}
