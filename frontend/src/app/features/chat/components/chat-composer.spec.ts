import { TestBed } from '@angular/core/testing';
import { AttachmentStatus } from '../models/attachment-status';
import { ChatComposer } from './chat-composer';

describe('ChatComposer', () => {
  function render(inputs: Partial<{ draft: string; busy: boolean; uploading: boolean; attachment: AttachmentStatus | null; maxLength: number }> = {}) {
    const fixture = TestBed.createComponent(ChatComposer);
    const set = (values: typeof inputs) => Object.entries(values).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    set({ draft: '', maxLength: 100, ...inputs });
    fixture.detectChanges();

    const events = { drafts: [] as string[], sends: 0, stops: 0, files: [] as File[], dismissed: 0 };
    fixture.componentInstance.draftChange.subscribe((text) => events.drafts.push(text));
    fixture.componentInstance.send.subscribe(() => (events.sends += 1));
    fixture.componentInstance.stop.subscribe(() => (events.stops += 1));
    fixture.componentInstance.filePicked.subscribe((file) => events.files.push(file));
    fixture.componentInstance.attachmentDismissed.subscribe(() => (events.dismissed += 1));

    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      element,
      events,
      set: (values: typeof inputs) => {
        set(values);
        fixture.detectChanges();
      },
      textarea: element.querySelector('textarea')!,
      sendButton: element.querySelector<HTMLButtonElement>('button[type="submit"]'),
      stopButton: element.querySelector<HTMLButtonElement>('button.stop'),
    };
  }

  const key = (key: string, init: KeyboardEventInit = {}) => new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });

  it('has a labelled multiline box, a labelled attach control, and a labelled send button', () => {
    const { element, textarea, sendButton } = render();

    expect(element.querySelector('label[for="chat-input"]')?.textContent).toBe('Your message');
    expect(textarea.id).toBe('chat-input');
    expect(element.querySelector('input[type="file"]')?.getAttribute('aria-label')).toBe('Add a PDF or Excel file');
    expect(sendButton?.getAttribute('aria-label')).toBe('Send message');
  });

  it('reports what is typed and limits the length', () => {
    const { textarea, events } = render({ maxLength: 50 });

    textarea.value = 'hello';
    textarea.dispatchEvent(new Event('input'));

    expect(events.drafts).toEqual(['hello']);
    expect(textarea.maxLength).toBe(50);
  });

  it('sends with Enter, but not with Shift+Enter, and not while composing text', () => {
    const { textarea, events } = render({ draft: 'hi' });

    const plain = key('Enter');
    textarea.dispatchEvent(plain);
    textarea.dispatchEvent(key('Enter', { shiftKey: true }));
    textarea.dispatchEvent(key('Enter', { isComposing: true }));

    expect(events.sends).toBe(1);
    expect(plain.defaultPrevented).toBe(true);
  });

  it('keeps Send off for an empty box, and shows Stop while an answer is being made', () => {
    const empty = render({ draft: '   ' });
    expect(empty.sendButton?.disabled).toBe(true);

    const busy = render({ draft: 'hi', busy: true });
    expect(busy.sendButton).toBeNull();
    expect(busy.stopButton?.getAttribute('aria-label')).toBe('Stop answering');
    busy.stopButton!.click();
    expect(busy.events.stops).toBe(1);

    const ready = render({ draft: 'hi' });
    expect(ready.sendButton?.disabled).toBe(false);
    expect(ready.stopButton).toBeNull();
  });

  it('reports the picked file and lets the same file be picked again', () => {
    const { element, events } = render();
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['%PDF'], 'bill.pdf');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });

    input.dispatchEvent(new Event('change'));

    expect(events.files).toEqual([file]);
    expect(input.value).toBe('');
  });

  it('turns the attach control off while a file is being read', () => {
    const { element } = render({ uploading: true });

    expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(true);
    expect(element.querySelector('.attach')?.classList.contains('disabled')).toBe(true);
  });

  it('opens the file dialog when asked to', () => {
    const { fixture, element } = render();
    const open = vi.spyOn(element.querySelector<HTMLInputElement>('input[type="file"]')!, 'click').mockImplementation(() => undefined);

    fixture.componentInstance.openFilePicker();

    expect(open).toHaveBeenCalledOnce();
  });

  describe('file status', () => {
    const status = (state: AttachmentStatus['state'], message: string, kind: AttachmentStatus['kind'] = 'pdf'): AttachmentStatus => ({
      name: 'bill.pdf',
      kind,
      state,
      message,
    });

    it('shows nothing when no file was added', () => {
      expect(render().element.querySelector('.file')).toBeNull();
    });

    it('shows the name, the type, and the progress of a file being read, and cannot be dismissed yet', () => {
      const { element } = render({ attachment: status('uploading', 'Reading the file…') });

      expect(element.querySelector('.file-name')?.textContent).toBe('bill.pdf');
      expect(element.querySelector('.file-icon')?.textContent).toBe('PDF');
      expect(element.querySelector('.file-state')?.textContent).toBe('Reading the file…');
      expect(element.querySelector('.file .spinner')).not.toBeNull();
      expect(element.querySelector<HTMLButtonElement>('.file button')?.disabled).toBe(true);
    });

    it('shows success and failure in different ways, and reports a dismiss', () => {
      const done = render({ attachment: status('done', 'Added · 3 pieces', 'excel') });
      expect(done.element.querySelector('.file.is-done')).not.toBeNull();
      expect(done.element.querySelector('.file-icon')?.textContent).toBe('XLSX');
      done.element.querySelector<HTMLButtonElement>('.file button')?.click();
      expect(done.events.dismissed).toBe(1);

      const failed = render({ attachment: status('error', 'That file is too large.') });
      expect(failed.element.querySelector('.file.is-error')).not.toBeNull();
      expect(failed.element.querySelector('.file-state')?.textContent).toBe('That file is too large.');
    });
  });

  it('shows the privacy note and the keyboard hint', () => {
    const { element } = render();

    expect(element.querySelector('.privacy')?.textContent).toContain(
      'AI responses are generated based on your financial data. Please verify important information.',
    );
    expect(element.querySelector('.keys')?.textContent).toContain('to send');
  });

  it('shows a character count only when the limit is close', () => {
    const far = render({ draft: 'hi', maxLength: 100 });
    expect(far.element.querySelector('.count')).toBeNull();

    const close = render({ draft: 'x'.repeat(85), maxLength: 100 });
    expect(close.element.querySelector('.count')?.textContent).toBe('85/100');

    const full = render({ draft: 'x'.repeat(100), maxLength: 100 });
    expect(full.element.querySelector('.count.full')).not.toBeNull();
  });
});
