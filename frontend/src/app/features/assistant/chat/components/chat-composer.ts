import { Component, ElementRef, computed, effect, input, output, viewChild } from '@angular/core';
import { AttachmentStatus } from '../models/attachment-status';

/**
 * The message box: a multiline input that grows with the text, an attach button, a send button, and
 * the small status of the file that was just added. It owns no chat logic. It reports what the
 * person typed, pressed, or picked, and the page decides what to do.
 */
@Component({
  selector: 'app-chat-composer',
  templateUrl: './chat-composer.html',
  styleUrl: './chat-composer.css',
})
export class ChatComposer {
  readonly draft = input.required<string>();
  readonly maxLength = input.required<number>();
  /** True while the assistant is answering: Send becomes Stop. */
  readonly busy = input(false);
  /** True while a file is being read: attaching another is paused. */
  readonly uploading = input(false);
  readonly attachment = input<AttachmentStatus | null>(null);

  readonly draftChange = output<string>();
  readonly send = output<void>();
  /** Stops the answer that is still being made, so a new message can be sent. */
  readonly stop = output<void>();
  readonly filePicked = output<File>();
  readonly attachmentDismissed = output<void>();

  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly canSend = computed(() => !this.busy() && this.draft().trim() !== '');
  /** The character counter only appears when the limit is getting close. */
  protected readonly nearLimit = computed(() => this.draft().length >= this.maxLength() * 0.8);

  protected readonly kindLabel = computed(() => {
    switch (this.attachment()?.kind) {
      case 'pdf':
        return 'PDF';
      case 'excel':
        return 'XLSX';
      default:
        return 'FILE';
    }
  });

  constructor() {
    // The box grows with its text, up to a limit, and shrinks again when it is cleared or filled from outside.
    effect(() => {
      this.draft();
      queueMicrotask(() => this.fitHeight());
    });
  }

  /** Opens the file dialog, for the "Add a file" buttons elsewhere on the page. */
  openFilePicker(): void {
    this.fileInput().nativeElement.click();
  }

  focus(): void {
    this.box().nativeElement.focus();
  }

  protected typed(event: Event): void {
    this.draftChange.emit((event.target as HTMLTextAreaElement).value);
    this.fitHeight();
  }

  /** Enter sends; Shift+Enter makes a new line. A key pressed while composing text (for example Hebrew or Japanese input) is left alone. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send.emit();
    }
  }

  protected picked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Allow picking the same file again later.
    input.value = '';

    if (file) {
      this.filePicked.emit(file);
    }
  }

  private fitHeight(): void {
    const element = this.box().nativeElement;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 176)}px`;
  }
}
