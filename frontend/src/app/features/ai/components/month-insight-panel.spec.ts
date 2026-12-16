import { TestBed } from '@angular/core/testing';
import { MonthInsight } from '../models/month-insight';
import { MonthInsightPanel } from './month-insight-panel';

const insight: MonthInsight = {
  year: 2026,
  month: 3,
  headline: 'Food led your spending in March 2026',
  summary: 'You recorded 2 expenses.',
  topCategory: 'Food',
  source: 'rules',
};

describe('MonthInsightPanel', () => {
  function render(inputs: { insight: MonthInsight | null; error: string | null }) {
    const fixture = TestBed.createComponent(MonthInsightPanel);
    fixture.componentRef.setInput('insight', inputs.insight);
    fixture.componentRef.setInput('error', inputs.error);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the headline, summary, and top category', () => {
    const compiled = render({ insight, error: null });

    expect(compiled.textContent).toContain('Food led your spending');
    expect(compiled.textContent).toContain('You recorded 2 expenses.');
    expect(compiled.textContent).toContain('Top category: Food');
  });

  it('shows the empty insight text without a top category', () => {
    const compiled = render({
      insight: {
        ...insight,
        headline: 'Nothing to review for March 2026',
        summary: 'You have no expenses this month.',
        topCategory: '',
      },
      error: null,
    });

    expect(compiled.textContent).toContain('You have no expenses this month.');
    expect(compiled.textContent).not.toContain('Top category');
  });

  it('shows a short error instead of the insight when it failed', () => {
    const compiled = render({ insight: null, error: 'The month insight could not be created.' });

    expect(compiled.textContent).toContain('could not be created');
  });
});
