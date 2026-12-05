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
      note: '',
      spentOn: '2026-03-05',
    },
    {
      id: 'exp-2',
      amountMinor: 800,
      currency: 'ILS',
      category: 'Transport',
      note: '',
      spentOn: '2026-03-12',
    },
    {
      id: 'exp-3',
      amountMinor: 500,
      currency: 'USD',
      category: 'Food',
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
});
