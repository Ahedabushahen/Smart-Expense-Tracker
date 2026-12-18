import { TestBed } from '@angular/core/testing';
import { DocumentSource } from '../services/document-library';
import { DocumentsPanel } from './documents-panel';

const sources: DocumentSource[] = [
  { sourceType: 'pdf', sourceLabel: 'electric-bill.pdf', expenseId: '', pieces: 3 },
  { sourceType: 'receipt', sourceLabel: 'Receipt 2026-03-15, Food, 5.00 ILS', expenseId: 'e1', pieces: 1 },
];

describe('DocumentsPanel', () => {
  function render(list: DocumentSource[]) {
    const fixture = TestBed.createComponent(DocumentsPanel);
    fixture.componentRef.setInput('sources', list);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const removed: DocumentSource[] = [];
    let removedAll = 0;
    fixture.componentInstance.remove.subscribe((source) => removed.push(source));
    fixture.componentInstance.removeAll.subscribe(() => (removedAll += 1));
    const button = (text: string) =>
      [...element.querySelectorAll('button')].find((item) => item.textContent?.includes(text)) as HTMLButtonElement;

    return { fixture, element, removed, removedAll: () => removedAll, button };
  }

  it('shows each source with its type and number of pieces', () => {
    const { element } = render(sources);

    const rows = [...element.querySelectorAll('li')].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows[0]).toContain('PDF');
    expect(rows[0]).toContain('electric-bill.pdf');
    expect(rows[0]).toContain('3 pieces');
    expect(rows[1]).toContain('Receipt');
    expect(rows[1]).toContain('1 piece');
    expect(rows[1]).not.toContain('1 pieces');
  });

  it('shows a hint instead of a list when nothing is indexed', () => {
    const { element, button } = render([]);

    expect(element.querySelector('.empty')?.textContent).toContain('Nothing is searchable yet');
    expect(element.querySelector('li')).toBeNull();
    expect(button('Remove all')).toBeUndefined();
  });

  it('offers an "Add a file" button in the empty state that asks the page to open the file dialog', () => {
    const { fixture, button } = render([]);
    let requested = 0;
    fixture.componentInstance.add.subscribe(() => (requested += 1));

    button('Add a file').click();

    expect(requested).toBe(1);
  });

  it('shows a Ready status and a count for the documents', () => {
    const { element } = render(sources);

    expect(element.querySelector('.count')?.textContent).toBe('2');
    expect([...element.querySelectorAll('li .ready')].map((item) => item.textContent?.trim())).toEqual(['Ready', 'Ready']);
  });

  it('asks to remove one source when its Remove button is pressed', () => {
    const { element, removed } = render(sources);

    element.querySelector<HTMLButtonElement>('button[aria-label="Remove electric-bill.pdf"]')?.click();

    expect(removed).toEqual([sources[0]]);
  });

  it('asks for confirmation before removing everything', () => {
    const { fixture, element, removedAll, button } = render(sources);

    button('Remove all').click();
    fixture.detectChanges();

    expect(removedAll()).toBe(0);
    expect(element.querySelector('[role="alertdialog"]')?.textContent).toContain('Your expenses are not deleted');

    button('Yes, remove all').click();
    fixture.detectChanges();

    expect(removedAll()).toBe(1);
    expect(element.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('removes nothing when the person keeps their documents', () => {
    const { fixture, element, removedAll, button } = render(sources);

    button('Remove all').click();
    fixture.detectChanges();
    button('Keep them').click();
    fixture.detectChanges();

    expect(removedAll()).toBe(0);
    expect(element.querySelector('[role="alertdialog"]')).toBeNull();
    expect(element.querySelectorAll('li')).toHaveLength(2);
  });

  it('disables the buttons while a removal is running', () => {
    const { fixture, element } = render(sources);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    expect([...element.querySelectorAll<HTMLButtonElement>('button')].every((button) => button.disabled)).toBe(true);
  });
});
