/** A file the person can download from a chat message. */
export interface ChatAttachment {
  name: string;
  url: string;
}

/** One bar in a comparison graph. Amounts come from the expense tools, never from the model's words. */
export interface ChatChartBar {
  label: string;
  amount: string;
  amountMinor: number;
}

/** A comparison graph for one currency. Different currencies stay on separate graphs. */
export interface ChatChart {
  title: string;
  currency: string;
  /** Line for a month trend, pie for a share of spending, bar for a side-by-side compare. */
  kind: 'line' | 'pie' | 'bar';
  bars: ChatChartBar[];
}

/** One message in the chat. */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** The words shown on screen. */
  text: string;
  /** When the message was created, as an ISO date-time string. */
  sentAt: string;
  /** A file to download. Absent for normal messages. */
  attachment?: ChatAttachment;
  /** Short labels for the documents an answer came from. Absent for normal messages. */
  sources?: string[];
  /** For a source that belongs to an expense: its label and the id of that expense. */
  sourceExpenseIds?: Record<string, string>;
  /** Comparison graphs drawn from tool results. Absent when the answer is not a comparison. */
  charts?: ChatChart[];
  /** True while the answer is still being written onto the screen. */
  streaming?: boolean;
}
