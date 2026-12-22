import { ChatChart, ChatChartBar } from './chat-message';

const maxBars = 12;
const chartKinds = new Set(['line', 'pie', 'bar']);
export const chartPalette = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#a855f7', '#94a3b8'];

export interface PieSlice {
  label: string;
  amount: string;
  color: string;
  share: number;
  start: number;
  end: number;
}

export interface LinePoint {
  label: string;
  amount: string;
  x: number;
  y: number;
}

/** Turns unknown tool data into graphs the chat can draw. Bad shapes are dropped. */
export function chartsFromUnknown(value: unknown): ChatChart[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    const chart = readChart(item);
    return chart ? [chart] : [];
  });
}

/** How wide a bar should be, as a percent of the largest bar in that graph. */
export function barPercent(bar: ChatChartBar, chart: ChatChart): number {
  const max = Math.max(0, ...chart.bars.map((item) => item.amountMinor));
  if (max <= 0) {
    return 0;
  }

  return Math.max(4, Math.round((bar.amountMinor / max) * 100));
}

export function pieSlices(chart: ChatChart): PieSlice[] {
  const total = chart.bars.reduce((sum, bar) => sum + bar.amountMinor, 0);
  let cursor = 0;

  return chart.bars.map((bar, index) => {
    const share = total > 0 ? bar.amountMinor / total : 0;
    const start = cursor;
    cursor += share * 100;
    return {
      label: bar.label,
      amount: bar.amount,
      color: chartPalette[index % chartPalette.length],
      share,
      start,
      end: cursor,
    };
  });
}

export function pieBackground(chart: ChatChart): string {
  const slices = pieSlices(chart);
  if (slices.every((slice) => slice.share === 0)) {
    return '#e5e7eb';
  }

  return `conic-gradient(${slices.map((slice) => `${slice.color} ${slice.start}% ${slice.end}%`).join(', ')})`;
}

export function linePoints(chart: ChatChart): LinePoint[] {
  const width = 320;
  const height = 120;
  const padX = 18;
  const padY = 14;
  const max = Math.max(1, ...chart.bars.map((bar) => bar.amountMinor));
  const last = Math.max(1, chart.bars.length - 1);

  return chart.bars.map((bar, index) => ({
    label: bar.label,
    amount: bar.amount,
    x: padX + (index / last) * (width - padX * 2),
    y: padY + (1 - bar.amountMinor / max) * (height - padY * 2),
  }));
}

export function linePath(chart: ChatChart): string {
  return linePoints(chart)
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
}

function readChart(value: unknown): ChatChart | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const data = value as { [key: string]: unknown };
  if (typeof data['title'] !== 'string' || data['title'].trim() === '') {
    return null;
  }

  if (data['currency'] !== 'ILS' && data['currency'] !== 'USD') {
    return null;
  }

  const kind = data['kind'] === undefined ? 'bar' : data['kind'];
  if (typeof kind !== 'string' || !chartKinds.has(kind)) {
    return null;
  }

  if (!Array.isArray(data['bars'])) {
    return null;
  }

  const bars = data['bars'].flatMap((bar) => {
    const item = readBar(bar);
    return item ? [item] : [];
  });

  const minimum = kind === 'pie' ? 1 : 2;
  if (bars.length < minimum) {
    return null;
  }

  return {
    title: data['title'].trim().slice(0, 80),
    currency: data['currency'],
    kind: kind as ChatChart['kind'],
    bars: bars.slice(0, maxBars),
  };
}

function readBar(value: unknown): ChatChartBar | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const data = value as { [key: string]: unknown };
  if (typeof data['label'] !== 'string' || data['label'].trim() === '') {
    return null;
  }

  if (typeof data['amount'] !== 'string' || typeof data['amountMinor'] !== 'number' || !Number.isFinite(data['amountMinor'])) {
    return null;
  }

  return {
    label: data['label'].trim().slice(0, 80),
    amount: data['amount'],
    amountMinor: Math.max(0, Math.round(data['amountMinor'])),
  };
}
