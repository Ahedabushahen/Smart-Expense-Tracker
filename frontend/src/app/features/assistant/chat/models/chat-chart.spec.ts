import { barPercent, chartsFromUnknown, linePath, pieSlices } from './chat-chart';

const monthChart = {
  title: 'Spending by month',
  currency: 'ILS',
  kind: 'line' as const,
  bars: [
    { label: 'Feb', amount: '30.00', amountMinor: 3000 },
    { label: 'Mar', amount: '90.00', amountMinor: 9000 },
  ],
};

describe('chartsFromUnknown', () => {
  it('keeps a well-formed comparison graph', () => {
    expect(chartsFromUnknown([monthChart])).toEqual([monthChart]);
  });

  it('drops graphs with one line point, a bad currency, or invented shapes', () => {
    expect(chartsFromUnknown([{ title: 'x', currency: 'ILS', kind: 'line', bars: [{ label: 'A', amount: '1.00', amountMinor: 100 }] }])).toEqual([]);
    expect(
      chartsFromUnknown([
        {
          title: 'x',
          currency: 'EUR',
          bars: [
            { label: 'A', amount: '1.00', amountMinor: 100 },
            { label: 'B', amount: '2.00', amountMinor: 200 },
          ],
        },
      ]),
    ).toEqual([]);
    expect(chartsFromUnknown('nope')).toEqual([]);
  });
});

describe('barPercent', () => {
  it('scales bars against the largest amount', () => {
    expect(barPercent(monthChart.bars[1], monthChart)).toBe(100);
    expect(barPercent(monthChart.bars[0], monthChart)).toBe(33);
  });
});

describe('pie and line helpers', () => {
  it('turns amounts into pie shares that add up', () => {
    const slices = pieSlices({ ...monthChart, kind: 'pie' });

    expect(slices.map((slice) => Math.round(slice.share * 100))).toEqual([25, 75]);
    expect(slices[1].end).toBe(100);
  });

  it('draws a line path through every month', () => {
    expect(linePath(monthChart).startsWith('M')).toBe(true);
    expect(linePath(monthChart).includes('L')).toBe(true);
  });
});
