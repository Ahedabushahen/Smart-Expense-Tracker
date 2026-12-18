import { Expense } from '../../../expenses/models/expense';
import { ExpenseService } from '../../../expenses/services/expense-service';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { buildExcelExport } from '../../exports/services/excel-export';
import { monthFileName } from '../../exports/services/month-report';
import { buildPdfExport } from '../../exports/services/pdf-export';
import { ChatTool, defineTool } from './chat-tool';

type Exporter = (year: number, month: number, expenses: Expense[]) => Promise<Blob>;

/** The code that builds each file. Tests pass their own. */
export interface ReportExporters {
  excel: Exporter;
  pdf: Exporter;
}

const defaultExporters: ReportExporters = { excel: buildExcelExport, pdf: buildPdfExport };

/**
 * The tool that makes a file of one month's expenses.
 * The model never makes a file itself: it asks, and the app builds it in the browser with its own code.
 * The file is not uploaded anywhere. The result carries a temporary link that the chat turns into a
 * download button, and the link is released when the chat closes.
 */
export function createExportTools(
  expenses: ExpenseService,
  downloads: DownloadRegistry,
  exporters: ReportExporters = defaultExporters,
): ChatTool[] {
  return [
    defineTool(
      {
        name: 'export_report',
        description:
          'Creates a file with all the expenses of one month, as Excel or PDF, and gives the person a download button. Use it when they ask to export, download, or get their expenses as Excel or PDF. If expenseCount is 0, tell them that month has no expenses.',
        parameters: {
          type: 'object',
          properties: {
            format: { type: 'string', description: 'The file type: "excel" or "pdf".', enum: ['excel', 'pdf'] },
            year: { type: 'integer', description: 'The year, for example 2026.', minimum: 2000, maximum: 2100 },
            month: {
              type: 'integer',
              description: 'The month number from 1 (January) to 12 (December).',
              minimum: 1,
              maximum: 12,
            },
          },
          required: ['format', 'year', 'month'],
        },
      },
      async (args) => {
        const format = args['format'] as 'excel' | 'pdf';
        const year = args['year'] as number;
        const month = args['month'] as number;

        const monthExpenses = await expenses.expensesForMonth(year, month);
        let blob: Blob;
        try {
          blob = await exporters[format](year, month, monthExpenses);
        } catch {
          throw new Error('The file could not be created. Please try again.');
        }

        return {
          fileName: monthFileName(year, month, format === 'excel' ? 'xlsx' : 'pdf'),
          url: downloads.create(blob),
          expenseCount: monthExpenses.length,
        };
      },
    ),
  ];
}
