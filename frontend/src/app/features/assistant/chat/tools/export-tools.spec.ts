import { describe, expect, it, vi } from 'vitest';
import { Expense } from '../../../expenses/models/expense';
import { ExpenseService } from '../../../expenses/services/expense-service';
import { DownloadRegistry } from '../../exports/services/download-registry';
import { ChatToolRegistry } from './chat-tool';
import { createExportTools, ReportExporters } from './export-tools';

const march: Expense[] = [
  { id: '1', amountMinor: 2050, currency: 'ILS', category: 'Fuel', place: '', note: '', spentOn: '2026-03-05' },
  { id: '2', amountMinor: 1000, currency: 'ILS', category: 'Food', place: '', note: '', spentOn: '2026-03-06' },
];
const february: Expense = { id: '3', amountMinor: 500, currency: 'ILS', category: 'Food', place: '', note: '', spentOn: '2026-02-06' };

function setup(overrides: Partial<ReportExporters> = {}) {
  let counter = 0;
  const downloads = new DownloadRegistry({
    createObjectURL: () => `blob:test/${(counter += 1)}`,
    revokeObjectURL: () => undefined,
  });
  const service = new ExpenseService({
    list: () => Promise.resolve([...march, february]),
    add: (added) => Promise.resolve(added),
    update: (updated) => Promise.resolve(updated),
    remove: () => Promise.resolve(),
  });
  const exporters: ReportExporters = {
    excel: vi.fn(() => Promise.resolve(new Blob(['excel']))),
    pdf: vi.fn(() => Promise.resolve(new Blob(['pdf']))),
    ...overrides,
  };

  return { tools: new ChatToolRegistry(createExportTools(service, downloads, exporters)), downloads, exporters };
}

describe('export_report', () => {
  it('builds an Excel file of the month and returns its name, link, and count', async () => {
    const { tools, downloads, exporters } = setup();

    const outcome = await tools.run('export_report', { format: 'excel', year: 2026, month: 3 });

    expect(outcome).toEqual({
      ok: true,
      result: { fileName: 'expenses-2026-03.xlsx', url: 'blob:test/1', expenseCount: 2 },
    });
    expect(exporters.excel).toHaveBeenCalledWith(2026, 3, expect.arrayContaining(march));
    expect(vi.mocked(exporters.excel).mock.calls[0][2]).toHaveLength(2);
    expect(exporters.pdf).not.toHaveBeenCalled();
    expect(downloads.owns('blob:test/1')).toBe(true);
  });

  it('builds a PDF of the month', async () => {
    const { tools, exporters } = setup();

    const outcome = await tools.run('export_report', { format: 'pdf', year: 2026, month: 2 });

    expect(outcome).toEqual({
      ok: true,
      result: { fileName: 'expenses-2026-02.pdf', url: 'blob:test/1', expenseCount: 1 },
    });
    expect(exporters.pdf).toHaveBeenCalledWith(2026, 2, [february]);
    expect(exporters.excel).not.toHaveBeenCalled();
  });

  it('still returns a file for a month with no expenses, and says the count is zero', async () => {
    const { tools } = setup();

    expect(await tools.run('export_report', { format: 'excel', year: 2026, month: 1 })).toEqual({
      ok: true,
      result: { fileName: 'expenses-2026-01.xlsx', url: 'blob:test/1', expenseCount: 0 },
    });
  });

  it('returns a clear error for a format that does not exist', async () => {
    const { tools, exporters } = setup();

    const outcome = await tools.run('export_report', { format: 'word', year: 2026, month: 3 });

    expect(outcome).toEqual({ ok: false, error: expect.stringContaining('one of: excel, pdf') });
    expect(exporters.excel).not.toHaveBeenCalled();
  });

  it('returns a clear error for a month that does not exist', async () => {
    const { tools } = setup();

    const outcome = await tools.run('export_report', { format: 'pdf', year: 2026, month: 13 });

    expect(outcome.ok).toBe(false);
  });

  it('returns a clear error when a field is missing or unknown', async () => {
    const { tools } = setup();

    expect((await tools.run('export_report', { format: 'pdf', year: 2026 })).ok).toBe(false);
    expect((await tools.run('export_report', { format: 'pdf', year: 2026, month: 3, userId: 'someone' })).ok).toBe(false);
  });

  it('hides the details when the file cannot be built', async () => {
    const { tools, downloads } = setup({ pdf: () => Promise.reject(new Error('secret internal detail')) });

    const outcome = await tools.run('export_report', { format: 'pdf', year: 2026, month: 3 });

    expect(outcome).toEqual({ ok: false, error: 'The file could not be created. Please try again.' });
    expect(downloads.owns('blob:test/1')).toBe(false);
  });

  it('never uploads the file anywhere', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { tools } = setup();

    await tools.run('export_report', { format: 'excel', year: 2026, month: 3 });

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
