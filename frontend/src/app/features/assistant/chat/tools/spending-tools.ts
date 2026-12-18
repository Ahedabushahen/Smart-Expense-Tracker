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
  ];
}

function toRows(rows: { category: string; currency: string; amountMinor: number; count: number }[]): JsonValue[] {
  return rows.map((row) => ({
    category: row.category,
    currency: row.currency,
    amount: toDecimalString(row.amountMinor),
    count: row.count,
  }));
}
