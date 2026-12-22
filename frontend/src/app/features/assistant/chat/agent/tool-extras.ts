import { chartsFromUnknown } from '../models/chat-chart';
import { ChatChart } from '../models/chat-message';
import { JsonValue } from '../tools/chat-tool';

/** Things a tool result adds to the final chat message, besides the model's words. */
export interface ToolExtras {
  attachment?: { name: string; url: string };
  sources?: { label: string; expenseId: string }[];
  charts?: ChatChart[];
}

/**
 * Reads the parts of a tool result that become a download button or source labels.
 * They come from what the app's own tools returned, never from text the model wrote.
 */
export function extrasFromToolResult(toolName: string, result: JsonValue): ToolExtras {
  const data = result as { [key: string]: JsonValue };

  if (toolName === 'export_report' && typeof data['fileName'] === 'string' && typeof data['url'] === 'string') {
    return { attachment: { name: data['fileName'], url: data['url'] } };
  }

  if (toolName === 'search_documents' && Array.isArray(data['snippets'])) {
    const sources = (data['snippets'] as JsonValue[]).flatMap((snippet) => {
      const item = snippet as { [key: string]: JsonValue };
      return typeof item['sourceLabel'] === 'string'
        ? [{ label: item['sourceLabel'], expenseId: typeof item['expenseId'] === 'string' ? item['expenseId'] : '' }]
        : [];
    });

    return sources.length > 0 ? { sources } : {};
  }

  if (toolName === 'compare_spending') {
    const charts = chartsFromUnknown(data['charts']);
    return charts.length > 0 ? { charts } : {};
  }

  return {};
}

/** What the model is told about a result. A download link is for the person, so it is left out. */
export function resultForModel(toolName: string, result: JsonValue): JsonValue {
  if (toolName === 'export_report' && typeof result === 'object' && result !== null && !Array.isArray(result)) {
    const { url: _url, ...rest } = result as { [key: string]: JsonValue };
    return { ...rest, status: 'The file is ready and the app shows the download button.' };
  }

  if (toolName === 'compare_spending' && typeof result === 'object' && result !== null && !Array.isArray(result)) {
    const { charts: _charts, ...rest } = result as { [key: string]: JsonValue };
    return { ...rest, status: 'The app shows the comparison graph from these numbers.' };
  }

  return result;
}
