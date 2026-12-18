import { Component, input, output, signal } from '@angular/core';
import { DocumentSource } from '../services/document-library';

/**
 * "My documents": every file, note, and receipt the chat can find, with its number of pieces.
 * The person can remove one source, or everything after confirming. It only displays and reports clicks.
 * Removing never deletes an expense.
 */
@Component({
  selector: 'app-documents-panel',
  templateUrl: './documents-panel.html',
  styleUrl: './documents-panel.css',
})
export class DocumentsPanel {
  readonly sources = input.required<DocumentSource[]>();
  /** True while a removal is running, so a second click cannot start another. */
  readonly busy = input(false);

  readonly remove = output<DocumentSource>();
  readonly removeAll = output<void>();
  /** The person pressed "Add a file" in the empty state. The page opens its file dialog. */
  readonly add = output<void>();

  protected readonly confirmingAll = signal(false);

  protected typeLabel(source: DocumentSource): string {
    switch (source.sourceType) {
      case 'pdf':
        return 'PDF';
      case 'excel':
        return 'Excel';
      case 'receipt':
        return 'Receipt';
      default:
        return 'Note';
    }
  }

  /** The colour group of a source, used only for its small icon. */
  protected tone(source: DocumentSource): string {
    return source.sourceType;
  }

  protected piecesLabel(source: DocumentSource): string {
    return `${source.pieces} ${source.pieces === 1 ? 'piece' : 'pieces'}`;
  }

  protected askToRemoveAll(): void {
    this.confirmingAll.set(true);
  }

  protected keep(): void {
    this.confirmingAll.set(false);
  }

  protected confirmRemoveAll(): void {
    this.confirmingAll.set(false);
    this.removeAll.emit();
  }
}
