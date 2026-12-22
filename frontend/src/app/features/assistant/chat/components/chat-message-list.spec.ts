import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { ChatMessage } from '../models/chat-message';
import { ChatMessageList } from './chat-message-list';

describe('ChatMessageList', () => {
  const conversation: ChatMessage[] = [
    { id: 'm1', role: 'user', text: 'hi', sentAt: '2026-12-16T08:00:00.000Z' },
    { id: 'm2', role: 'assistant', text: 'Hello! How can I help?', sentAt: '2026-12-16T08:00:01.000Z' },
    {
      id: 'm3',
      role: 'assistant',
      text: 'You paid 120 at Aroma.',
      sentAt: '2026-12-16T08:00:02.000Z',
      sources: ['receipt-aroma.pdf', 'note: coffee'],
    },
  ];

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  function render(messages: ChatMessage[]): HTMLElement {
    const fixture = TestBed.createComponent(ChatMessageList);
    fixture.componentRef.setInput('messages', messages);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lets each message set its own reading direction, so Hebrew reads right-to-left', () => {
    const items = [...render([
      { id: '1', role: 'user', text: 'כמה הוצאתי על אוכל?', sentAt: '2026-12-16T08:00:00.000Z' },
      { id: '2', role: 'assistant', text: 'הוצאת 845.5 ILS.', sentAt: '2026-12-16T08:00:01.000Z' },
    ]).querySelectorAll('.message .bubble')];

    expect(items.map((item) => item.getAttribute('dir'))).toEqual(['auto', 'auto']);
  });

  it('shows the messages in order', () => {
    const items = [...render(conversation).querySelectorAll('.message .bubble')];

    expect(items.map((item) => item.textContent)).toEqual([
      'hi',
      'Hello! How can I help?',
      'You paid 120 at Aroma.',
    ]);
  });

  it('makes person and assistant messages look different', () => {
    const items = render(conversation).querySelectorAll('.message');

    expect(items[0].classList.contains('from-user')).toBe(true);
    expect(items[1].classList.contains('from-assistant')).toBe(true);
    expect(items[0].classList.contains('from-assistant')).toBe(false);
  });

  it('shows source labels only under the message that has them', () => {
    const sources = render(conversation).querySelectorAll('.sources');

    expect(sources.length).toBe(1);
    expect(sources[0].textContent).toContain('receipt-aroma.pdf, note: coffee');
  });

  describe('sources', () => {
    const answer = (overrides: Partial<ChatMessage>): ChatMessage => ({
      id: 's1',
      role: 'assistant',
      text: 'It was 450 shekels.',
      sentAt: '2026-12-16T08:00:00.000Z',
      ...overrides,
    });

    it('turns a source that belongs to an expense into a link that opens that expense', () => {
      const element = render([
        answer({ sources: ['Receipt 2026-03-15, Groceries, 45.50 ILS'], sourceExpenseIds: { 'Receipt 2026-03-15, Groceries, 45.50 ILS': 'exp-1' } }),
      ]);

      const link = element.querySelector<HTMLAnchorElement>('a.source-link');

      expect(link?.textContent?.trim()).toBe('Receipt 2026-03-15, Groceries, 45.50 ILS');
      expect(link?.getAttribute('href')).toBe('/?expense=exp-1');
    });

    it('shows a source without an expense (a file) as plain text', () => {
      const element = render([answer({ sources: ['electric-bill.pdf'] })]);

      expect(element.querySelector('a.source-link')).toBeNull();
      expect(element.querySelector('.source')?.textContent).toBe('electric-bill.pdf');
    });

    it('mixes both kinds in one message', () => {
      const element = render([
        answer({ sources: ['electric-bill.pdf', 'Note 2026-03-15'], sourceExpenseIds: { 'Note 2026-03-15': 'exp-2' } }),
      ]);

      expect(element.querySelectorAll('a.source-link')).toHaveLength(1);
      expect(element.querySelectorAll('.source')).toHaveLength(1);
      expect(element.querySelector('.sources')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Sources: electric-bill.pdf, Note 2026-03-15',
      );
    });

    it('shows no sources for an answer that used no documents', () => {
      expect(render([answer({})]).querySelector('.sources')).toBeNull();
    });

    it('does not follow a label that is not an own entry, such as "constructor"', () => {
      const element = render([answer({ sources: ['constructor'], sourceExpenseIds: { other: 'x' } })]);

      expect(element.querySelector('a.source-link')).toBeNull();
      expect(element.querySelector('.source')?.textContent).toBe('constructor');
    });
  });

  it('shows no messages and no typing row for an empty conversation', () => {
    const element = render([]);

    expect(element.querySelector('.message')).toBeNull();
    expect(element.querySelector('.typing')).toBeNull();
  });

  it('shows an animated typing row, with an assistant avatar, only while an answer is being made', () => {
    const fixture = TestBed.createComponent(ChatMessageList);
    fixture.componentRef.setInput('messages', conversation);
    fixture.componentRef.setInput('typing', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.typing')?.textContent).toContain('Thinking…');
    expect(element.querySelector('.typing')?.getAttribute('role')).toBe('status');
    expect(element.querySelector('.message:last-child app-ai-avatar')).not.toBeNull();

    fixture.componentRef.setInput('typing', false);
    fixture.detectChanges();

    expect(element.querySelector('.typing')).toBeNull();
  });

  it('shows the time of each message, and an avatar only for the assistant', () => {
    const element = render(conversation);
    const times = [...element.querySelectorAll('time')];

    expect(times).toHaveLength(3);
    expect(times[0].getAttribute('datetime')).toBe('2026-12-16T08:00:00.000Z');
    expect(times[0].textContent).toMatch(/\d{1,2}[:.]\d{2}/);
    expect(element.querySelectorAll('.from-user app-ai-avatar')).toHaveLength(0);
    expect(element.querySelectorAll('.from-assistant app-ai-avatar')).toHaveLength(2);
  });

  describe('formatted answers', () => {
    const answerWith = (text: string): ChatMessage => ({ id: 'a', role: 'assistant', text, sentAt: '2026-12-16T08:00:00.000Z' });

    it('shows a list, a table, bold words, and highlighted amounts in an assistant answer', () => {
      const element = render([
        answerWith('**Summary**\n\n- Food: 845.5 ILS\n- Groceries: 312.25 ILS\n\n| Category | Total |\n| --- | --- |\n| Food | 845.5 ILS |'),
      ]);

      expect(element.querySelector('.bubble strong')?.textContent).toBe('Summary');
      expect(element.querySelectorAll('.bubble li')).toHaveLength(2);
      expect(element.querySelector('.bubble table th')?.textContent).toBe('Category');
      expect([...element.querySelectorAll('.bubble .amount')].map((item) => item.textContent)).toContain('845.5 ILS');
    });

    it('never turns the text of an answer into markup', () => {
      const element = render([answerWith('<img src=x onerror=alert(1)> and <script>alert(2)</script>')]);

      expect(element.querySelector('.bubble img')).toBeNull();
      expect(element.querySelector('.bubble script')).toBeNull();
      expect(element.querySelector('.bubble')?.textContent).toContain('<img src=x onerror=alert(1)>');
    });

    it('does not format what the person typed', () => {
      const element = render([{ id: 'u', role: 'user', text: '- not a list **not bold**', sentAt: '2026-12-16T08:00:00.000Z' }]);

      expect(element.querySelector('.bubble li')).toBeNull();
      expect(element.querySelector('.bubble')?.textContent).toBe('- not a list **not bold**');
    });
  });

  describe('download button', () => {
    function setup(messages: (url: string) => ChatMessage[]) {
      const registry = new DownloadRegistry({
        createObjectURL: () => 'blob:test/1',
        revokeObjectURL: () => undefined,
      });
      const ownUrl = registry.create(new Blob(['file']));
      TestBed.configureTestingModule({ providers: [{ provide: DownloadRegistry, useValue: registry }] });

      return { element: render(messages(ownUrl)), ownUrl };
    }

    const withFile = (url: string): ChatMessage[] => [
      {
        id: 'm1',
        role: 'assistant',
        text: 'Here is your March report.',
        sentAt: '2026-12-16T08:00:00.000Z',
        attachment: { name: 'expenses-2026-03.xlsx', url },
      },
    ];

    it('shows a download button for a file the app made', () => {
      const { element } = setup(withFile);
      const button = element.querySelector<HTMLButtonElement>('button.download');

      expect(button?.textContent?.trim()).toBe('Download expenses-2026-03.xlsx');
      expect(element.querySelector('.bubble')?.textContent).toBe('Here is your March report.');
    });

    it('saves the file with the right name when the button is clicked', () => {
      const { element, ownUrl } = setup(withFile);
      const clicked: HTMLAnchorElement[] = [];
      const spy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this);
      });

      element.querySelector<HTMLButtonElement>('button.download')?.click();

      expect(clicked).toHaveLength(1);
      expect(clicked[0].download).toBe('expenses-2026-03.xlsx');
      expect(clicked[0].href).toBe(ownUrl);
      spy.mockRestore();
    });

    it('shows no button for a message without a file', () => {
      const { element } = setup(() => conversation);

      expect(element.querySelector('button.download')).toBeNull();
    });

    it('never turns a link the app did not make into a button', () => {
      const { element } = setup(() => withFile('https://evil.example/report.pdf'));

      expect(element.querySelector('button.download')).toBeNull();
      expect(element.querySelector('a')).toBeNull();
    });

    it('shows a line graph from the tool numbers, not from the answer text', () => {
      const element = render([
        {
          id: 'c1',
          role: 'assistant',
          text: 'March was higher than February.',
          sentAt: '2026-12-16T08:00:00.000Z',
          charts: [
            {
              title: 'Spending by month',
              currency: 'ILS',
              kind: 'line',
              bars: [
                { label: 'Feb 2026', amount: '30.00', amountMinor: 3000 },
                { label: 'Mar 2026', amount: '90.00', amountMinor: 9000 },
              ],
            },
          ],
        },
      ]);

      const chart = element.querySelector('.chat-chart');
      expect(chart?.getAttribute('data-kind')).toBe('line');
      expect(chart?.querySelector('figcaption')?.textContent).toBe('Spending by month · ILS');
      expect(chart?.querySelector('.line-stroke')?.getAttribute('d')).toMatch(/^M/);
      expect([...chart!.querySelectorAll('.chart-label')].map((item) => item.textContent)).toEqual(['Feb 2026', 'Mar 2026']);
      expect([...chart!.querySelectorAll('.chart-amount')].map((item) => item.textContent)).toEqual(['30.00 ILS', '90.00 ILS']);
    });

    it('shows a pie chart for a category comparison', () => {
      const element = render([
        {
          id: 'c3',
          role: 'assistant',
          text: 'Transport was higher than groceries.',
          sentAt: '2026-12-16T08:00:00.000Z',
          charts: [
            {
              title: 'Groceries vs Car',
              currency: 'ILS',
              kind: 'pie',
              bars: [
                { label: 'Groceries', amount: '40.00', amountMinor: 4000 },
                { label: 'Car', amount: '80.00', amountMinor: 8000 },
              ],
            },
          ],
        },
      ]);

      const chart = element.querySelector('.chat-chart');
      expect(chart?.getAttribute('data-kind')).toBe('pie');
      expect(chart?.querySelector('.pie')).not.toBeNull();
      expect([...chart!.querySelectorAll('.share')].map((item) => item.textContent)).toEqual(['33%', '67%']);
    });

    it('does not show a graph while the answer is still being written', () => {
      const element = render([
        {
          id: 'c2',
          role: 'assistant',
          text: 'March was higher',
          sentAt: '2026-12-16T08:00:00.000Z',
          streaming: true,
          charts: [
            {
              title: 'Spending by month',
              currency: 'ILS',
              kind: 'line',
              bars: [
                { label: 'Feb 2026', amount: '30.00', amountMinor: 3000 },
                { label: 'Mar 2026', amount: '90.00', amountMinor: 9000 },
              ],
            },
          ],
        },
      ]);

      expect(element.querySelector('.chat-chart')).toBeNull();
    });

    it('never turns a link that was already released into a button', () => {
      const registry = new DownloadRegistry({
        createObjectURL: () => 'blob:test/9',
        revokeObjectURL: () => undefined,
      });
      const url = registry.create(new Blob(['file']));
      registry.releaseAll();
      TestBed.configureTestingModule({ providers: [{ provide: DownloadRegistry, useValue: registry }] });

      expect(render(withFile(url)).querySelector('button.download')).toBeNull();
    });
  });
});
