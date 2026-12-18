import { TestBed } from '@angular/core/testing';
import { Expense } from '../models/expense';
import { YearOverview } from './year-overview';

function expense(
  id: string,
  spentOn: string,
  amountMinor: number,
  category: string,
  currency = 'ILS',
): Expense {
  return { id, spentOn, amountMinor, category, currency, place: '', note: `note ${id}` };
}

const thisYear = [
  expense('a', '2026-01-10', 1000, 'Groceries'),
  expense('b', '2026-01-20', 500, 'Travel'),
  expense('c', '2026-03-05', 4000, 'Housing'),
  expense('d', '2026-06-01', 200, 'Groceries'),
];
const lastYear = [
  expense('e', '2025-03-05', 6000, 'Housing'),
  expense('f', '2025-04-05', 2000, 'Travel'),
];

describe('YearOverview report', () => {
  function setup(expenses = thisYear, previous = lastYear, year = 2026) {
    TestBed.configureTestingModule({ imports: [YearOverview] });
    const fixture = TestBed.createComponent(YearOverview);
    fixture.componentRef.setInput('expenses', expenses);
    fixture.componentRef.setInput('previousExpenses', previous);
    fixture.componentRef.setInput('year', year);
    fixture.componentRef.setInput('years', [2026, 2025]);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  const text = (root: HTMLElement, selector: string) =>
    root.querySelector(selector)?.textContent ?? '';
  const columns = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('.column')];
  const legendRow = (root: HTMLElement, name: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('.legend-row')].find((row) =>
      row.textContent?.includes(name),
    )!;

  it('compares the year with the year before', () => {
    const { root } = setup();
    const card = [...root.querySelectorAll('.stat')].find((stat) =>
      stat.textContent?.includes('Compared with 2025'),
    );

    // 57.00 this year against 80.00 last year is 29% less.
    expect(card?.textContent).toContain('-29%');
    expect(card?.textContent).toContain('80.00 in 2025');
    expect(card?.querySelector('.value.down')).not.toBeNull();
  });

  it('shows an increase in red', () => {
    const { root } = setup(thisYear, [expense('g', '2025-02-01', 1000, 'Housing')]);

    expect(root.querySelector('.value.up')?.textContent).toContain('+470%');
  });

  it('calls a change that rounds to 0% "about the same", without a colour', () => {
    // 57.00 against 56.80 is a 0.4% change.
    const { root } = setup(thisYear, [expense('h', '2025-05-01', 5680, 'Housing')]);

    expect(text(root, '.highlights')).toContain('about the same as in 2025');
    expect(root.querySelector('.value.up')).toBeNull();
    expect(root.querySelector('.value.down')).toBeNull();
  });

  it('skips the comparison when there is no earlier data', () => {
    const { root } = setup(thisYear, []);

    expect(root.textContent).not.toContain('Compared with');
    expect(root.querySelector('.highlights')?.textContent).not.toContain('than in');
  });

  it('writes highlights in plain words', () => {
    const { root } = setup();
    const highlights = text(root, '.highlights');

    expect(highlights).toContain('You spent 29% less than in 2025');
    expect(highlights).toContain('Housing was your biggest category: 70%');
    expect(highlights).toContain('March cost the most and June the least');
  });

  it('shows the biggest single expenses with their notes', () => {
    const { root } = setup();
    const items = [...root.querySelectorAll('.largest li')];

    expect(items).toHaveLength(4);
    expect(items[0].textContent).toContain('Housing');
    expect(items[0].textContent).toContain('note c');
    expect(items[0].textContent).toContain('40.00');
    expect(items[3].textContent).toContain('2.00');
  });

  it('builds the category-by-month table with totals that add up', () => {
    const { root } = setup();
    const rows = [...root.querySelectorAll('tbody tr')];

    expect(rows.map((row) => row.querySelector('th')?.textContent?.trim())).toEqual([
      'Housing',
      'Groceries',
      'Travel',
    ]);
    const housing = [...rows[0].querySelectorAll('td')].map((cell) => cell.textContent?.trim());
    // Twelve months, then the row total. Only March has spending.
    expect(housing).toEqual(['·', '·', '40', '·', '·', '·', '·', '·', '·', '·', '·', '·', '40']);

    const footer = [...root.querySelectorAll('tfoot td')].map((cell) => cell.textContent?.trim());
    expect(footer[0]).toBe('15');
    expect(footer[2]).toBe('40');
    expect(footer[12]).toBe('57');
  });

  it('limits the monthly bars to one category when its legend row is clicked, and back', () => {
    const { fixture, root } = setup();
    expect(columns(root)[2].getAttribute('aria-label')).toContain('March 2026: ILS ₪40.00');

    legendRow(root, 'Groceries').click();
    fixture.detectChanges();

    expect(text(root, '.focus-chip')).toContain('Groceries');
    expect(columns(root)[0].getAttribute('aria-label')).toContain(
      'January 2026, Groceries: ILS ₪10.00',
    );
    expect(columns(root)[2].getAttribute('aria-label')).toContain(
      'March 2026, Groceries: ILS ₪0.00',
    );
    expect(legendRow(root, 'Groceries').getAttribute('aria-pressed')).toBe('true');

    legendRow(root, 'Groceries').click();
    fixture.detectChanges();

    expect(root.querySelector('.focus-chip')).toBeNull();
    expect(columns(root)[2].getAttribute('aria-label')).toContain('March 2026: ILS ₪40.00');
  });

  it('also filters from the table and clears with the chip button', () => {
    const { fixture, root } = setup();

    (root.querySelectorAll('.row-button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text(root, '.focus-chip')).toContain('Travel');

    (root.querySelector('.focus-chip button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('.focus-chip')).toBeNull();
  });

  it('marks last year on each bar when asked to compare', () => {
    const { fixture, root } = setup();
    expect(root.querySelectorAll('.previous')).toHaveLength(0);

    const checkbox = root.querySelector('input[name="compare"]') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(root.querySelectorAll('.previous')).toHaveLength(12);
    expect(columns(root)[2].getAttribute('aria-label')).toContain('(2025: ILS ₪60.00)');
  });

  it('does not offer a comparison without earlier data', () => {
    const { root } = setup(thisYear, []);

    expect(root.querySelector('input[name="compare"]')).toBeNull();
  });

  it('downloads the year as a CSV file', async () => {
    const { root } = setup();
    let blob: Blob | undefined;
    let fileName = '';
    const create = vi.fn((value: Blob) => ((blob = value), 'blob:report'));
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download;
    });

    const button = [...root.querySelectorAll('button')].find((item) =>
      item.textContent?.includes('Download CSV'),
    )!;
    button.click();

    expect(fileName).toBe('expenses-2026.csv');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:report');
    const content = await blob!.text();
    expect(content).toContain('Date,Category,Place,Note,Amount,Currency');
    expect(content).toContain('2026-03-05,Housing,,note c,40.00,ILS');
    expect(content).not.toContain('2025-');

    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('prints the report', () => {
    const { root } = setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);

    [...root.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Print'))!
      .click();

    expect(print).toHaveBeenCalled();
    print.mockRestore();
  });

  it('switches off export and print for a year without expenses', () => {
    const { root } = setup([], [], 2027);
    const buttons = [...root.querySelectorAll('button')];

    expect(buttons.find((item) => item.textContent?.includes('Download CSV'))?.disabled).toBe(true);
    expect(buttons.find((item) => item.textContent?.includes('Print'))?.disabled).toBe(true);
    expect(root.textContent).toContain('No expenses recorded in 2027.');
    expect(root.querySelector('table')).toBeNull();
  });

  it('keeps categories apart by currency', () => {
    const { fixture, root } = setup([
      ...thisYear,
      expense('u', '2026-02-02', 900, 'Shopping', 'USD'),
    ]);

    const select = root.querySelector('select[name="currency"]') as HTMLSelectElement;
    select.value = 'USD';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(text(root, '.stat.main')).toContain('9.00');
    expect(root.querySelector('.compare')).toBeNull();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(1);
  });
});
