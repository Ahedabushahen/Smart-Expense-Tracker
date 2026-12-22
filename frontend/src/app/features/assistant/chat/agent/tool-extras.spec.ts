import { extrasFromToolResult, resultForModel } from './tool-extras';

const charts = [
  {
    title: 'Spending by month',
    currency: 'ILS',
    kind: 'line',
    bars: [
      { label: 'Feb 2026', amount: '30.00', amountMinor: 3000 },
      { label: 'Mar 2026', amount: '80.00', amountMinor: 8000 },
    ],
  },
];

describe('compare_spending extras', () => {
  it('takes graphs only from the compare tool result', () => {
    expect(extrasFromToolResult('compare_spending', { charts, rows: [] })).toEqual({ charts });
    expect(extrasFromToolResult('get_month_summary', { charts })).toEqual({});
  });

  it('hides the graph payload from the model and says the app draws it', () => {
    const forModel = resultForModel('compare_spending', { title: 'Spending by month', charts, rows: [] }) as {
      charts?: unknown;
      status?: string;
    };

    expect(forModel.charts).toBeUndefined();
    expect(forModel.status).toContain('comparison graph');
  });
});
