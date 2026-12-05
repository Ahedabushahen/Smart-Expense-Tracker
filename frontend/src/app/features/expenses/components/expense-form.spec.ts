import { TestBed } from '@angular/core/testing';
import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';
import { ExpenseService } from '../services/expense-service';
import { ExpenseForm } from './expense-form';

const emptyRepository: ExpenseRepository = {
  list: () => Promise.resolve([]),
  add: (expense) => Promise.resolve(expense),
};

describe('ExpenseForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseForm],
      providers: [
        {
          provide: ExpenseService,
          useFactory: () => new ExpenseService(emptyRepository),
        },
      ],
    }).compileComponents();
  });

  function setup() {
    const fixture = TestBed.createComponent(ExpenseForm);
    const emitted: Expense[] = [];
    fixture.componentInstance.added.subscribe((expense) => emitted.push(expense));
    fixture.detectChanges();
    return { fixture, emitted };
  }

  function setField(compiled: HTMLElement, name: string, value: string): void {
    const field = compiled.querySelector(`[name="${name}"]`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  it('emits 12.50 ILS as 1250 minor units', () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;

    setField(compiled, 'amount', '12.50');
    setField(compiled, 'category', 'Food');
    setField(compiled, 'spentOn', '2026-03-15');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.amountMinor).toBe(1250);
    expect(emitted[0]?.currency).toBe('ILS');
  });

  it('rejects zero, a blank category, and an invalid date without emitting', () => {
    const { fixture, emitted } = setup();
    const compiled = fixture.nativeElement as HTMLElement;
    const currencies = [...compiled.querySelectorAll('option')].map((option) => option.textContent);

    setField(compiled, 'amount', '0');
    setField(compiled, 'category', ' ');
    setField(compiled, 'spentOn', '2026-02-31');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(compiled.textContent).toContain('Amount must be a positive whole number of minor units.');
    expect(compiled.textContent).toContain('Category is required.');
    expect(compiled.textContent).toContain('Spent on must be a real date in YYYY-MM-DD form.');
    expect(currencies).toEqual(['ILS', 'USD']);
  });
});