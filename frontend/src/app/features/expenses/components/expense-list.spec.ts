import { TestBed } from '@angular/core/testing';
import { Expense } from '../models/expense';
import { ExpenseList } from './expense-list';

describe('ExpenseList', () => {
  const marchExpenses: Expense[] = [
    {
      id: 'exp-1',
      amountMinor: 1250,
      currency: 'ILS',
      category: 'Food',
      place: '',
      note: '',
      spentOn: '2026-03-05',
    },
    {
      id: 'exp-2',
      amountMinor: 800,
      currency: 'ILS',
      category: 'Transport',
      place: '',
      note: '',
      spentOn: '2026-03-12',
    },
    {
      id: 'exp-3',
      amountMinor: 500,
      currency: 'USD',
      category: 'Food',
      place: '',
      note: '',
      spentOn: '2026-03-20',
    },
  ];

  function setup(expenses: Expense[]) {
    const fixture = TestBed.createComponent(ExpenseList);
    fixture.componentRef.setInput('expenses', expenses);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseList],
    }).compileComponents();
  });

  it('shows the three March expenses', () => {
    const compiled = setup(marchExpenses);
    const text = compiled.textContent ?? '';

    expect(compiled.querySelectorAll('li')).toHaveLength(3);
    expect(text).toContain('2026-03-05');
    expect(text).toContain('Food');
    expect(text).toContain('Transport');
    expect(text).toContain('12.50');
    expect(text).toContain('8.00');
    expect(text).toContain('5.00');
  });

  it('shows an empty message when there are no expenses', () => {
    const compiled = setup([]);
    expect(compiled.textContent).toContain('No expenses for this month.');
  });
  it('shows the place, category, date and amount of each expense, without a letter badge', () => {
    const compiled = setup([
      { id: 'a', amountMinor: 15700, currency: 'ILS', category: 'Groceries', place: 'Shufersal', note: '', spentOn: '2026-03-05' },
    ]);
    const row = compiled.querySelector('li')!;

    expect(row.querySelector('.place')?.textContent).toContain('Shufersal');
    expect(row.querySelector('.chip')?.textContent).toContain('Groceries');
    expect(row.querySelector('.date')?.textContent).toContain('2026-03-05');
    expect(row.querySelector('.amount')?.textContent).toContain('157.00');
    expect(row.querySelector('.avatar')).toBeNull();
  });

  describe('edit and delete', () => {
    function setupWithOutputs(expenses: Expense[]) {
      const fixture = TestBed.createComponent(ExpenseList);
      fixture.componentRef.setInput('expenses', expenses);
      const edited: Expense[] = [];
      const removed: Expense[] = [];
      fixture.componentInstance.edit.subscribe((expense) => edited.push(expense));
      fixture.componentInstance.remove.subscribe((expense) => removed.push(expense));
      fixture.detectChanges();
      return { fixture, compiled: fixture.nativeElement as HTMLElement, edited, removed };
    }

    function button(compiled: HTMLElement, row: number, label: string): HTMLButtonElement {
      const rows = compiled.querySelectorAll('li');
      return [...rows[row]!.querySelectorAll('button')].find((candidate) =>
        candidate.textContent?.includes(label),
      ) as HTMLButtonElement;
    }

    it('shows Edit and Delete on every row', () => {
      const { compiled } = setupWithOutputs(marchExpenses);

      expect(compiled.querySelectorAll('li')).toHaveLength(3);
      for (let row = 0; row < 3; row++) {
        expect(button(compiled, row, 'Edit')).toBeTruthy();
        expect(button(compiled, row, 'Delete')).toBeTruthy();
      }
    });

    it('moves keyboard focus to "Keep it" when asking to delete, and back to Delete when kept', async () => {
      const { fixture, compiled } = setupWithOutputs(marchExpenses);
      document.body.appendChild(compiled);

      button(compiled, 1, 'Delete').click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement?.textContent).toContain('Keep it');

      button(compiled, 1, 'Keep it').click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(button(compiled, 1, 'Delete'));

      compiled.remove();
    });

    it('emits the expense of the row whose Edit was pressed', () => {
      const { compiled, edited } = setupWithOutputs(marchExpenses);

      button(compiled, 1, 'Edit').click();

      expect(edited).toEqual([marchExpenses[1]]);
    });

    it('asks before deleting and does not delete on the first press', () => {
      const { fixture, compiled, removed } = setupWithOutputs(marchExpenses);

      button(compiled, 0, 'Delete').click();
      fixture.detectChanges();

      expect(compiled.textContent).toContain('Delete this expense?');
      expect(removed).toEqual([]);
    });

    it('deletes only after the person confirms', () => {
      const { fixture, compiled, removed } = setupWithOutputs(marchExpenses);

      button(compiled, 2, 'Delete').click();
      fixture.detectChanges();
      button(compiled, 2, 'Yes, delete').click();
      fixture.detectChanges();

      expect(removed).toEqual([marchExpenses[2]]);
      expect(compiled.textContent).not.toContain('Delete this expense?');
    });

    it('keeps the expense when the person backs out', () => {
      const { fixture, compiled, removed } = setupWithOutputs(marchExpenses);

      button(compiled, 0, 'Delete').click();
      fixture.detectChanges();
      button(compiled, 0, 'Keep it').click();
      fixture.detectChanges();

      expect(removed).toEqual([]);
      expect(compiled.textContent).not.toContain('Delete this expense?');
      expect(button(compiled, 0, 'Delete')).toBeTruthy();
    });

    it('asks about only one row at a time', () => {
      const { fixture, compiled } = setupWithOutputs(marchExpenses);

      button(compiled, 0, 'Delete').click();
      fixture.detectChanges();
      button(compiled, 1, 'Delete').click();
      fixture.detectChanges();

      expect(compiled.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
    });

    it('highlights the row that is being edited', () => {
      const { fixture, compiled } = setupWithOutputs(marchExpenses);

      fixture.componentRef.setInput('editingId', 'exp-2');
      fixture.detectChanges();

      const rows = [...compiled.querySelectorAll('li')];
      expect(rows.map((row) => row.classList.contains('editing'))).toEqual([false, true, false]);
    });
  });
});
