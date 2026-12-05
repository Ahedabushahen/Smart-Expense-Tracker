import { TestBed } from '@angular/core/testing';
import { CurrencyTotal } from '../services/expense-service';
import { ExpenseTotals } from './expense-totals';

describe('ExpenseTotals', () => {
  function setup(totals: CurrencyTotal[]) {
    const fixture = TestBed.createComponent(ExpenseTotals);
    fixture.componentRef.setInput('totals', totals);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseTotals],
    }).compileComponents();
  });

  it('shows March totals as separate ILS and USD lines', () => {
    const compiled = setup([
      { currency: 'ILS', amountMinor: 2050 },
      { currency: 'USD', amountMinor: 500 },
    ]);
    const lines = [...compiled.querySelectorAll('li')].map((line) => line.textContent ?? '');

    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('ILS');
    expect(lines[0]).toContain('20.50');
    expect(lines[1]).toContain('USD');
    expect(lines[1]).toContain('5.00');
    expect(lines[0]).not.toContain('5.00');
  });

  it('shows an empty message when there are no totals', () => {
    const compiled = setup([]);
    expect(compiled.textContent).toContain('No totals for this month.');
  });
});
