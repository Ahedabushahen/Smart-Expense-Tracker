import { TestBed } from '@angular/core/testing';
import { ChatChart } from '../models/chat-message';
import { ChatChartView } from './chat-chart';

describe('ChatChartView', () => {
  function render(chart: ChatChart): HTMLElement {
    const fixture = TestBed.createComponent(ChatChartView);
    fixture.componentRef.setInput('chart', chart);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws a line graph with one point per month', () => {
    const element = render({
      title: 'Spending by month',
      currency: 'ILS',
      kind: 'line',
      bars: [
        { label: 'Feb 2026', amount: '30.00', amountMinor: 3000 },
        { label: 'Mar 2026', amount: '90.00', amountMinor: 9000 },
      ],
    });

    expect(element.querySelectorAll('.line-dot')).toHaveLength(2);
    expect(element.querySelector('.line-stroke')?.getAttribute('d')).toContain('L');
  });

  it('draws a pie chart with a legend share', () => {
    const element = render({
      title: 'Spending share',
      currency: 'USD',
      kind: 'pie',
      bars: [
        { label: 'Food', amount: '10.00', amountMinor: 1000 },
        { label: 'Rent', amount: '30.00', amountMinor: 3000 },
      ],
    });

    expect(element.querySelector('.pie')).not.toBeNull();
    expect([...element.querySelectorAll('.share')].map((item) => item.textContent)).toEqual(['25%', '75%']);
  });
});
