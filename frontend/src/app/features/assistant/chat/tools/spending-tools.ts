import { ExpenseService } from '../../../expenses/services/expense-service';
import { toDecimalString } from '../../../../shared/decimal-amount';
import { ChatTool, JsonValue, defineTool } from './chat-tool';
import { ParameterSchema, ToolArgumentError } from './tool-arguments';

const yearProperty = { type: 'integer', description: 'The year, for example 2026.', minimum: 2000, maximum: 2100 } as const;
const monthProperty = { type: 'integer', description: 'The month number from 1 (January) to 12 (December).', minimum: 1, maximum: 12 } as const;

/**
 * The tools that read the person's spending. They go through the expense service, so they use the same
 * sign-in and Firestore rules as the rest of the app, and they return numbers computed by code.
 * Amounts are decimal text ("20.50") and each currency stays on its own row.
 */
export function createSpendingTools(expenses: ExpenseService, now: () => Date = () => new Date()): ChatTool[] {
  const noArguments: ParameterSchema = { type: 'object', properties: {} };

  return [
    defineTool(
      {
        name: 'list_categories',
        description:
          'Lists the spending categories this person has used. Call it first to match a word like "gasoline" or "coffee" to one of their categories.',
        parameters: noArguments,
      },
      async () => ({ categories: await expenses.categoriesUsed() }),
    ),

    defineTool(
      {
        name: 'list_places',
        description:
          'Lists the shop or seller names (places) this person has saved on expenses. Call it first when they ask about spending at a store, station, or brand, so you can match their wording to a saved place.',
        parameters: noArguments,
      },
      async () => ({ places: await expenses.placesUsed() }),
    ),

    defineTool(
      {
        name: 'get_category_total',
        description:
          'Gets how much the person spent on one category in one month, per currency. Use it for questions like "how much did I spend on gasoline this month?". An empty category means all categories.',
        parameters: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              description: 'The exact category name, from list_categories. Empty for all categories.',
              maxLength: 80,
            },
            year: yearProperty,
            month: monthProperty,
          },
          required: ['year', 'month'],
        },
      },
      async (args) => {
        const year = args['year'] as number;
        const month = args['month'] as number;
        const category = typeof args['category'] === 'string' ? args['category'].trim() : '';
        const totals = await expenses.totalsForCategory(year, month, category);

        return {
          category,
          year,
          month,
          totals: totals.map((total) => ({ currency: total.currency, amount: toDecimalString(total.amountMinor) })),
        };
      },
    ),

    defineTool(
      {
        name: 'get_place_total',
        description:
          'Gets how much the person spent at one shop or seller in one month, with each matching expense listed. Use it for questions like "how much did I spend at SuperPharm this month?" or Hebrew "כמה קניתי אצל … החודש". Prefer this over search_documents for money totals by place. A short place name may match a longer saved name.',
        parameters: {
          type: 'object',
          properties: {
            place: {
              type: 'string',
              description: 'The shop or seller name, ideally from list_places. Partial names are allowed.',
              maxLength: 120,
            },
            year: yearProperty,
            month: monthProperty,
          },
          required: ['place', 'year', 'month'],
        },
      },
      async (args) => {
        const year = args['year'] as number;
        const month = args['month'] as number;
        const place = typeof args['place'] === 'string' ? args['place'].trim() : '';
        if (place === '') {
          throw new ToolArgumentError('Place is required.');
        }

        const matched = await expenses.expensesForPlace(year, month, place);
        const totals = await expenses.totalsForPlace(year, month, place);
        const places = [
          ...new Set(
            matched
              .map((expense) => expense.place.trim() || expense.note.trim())
              .filter(Boolean),
          ),
        ];

        return {
          place,
          matchedPlaces: places,
          year,
          month,
          count: matched.length,
          totals: totals.map((total) => ({ currency: total.currency, amount: toDecimalString(total.amountMinor) })),
          expenses: matched.map((expense) => ({
            spentOn: expense.spentOn,
            place: expense.place.trim() || expense.note.trim(),
            category: expense.category,
            currency: expense.currency,
            amount: toDecimalString(expense.amountMinor),
          })),
        };
      },
    ),

    defineTool(
      {
        name: 'get_month_summary',
        description:
          'Gets where one month\'s money went: the total and the number of expenses per category and currency, largest first. Use it for "where did my money go?" or "what was my biggest expense?".',
        parameters: { type: 'object', properties: { year: yearProperty, month: monthProperty }, required: ['year', 'month'] },
      },
      async (args) => {
        const year = args['year'] as number;
        const month = args['month'] as number;

        return { year, month, rows: toRows(await expenses.summaryForMonth(year, month)) };
      },
    ),

    defineTool(
      {
        name: 'get_spending_history',
        description:
          'Gets category totals for the last few months, oldest first. Use it to find trends and to build a budget plan. It never includes notes or single expenses.',
        parameters: {
          type: 'object',
          properties: {
            months: { type: 'integer', description: 'How many months, 1 to 12. Defaults to 3.', minimum: 1 },
            endYear: { ...yearProperty, description: 'The last year to include. Defaults to the current year.' },
            endMonth: { ...monthProperty, description: 'The last month to include. Defaults to the current month.' },
          },
        },
      },
      async (args) => {
        const current = now();
        const endYear = (args['endYear'] as number | undefined) ?? current.getFullYear();
        const endMonth = (args['endMonth'] as number | undefined) ?? current.getMonth() + 1;
        if ((args['endYear'] === undefined) !== (args['endMonth'] === undefined)) {
          throw new ToolArgumentError('Give both endYear and endMonth, or neither.');
        }

        const history = await expenses.historyForMonths(endYear, endMonth, (args['months'] as number | undefined) ?? 3);

        return {
          months: history.map((month) => ({ year: month.year, month: month.month, rows: toRows(month.rows) })),
        };
      },
    ),

    defineTool(
      {
        name: 'compare_spending',
        description:
          'Compares spending and returns the numbers for a graph. Use mode "months" for a line graph of this month versus last month or a short trend, mode "share" for a pie chart of categories in one month, mode "categories" for two categories, and mode "places" for two shops. Call list_categories or list_places first when a name must match. Never add different currencies.',
        parameters: {
          type: 'object',
          properties: {
            mode: {
              type: 'string',
              description: 'What to compare: months, share, categories, or places.',
              enum: ['months', 'share', 'categories', 'places'],
            },
            year: yearProperty,
            month: monthProperty,
            months: { type: 'integer', description: 'For mode months: how many months, 2 to 12. Defaults to 2.', minimum: 2, maximum: 12 },
            left: { type: 'string', description: 'First category or place name.', maxLength: 80 },
            right: { type: 'string', description: 'Second category or place name.', maxLength: 80 },
            category: { type: 'string', description: 'Optional category filter when comparing months.', maxLength: 80 },
            place: { type: 'string', description: 'Optional place filter when comparing months.', maxLength: 80 },
          },
          required: ['mode'],
        },
      },
      async (args) => compareSpending(expenses, now, args),
    ),
  ];
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function compareSpending(
  expenses: ExpenseService,
  now: () => Date,
  args: Record<string, unknown>,
): Promise<JsonValue> {
  const mode = args['mode'] as 'months' | 'share' | 'categories' | 'places';
  const current = now();
  const year = (args['year'] as number | undefined) ?? current.getFullYear();
  const month = (args['month'] as number | undefined) ?? current.getMonth() + 1;
  const category = typeof args['category'] === 'string' ? args['category'].trim() : '';
  const place = typeof args['place'] === 'string' ? args['place'].trim() : '';

  if (category !== '' && place !== '') {
    throw new ToolArgumentError('Compare by category or by place, not both.');
  }

  if (mode === 'months') {
    const count = Math.min(Math.max((args['months'] as number | undefined) ?? 2, 2), 12);
    const historyMonths = monthWindow(year, month, count);
    const points: { label: string; totals: { currency: string; amountMinor: number }[] }[] = [];

    for (const item of historyMonths) {
      const totals = place
        ? await expenses.totalsForPlace(item.year, item.month, place)
        : await expenses.totalsForCategory(item.year, item.month, category);
      points.push({ label: monthLabel(item.year, item.month), totals });
    }

    const title = place
      ? `${place} by month`
      : category
        ? `${category} by month`
        : 'Spending by month';
    return comparisonResult(mode, title, points, 'line');
  }

  if (mode === 'share') {
    const rows = await expenses.summaryForMonth(year, month);
    const byCurrency = new Map<string, { label: string; totals: { currency: string; amountMinor: number }[] }[]>();

    for (const row of rows) {
      const points = byCurrency.get(row.currency) ?? [];
      points.push({
        label: row.category,
        totals: [{ currency: row.currency, amountMinor: row.amountMinor }],
      });
      byCurrency.set(row.currency, points);
    }

    const title = `Spending share · ${monthLabel(year, month)}`;
    const charts = [...byCurrency.entries()].map(([currency, points]) => ({
      title,
      currency,
      kind: 'pie' as const,
      bars: points.slice(0, 8).map((point) => {
        const amountMinor = point.totals[0]?.amountMinor ?? 0;
        return { label: point.label, amount: toDecimalString(amountMinor), amountMinor };
      }),
    }));

    return {
      mode,
      title,
      charts,
      rows: rows.map((row) => ({
        label: row.category,
        totals: [{ currency: row.currency, amount: toDecimalString(row.amountMinor) }],
      })),
    };
  }

  const left = typeof args['left'] === 'string' ? args['left'].trim() : '';
  const right = typeof args['right'] === 'string' ? args['right'].trim() : '';
  if (left === '' || right === '') {
    throw new ToolArgumentError('Give both left and right names to compare.');
  }

  if (mode === 'categories') {
    return comparisonResult(mode, `${left} vs ${right}`, [
      { label: left, totals: await expenses.totalsForCategory(year, month, left) },
      { label: right, totals: await expenses.totalsForCategory(year, month, right) },
    ], 'pie');
  }

  return comparisonResult(mode, `${left} vs ${right}`, [
    { label: left, totals: await expenses.totalsForPlace(year, month, left) },
    { label: right, totals: await expenses.totalsForPlace(year, month, right) },
  ], 'pie');
}

function comparisonResult(
  mode: string,
  title: string,
  points: { label: string; totals: { currency: string; amountMinor: number }[] }[],
  kind: 'line' | 'pie' | 'bar',
): JsonValue {
  const currencies = [...new Set(points.flatMap((point) => point.totals.map((total) => total.currency)))].sort();
  const charts = currencies.map((currency) => ({
    title,
    currency,
    kind,
    bars: points.map((point) => {
      const amountMinor = point.totals.find((total) => total.currency === currency)?.amountMinor ?? 0;
      return { label: point.label, amount: toDecimalString(amountMinor), amountMinor };
    }),
  }));

  return {
    mode,
    title,
    charts,
    rows: points.map((point) => ({
      label: point.label,
      totals: point.totals.map((total) => ({ currency: total.currency, amount: toDecimalString(total.amountMinor) })),
    })),
  };
}

function monthWindow(endYear: number, endMonth: number, count: number): { year: number; month: number }[] {
  const months: { year: number; month: number }[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const index = endYear * 12 + (endMonth - 1) - back;
    months.push({ year: Math.floor(index / 12), month: (index % 12) + 1 });
  }
  return months;
}

function monthLabel(year: number, month: number): string {
  return `${monthNames[month - 1] ?? month} ${year}`;
}

function toRows(rows: { category: string; currency: string; amountMinor: number; count: number }[]): JsonValue[] {
  return rows.map((row) => ({
    category: row.category,
    currency: row.currency,
    amount: toDecimalString(row.amountMinor),
    count: row.count,
  }));
}
