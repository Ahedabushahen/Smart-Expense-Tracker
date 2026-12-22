import { Component, ElementRef, Injector, OnDestroy, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../../../core/auth-session';
import { DocumentLibrary, DocumentSource, UploadError } from '../../documents/services/document-library';
import { DocumentsPanel } from '../../documents/components/documents-panel';
import { maxMessageChars } from '../chat-limits';
import { ChatMemory } from '../chat-memory';
import { ChatComposer } from '../components/chat-composer';
import { ChatEmptyState } from '../components/chat-empty-state';
import { ChatMessageList } from '../components/chat-message-list';
import { attachmentKind } from '../models/attachment-status';
import { ChatMessage } from '../models/chat-message';
import { CHAT_REPOSITORY } from '../repository/chat-repository';
import { prefersReducedMotion, writeGradually } from '../reveal-text';
import { Brand } from '../../../../shared/brand';

const errorText = 'Sorry, something went wrong on my side. Please try again.';
const uploadFailedText = 'Sorry, that file could not be added. Please try again.';

/**
 * Where the person talks to the expense helper.
 * It depends on the ChatRepository contract only, so the engine behind it can change.
 * The conversation lives in ChatMemory, so leaving this page does not start a new chat.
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
  private readonly library = inject(DocumentLibrary);
  private readonly injector = inject(Injector);
  private readonly memory = inject(ChatMemory);

  private readonly conversation = viewChild<ElementRef<HTMLElement>>('conversation');
  private readonly composer = viewChild(ChatComposer);

  protected readonly maxMessageChars = maxMessageChars;

  protected readonly messages = this.memory.messages;
  protected readonly draft = this.memory.draft;
  protected readonly waiting = this.memory.waiting;
  protected readonly writing = this.memory.writing;
  protected readonly sources = signal<DocumentSource[]>([]);
  protected readonly uploading = this.memory.uploading;
  protected readonly removing = signal(false);
  protected readonly documentsError = signal<string | null>(null);
  protected readonly attachment = this.memory.attachment;
  /** True while a file is being dragged over the page. */
  protected readonly dragging = signal(false);
  /** Documents stay in a side drawer so the conversation can stay centered. */
  protected readonly documentsOpen = signal(false);
  /** True while the person has scrolled up in a long conversation. */
  protected readonly jumpToLatest = signal(false);

  constructor() {
    void this.refreshSources();

    // Follow new messages / thinking, but not every typed character (that made scrolling fight).
    effect(() => {
      this.messages().length;
      this.waiting();
      this.writing();
      afterNextRender(() => this.followLatestIfPinned(), { injector: this.injector });
    });

    afterNextRender(() => this.restorePlace(), { injector: this.injector });
  }

  protected setDraft(text: string): void {
    this.draft.set(text);
  }

  /** A suggestion card was pressed: it is sent exactly as if it had been typed. */
  protected ask(question: string): void {
    if (this.busy()) {
      return;
    }

    this.draft.set(question);
    void this.send();
  }

  /** Waiting for the model, or still writing its words onto the screen. */
  protected busy(): boolean {
    return this.waiting() || this.writing();
  }

  /** True when there is a conversation, a draft, or a reply to clear. */
  protected canStartNewChat(): boolean {
    return this.memory.hasOpenChat() || this.uploading();
  }

  /** Starts a blank conversation. Documents stay; only this chat is cleared. */
  protected startNewChat(): void {
    if (!this.canStartNewChat()) {
      return;
    }

    this.memory.reset();
    this.jumpToLatest.set(false);
    this.composer()?.focus();
  }

  protected async send(): Promise<void> {
    const text = this.draft().trim();
    if (text === '' || text.length > maxMessageChars || this.busy()) {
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
    this.memory.followLatest.set(true);
    this.jumpToLatest.set(false);

    const inflight = this.memory.beginReply();

    try {
      let answer: ChatMessage;
      try {
        answer = await this.repository.reply(this.messages(), { signal: inflight.signal });
      } catch {
        // Stopped on purpose, or the visit ended: do not show an error.
        if (inflight.signal.aborted) {
          return;
        }

        answer = {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: errorText,
          sentAt: new Date().toISOString(),
        };
      }

      if (inflight.signal.aborted || this.memory.visitSignal().aborted) {
        return;
      }

      // Thinking ends; Stop still works while the words are written out.
      this.waiting.set(false);
      await this.writeAnswer(answer, inflight.signal);
    } finally {
      this.memory.endReply(inflight);
      if (!this.memory.visitSignal().aborted) {
        this.waiting.set(false);
        this.writing.set(false);
      }
    }
  }

  /**
   * Puts the assistant's answer on screen a little at a time, like it is being written.
   * Stop leaves whatever has already appeared.
   */
  private async writeAnswer(answer: ChatMessage, signal: AbortSignal): Promise<void> {
    this.writing.set(true);
    const draft: ChatMessage = {
      id: answer.id,
      role: 'assistant',
      text: '',
      sentAt: answer.sentAt,
      streaming: true,
    };
    this.messages.update((list) => [...list, draft]);

    const shown = await writeGradually(
      answer.text,
      (partial) => {
        this.messages.update((list) => list.map((message) => (message.id === answer.id ? { ...message, text: partial } : message)));
        // Gentle follow while writing — only if the person stayed at the bottom.
        if (this.memory.followLatest()) {
          this.scrollToEnd();
        }
      },
      { signal, reducedMotion: prefersReducedMotion() },
    );

    if (this.memory.visitSignal().aborted) {
      return;
    }

    this.messages.update((list) =>
      list.map((message) => (message.id === answer.id ? { ...answer, text: shown || message.text, streaming: false } : message)),
    );
    this.writing.set(false);
  }

  /** Stops the answer that is still being made, so the person can send something new. */
  protected stopReply(): void {
    this.memory.stopReply();
  }

  /** Remembers the scroll place. The conversation itself stays in ChatMemory. */
  ngOnDestroy(): void {
    this.rememberPlace();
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
      const added = await this.library.addFile(file, this.memory.visitSignal());
      const pieces = `${added.pieces} ${added.pieces === 1 ? 'piece' : 'pieces'}`;
      const cutNote = added.cut ? ' The file was long, so only the first rows were added.' : '';
      this.attachment.set({ ...status, state: 'done', message: `Added · ${pieces}` });
      this.say(`"${added.label}" is ready. I added ${pieces} to your documents, so you can ask me about it.${cutNote}`);
      await this.refreshSources();
    } catch (error) {
      if (this.memory.visitSignal().aborted) {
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
      this.memory.followLatest.set(true);
      this.jumpToLatest.set(false);
      return;
    }

    const pinned = nearBottom(element);
    this.memory.followLatest.set(pinned);
    this.memory.scrollTop.set(element.scrollTop);
    this.jumpToLatest.set(!pinned);
  }

  /** One tap back to the newest message after scrolling up. */
  protected goToLatest(): void {
    this.memory.followLatest.set(true);
    this.jumpToLatest.set(false);
    this.scrollToEnd();
  }

  private restorePlace(): void {
    if (this.messages().length === 0 && !this.waiting() && !this.writing()) {
      return;
    }

    if (this.memory.followLatest()) {
      this.scrollToEnd();
      return;
    }

    const element = this.conversation()?.nativeElement;
    if (element) {
      element.scrollTop = this.memory.scrollTop();
      this.syncJumpButton();
    }
  }

  private rememberPlace(): void {
    const element = this.conversation()?.nativeElement;
    if (element) {
      this.memory.scrollTop.set(element.scrollTop);
      this.memory.followLatest.set(nearBottom(element) || this.messages().length === 0);
    }
  }

  private followLatestIfPinned(): void {
    if (this.memory.followLatest()) {
      this.scrollToEnd();
    } else {
      this.syncJumpButton();
    }
  }

  private scrollToEnd(): void {
    const element = this.conversation()?.nativeElement;
    // The welcome screen stays at its top; only a real conversation follows its newest message.
    if (element && (this.messages().length > 0 || this.waiting() || this.writing())) {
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
    this.memory.reset();
    await this.session.signOut();
    await this.router.navigateByUrl('/sign-in');
  }
}

/** How far from the bottom still counts as "following" the chat (px). */
const bottomSlack = 140;

function nearBottom(element: HTMLElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= bottomSlack;
}
