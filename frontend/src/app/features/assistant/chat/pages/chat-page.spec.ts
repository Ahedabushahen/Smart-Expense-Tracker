import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthSession } from '../../../../core/auth-session';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { DocumentLibrary, DocumentSource, UploadError } from '../../documents/services/document-library';
import { ChatMemory } from '../chat-memory';
import { ChatMessage } from '../models/chat-message';
import { CHAT_REPOSITORY, ChatRepository } from '../repository/chat-repository';
import { FakeChatRepository } from '../repository/fake-chat-repository';
import { ChatPage } from './chat-page';

const pdfSource: DocumentSource = { sourceType: 'pdf', sourceLabel: 'electric-bill.pdf', expenseId: '', pieces: 3 };

function libraryStub(initial: DocumentSource[] = []) {
  let sources = [...initial];
  return {
    addFile: vi.fn(async (file: File) => ({ label: file.name, pieces: 3, cut: false })),
    listSources: vi.fn(async () => [...sources]),
    removeSource: vi.fn(async (source: DocumentSource) => {
      sources = sources.filter((item) => item !== source);
    }),
    removeAll: vi.fn(async () => {
      sources = [];
    }),
    setSources: (next: DocumentSource[]) => (sources = next),
  };
}

describe('ChatPage', () => {
  function setup(repository: ChatRepository = new FakeChatRepository(), library = libraryStub()) {
    // Instant writing in tests: no gradual typing delay.
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DocumentLibrary, useValue: library },
        { provide: CHAT_REPOSITORY, useValue: repository },
        { provide: AuthSession, useValue: { signOut: async () => undefined } },
      ],
    });

    TestBed.inject(ChatMemory).reset();

    const fixture = TestBed.createComponent(ChatPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLTextAreaElement>('textarea')!;
    // Re-query each time: while Thinking, Send is replaced by Stop.
    const send = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const stop = () => element.querySelector<HTMLButtonElement>('button.stop')!;

    const type = async (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };

    return { fixture, element, input, send, stop, type, settle, library };
  }

  const bubbles = (element: HTMLElement) =>
    [...element.querySelectorAll('.message .bubble')].map((item) => item.textContent);

  it('shows the welcome and the suggested questions before anything is sent', () => {
    const { element } = setup();

    const welcome = element.querySelector('app-chat-empty-state');
    expect(welcome?.textContent).toContain('How can I help with your finances?');
    expect(welcome?.querySelectorAll('button')).toHaveLength(4);
    expect(element.querySelector('.message')).toBeNull();
  });

  it('sends a suggested question like a typed one, and the welcome goes away', async () => {
    const seen: string[] = [];
    const spy: ChatRepository = {
      reply: async (messages) => {
        seen.push(messages.at(-1)!.text);
        return { id: 'a', role: 'assistant', text: 'You spent 5 ILS.', sentAt: '2026-12-16T08:00:00.000Z' };
      },
    };
    const { element, settle } = setup(spy);

    [...element.querySelectorAll<HTMLButtonElement>('app-chat-empty-state button')]
      .find((card) => card.textContent?.includes('How much did I spend this month?'))
      ?.click();
    await settle();

    expect(seen).toEqual(['How much did I spend this month?']);
    expect(bubbles(element)).toEqual(['How much did I spend this month?', 'You spent 5 ILS.']);
    expect(element.querySelector('app-chat-empty-state')).toBeNull();
  });

  it('keeps the newest message in view', async () => {
    const { element, type, send, settle } = setup();
    const area = element.querySelector<HTMLElement>('.conversation')!;
    Object.defineProperty(area, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });

    await type('hi');
    send().click();
    await settle();

    expect(area.scrollTop).toBe(900);
    expect(element.querySelector('.jump-latest')).toBeNull();
  });

  it('does not yank the view down when the person is reading older messages', async () => {
    let release!: (message: ChatMessage) => void;
    const slow: ChatRepository = {
      reply: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    };
    const { fixture, element, type, send, settle } = setup(slow);
    const area = element.querySelector<HTMLElement>('.conversation')!;
    Object.defineProperty(area, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });

    await type('hi');
    send().click();
    await settle();

    // Scroll up while the answer is still coming.
    area.scrollTop = 80;
    area.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(element.querySelector('.jump-latest')).not.toBeNull();

    release({ id: 'a', role: 'assistant', text: 'Later answer.', sentAt: '2026-12-16T08:00:00.000Z' });
    await settle();

    expect(area.scrollTop).toBe(80);
    expect(element.querySelector('.jump-latest')).not.toBeNull();
  });

  it('jumps back to the newest message when asked', async () => {
    const { fixture, element, type, send, settle } = setup();
    const area = element.querySelector<HTMLElement>('.conversation')!;
    Object.defineProperty(area, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });

    await type('hi');
    send().click();
    await settle();

    area.scrollTop = 40;
    area.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.jump-latest')!.click();
    fixture.detectChanges();

    expect(area.scrollTop).toBe(1200);
    expect(element.querySelector('.jump-latest')).toBeNull();
  });

  it('leaves the welcome screen at its top instead of scrolling it to the bottom', async () => {
    const { element, settle } = setup();
    const area = element.querySelector<HTMLElement>('.conversation')!;
    Object.defineProperty(area, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });

    await settle();

    expect(area.scrollTop).toBe(0);
  });

  it('shows my message and then a friendly reply, and clears the box', async () => {
    const { element, input, send, type, settle } = setup();

    await type('hi');
    send().click();
    await settle();

    const shown = bubbles(element);
    expect(shown[0]).toBe('hi');
    expect(shown[1]).toContain('How can I help with your expenses today?');
    expect(input.value).toBe('');
  });

  it('does not send empty text', async () => {
    const { element, send, type, settle } = setup();

    expect(send().disabled).toBe(true);

    await type('   ');
    send().click();
    await settle();

    expect(send().disabled).toBe(true);
    expect(element.querySelector('.message')).toBeNull();
  });

  it('shows Stop and "Thinking…" while a reply is loading', async () => {
    let finish!: (message: ChatMessage) => void;
    const slow: ChatRepository = {
      reply: () => new Promise<ChatMessage>((resolve) => (finish = resolve)),
    };
    const { fixture, element, send, type } = setup(slow);

    await type('hi');
    send().click();
    fixture.detectChanges();

    expect(element.querySelector('.typing')?.textContent).toContain('Thinking…');
    expect(element.querySelector('button[type="submit"]')).toBeNull();
    expect(element.querySelector('button.stop')?.getAttribute('aria-label')).toBe('Stop answering');

    finish({ id: 'a', role: 'assistant', text: 'Hello!', sentAt: '2026-12-16T08:00:00.000Z' });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(element.querySelector('.typing')).toBeNull();
    expect(element.querySelector('button[type="submit"]')).not.toBeNull();
    expect(bubbles(element)).toEqual(['hi', 'Hello!']);
  });

  it('stops a loading reply so a new message can be sent', async () => {
    let signal: AbortSignal | undefined;
    let calls = 0;
    const repo: ChatRepository = {
      reply: (_messages, options) => {
        calls += 1;
        signal = options?.signal;
        if (calls === 1) {
          return new Promise<ChatMessage>((_resolve, reject) => {
            options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          });
        }
        return Promise.resolve({
          id: 'a2',
          role: 'assistant',
          text: 'Got your new message.',
          sentAt: '2026-12-16T08:00:00.000Z',
        });
      },
    };
    const { fixture, element, send, stop, type, settle } = setup(repo);

    await type('hi');
    send().click();
    fixture.detectChanges();
    expect(signal?.aborted).toBe(false);

    stop().click();
    await settle();

    expect(signal?.aborted).toBe(true);
    expect(element.querySelector('.typing')).toBeNull();
    expect(bubbles(element)).toEqual(['hi']);
    expect(send()).not.toBeNull();

    await type('something new');
    send().click();
    await settle();

    expect(bubbles(element)).toEqual(['hi', 'something new', 'Got your new message.']);
  });

  it('shows a clear assistant message when the reply fails', async () => {
    const broken: ChatRepository = { reply: () => Promise.reject(new Error('backend down')) };
    const { element, send, type, settle } = setup(broken);

    await type('hi');
    send().click();
    await settle();

    expect(bubbles(element)[1]).toContain('something went wrong');
    expect(element.querySelector('.typing')).toBeNull();
    await type('try again');
    expect(send().disabled).toBe(false);
  });

  it('sends the whole conversation to the repository', async () => {
    const seen: number[] = [];
    const spy: ChatRepository = {
      reply: async (messages) => {
        seen.push(messages.length);
        return { id: `r${messages.length}`, role: 'assistant', text: 'ok', sentAt: '2026-12-16T08:00:00.000Z' };
      },
    };
    const { send, type, settle } = setup(spy);

    await type('first');
    send().click();
    await settle();
    await type('second');
    send().click();
    await settle();

    expect(seen).toEqual([1, 3]);
  });

  it('links back to the expense page with a label the person can see', () => {
    const { element } = setup();
    const back = element.querySelector('a[href="/"]');

    expect(back?.getAttribute('aria-label')).toBe('Back to expenses');
    expect(back?.textContent).toContain('Back to expenses');
  });

  it('starts a blank conversation when New chat is pressed', async () => {
    const { fixture, element, send, type, settle } = setup();
    const newChat = () => element.querySelector<HTMLButtonElement>('button[aria-label="New chat"]')!;

    expect(newChat().disabled).toBe(true);

    await type('hi');
    send().click();
    await settle();

    expect(newChat().disabled).toBe(false);
    expect(bubbles(element)[0]).toBe('hi');

    newChat().click();
    fixture.detectChanges();

    expect(element.querySelector('app-chat-empty-state')).not.toBeNull();
    expect(element.querySelector('.message')).toBeNull();
    expect(newChat().disabled).toBe(true);
  });

  it('keeps the conversation when the person leaves the page and comes back', async () => {
    const { fixture, send, type, settle } = setup();

    await type('hi');
    send().click();
    await settle();
    fixture.destroy();

    const again = TestBed.createComponent(ChatPage);
    again.detectChanges();
    await again.whenStable();
    again.detectChanges();
    const element = again.nativeElement as HTMLElement;

    expect(element.querySelector('app-chat-empty-state')).toBeNull();
    expect([...element.querySelectorAll('.message .bubble')].map((item) => item.textContent)[0]).toBe('hi');
  });

  it('keeps documents in a drawer that opens from the header', () => {
    const { fixture, element } = setup();

    expect(element.querySelector('.documents-drawer')?.classList.contains('open')).toBe(false);

    element.querySelector<HTMLButtonElement>('.docs-toggle')!.click();
    fixture.detectChanges();

    expect(element.querySelector('.documents-drawer')?.classList.contains('open')).toBe(true);
    expect(element.querySelector('.drawer-scrim')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('.drawer-scrim')!.click();
    fixture.detectChanges();

    expect(element.querySelector('.documents-drawer')?.classList.contains('open')).toBe(false);
  });

  it('limits how long a message can be', () => {
    const { input } = setup();

    expect(input.maxLength).toBe(2000);
  });

  it('keeps a reply that is still loading when the person leaves the page', async () => {
    let signal: AbortSignal | undefined;
    const slow: ChatRepository = {
      reply: (_messages, options) => {
        signal = options?.signal;
        return new Promise<ChatMessage>(() => undefined);
      },
    };
    const { fixture, send, type } = setup(slow);

    await type('hi');
    send().click();
    fixture.detectChanges();
    expect(signal?.aborted).toBe(false);

    fixture.destroy();

    expect(signal?.aborted).toBe(false);
  });

  it('releases the download links when the visit is signed out, not when the page closes', () => {
    const release = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: DownloadRegistry, useValue: { releaseAll: release, owns: () => false } }] });
    const { fixture } = setup();
    release.mockClear();

    fixture.destroy();
    expect(release).not.toHaveBeenCalled();

    TestBed.inject(ChatMemory).reset();
    expect(release).toHaveBeenCalled();
  });

  describe('documents', () => {
    const pickFile = (element: HTMLElement, file: File) => {
      const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
    };

    it('lists the person\'s documents', async () => {
      const { element, settle } = setup(new FakeChatRepository(), libraryStub([pdfSource]));
      await settle();

      expect(element.querySelector('app-documents-panel')?.textContent).toContain('electric-bill.pdf');
      expect(element.querySelector('app-documents-panel')?.textContent).toContain('3 pieces');
    });

    it('adds a PDF, says it is ready with the number of pieces, and refreshes the list', async () => {
      const library = libraryStub();
      const { element, settle } = setup(new FakeChatRepository(), library);
      await settle();

      library.setSources([pdfSource]);
      pickFile(element, new File(['%PDF'], 'electric-bill.pdf'));
      await settle();

      expect(library.addFile).toHaveBeenCalledOnce();
      expect(bubbles(element)[0]).toContain('"electric-bill.pdf" is ready');
      expect(bubbles(element)[0]).toContain('3 pieces');
      expect(element.querySelector('app-documents-panel')?.textContent).toContain('electric-bill.pdf');
    });

    it('shows the file with its type and progress above the box, then that it was added', async () => {
      const library = libraryStub();
      let finish!: (value: { label: string; pieces: number; cut: boolean }) => void;
      library.addFile.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
      const { fixture, element, settle } = setup(new FakeChatRepository(), library);

      pickFile(element, new File(['%PDF'], 'electric-bill.pdf'));
      fixture.detectChanges();

      expect(element.querySelector('.file-name')?.textContent).toBe('electric-bill.pdf');
      expect(element.querySelector('.file-icon')?.textContent).toBe('PDF');
      expect(element.querySelector('.file-state')?.textContent).toBe('Reading the file…');
      expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(true);

      finish({ label: 'electric-bill.pdf', pieces: 3, cut: false });
      await settle();

      expect(element.querySelector('.file-state')?.textContent).toBe('Added · 3 pieces');
      expect(element.querySelector('.file.is-done')).not.toBeNull();
      expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.disabled).toBe(false);
    });

    it('shows why a file failed above the box, and lets the person dismiss it', async () => {
      const library = libraryStub();
      library.addFile.mockRejectedValueOnce(new UploadError('That file is too large. The limit is 5 MB.'));
      const { fixture, element, settle } = setup(new FakeChatRepository(), library);

      pickFile(element, new File(['x'], 'big.xlsx'));
      await settle();

      expect(element.querySelector('.file.is-error .file-state')?.textContent).toBe('That file is too large. The limit is 5 MB.');
      expect(element.querySelector('.file-icon')?.textContent).toBe('XLSX');

      element.querySelector<HTMLButtonElement>('.file button')?.click();
      fixture.detectChanges();

      expect(element.querySelector('.file')).toBeNull();
    });

    describe('drag and drop', () => {
      const dragEvent = (type: string, files: File[] = []) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files } });
        return event;
      };

      it('shows a drop hint while a file is dragged over, and hides it when it leaves', async () => {
        const { fixture, element } = setup();
        const surface = element.querySelector('main')!;

        surface.dispatchEvent(dragEvent('dragover'));
        fixture.detectChanges();
        expect(element.querySelector('.drop-overlay')?.textContent).toContain('Drop a PDF or Excel file');

        surface.dispatchEvent(dragEvent('dragleave'));
        fixture.detectChanges();
        expect(element.querySelector('.drop-overlay')).toBeNull();
      });

      it('adds a dropped file like a picked one', async () => {
        const library = libraryStub();
        const { fixture, element, settle } = setup(new FakeChatRepository(), library);
        const file = new File(['%PDF'], 'dropped.pdf');

        element.querySelector('main')!.dispatchEvent(dragEvent('drop', [file]));
        await settle();

        expect(library.addFile).toHaveBeenCalledWith(file, expect.anything());
        expect(bubbles(element)[0]).toContain('"dropped.pdf" is ready');
        expect(element.querySelector('.drop-overlay')).toBeNull();
        fixture.destroy();
      });

      it('ignores dragging something that is not a file', () => {
        const { fixture, element } = setup();
        const event = new Event('dragover', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: { types: ['text/plain'], files: [] } });

        element.querySelector('main')!.dispatchEvent(event);
        fixture.detectChanges();

        expect(element.querySelector('.drop-overlay')).toBeNull();
        expect(event.defaultPrevented).toBe(false);
      });
    });

    it('opens the file dialog from the "Add a file" button of the empty documents list', async () => {
      const { element, settle } = setup();
      await settle();
      const open = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);

      [...element.querySelectorAll<HTMLButtonElement>('app-documents-panel button')]
        .find((button) => button.textContent?.includes('Add a file'))
        ?.click();

      expect(open).toHaveBeenCalledOnce();
      open.mockRestore();
    });

    it('says the file was cut when only the first rows were added', async () => {
      const library = libraryStub();
      library.addFile.mockResolvedValueOnce({ label: 'long.xlsx', pieces: 40, cut: true });
      const { element, settle } = setup(new FakeChatRepository(), library);

      pickFile(element, new File(['x'], 'long.xlsx'));
      await settle();

      expect(bubbles(element)[0]).toContain('only the first rows were added');
    });

    it('shows the clear message for a wrong file type', async () => {
      const library = libraryStub();
      library.addFile.mockRejectedValueOnce(new UploadError('Only PDF files and Excel (.xlsx) files can be added.'));
      const { element, settle } = setup(new FakeChatRepository(), library);

      pickFile(element, new File(['x'], 'photo.png'));
      await settle();

      expect(bubbles(element)).toEqual(['Only PDF files and Excel (.xlsx) files can be added.']);
    });

    it('shows a general message, not internal details, for an unexpected error', async () => {
      const library = libraryStub();
      library.addFile.mockRejectedValueOnce(new Error('Firestore internal path users/abc failed'));
      const { element, settle } = setup(new FakeChatRepository(), library);

      pickFile(element, new File(['x'], 'a.pdf'));
      await settle();

      expect(bubbles(element)[0]).toBe('Sorry, that file could not be added. Please try again.');
    });

    it('removes one source and refreshes the list', async () => {
      const library = libraryStub([pdfSource]);
      const { element, settle } = setup(new FakeChatRepository(), library);
      await settle();

      element.querySelector<HTMLButtonElement>('button[aria-label="Remove electric-bill.pdf"]')?.click();
      await settle();

      expect(library.removeSource).toHaveBeenCalledWith(pdfSource);
      expect(element.querySelector('app-documents-panel li')).toBeNull();
    });

    it('removes everything only after the person confirms', async () => {
      const library = libraryStub([pdfSource]);
      const { element, settle } = setup(new FakeChatRepository(), library);
      await settle();
      const press = (text: string) =>
        ([...element.querySelectorAll('button')].find((item) => item.textContent?.includes(text)) as HTMLButtonElement).click();

      press('Remove all');
      await settle();
      expect(library.removeAll).not.toHaveBeenCalled();

      press('Yes, remove all');
      await settle();

      expect(library.removeAll).toHaveBeenCalledOnce();
      expect(element.querySelector('app-documents-panel li')).toBeNull();
    });

    it('shows a message when removing fails, and keeps the list', async () => {
      const library = libraryStub([pdfSource]);
      library.removeSource.mockRejectedValueOnce(new Error('offline'));
      const { element, settle } = setup(new FakeChatRepository(), library);
      await settle();

      element.querySelector<HTMLButtonElement>('button[aria-label="Remove electric-bill.pdf"]')?.click();
      await settle();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be removed');
      expect(element.querySelector('app-documents-panel li')).not.toBeNull();
    });

    it('still works when the documents cannot be loaded', async () => {
      const library = libraryStub();
      library.listSources.mockRejectedValueOnce(new Error('offline'));
      const { element, settle } = setup(new FakeChatRepository(), library);
      await settle();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be loaded');
      expect(element.querySelector('textarea')).not.toBeNull();
    });
  });
});
