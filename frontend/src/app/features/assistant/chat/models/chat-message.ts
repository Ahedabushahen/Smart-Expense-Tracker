/** A file the person can download from a chat message. */
export interface ChatAttachment {
  name: string;
  url: string;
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
  /** True while the answer is still being written onto the screen. */
  streaming?: boolean;
}
