import { Component, output } from '@angular/core';
import { AiAvatar } from './ai-avatar';

interface Suggestion {
  /** The question that is sent when the card is pressed. */
  question: string;
  /** A small word above the question that says what kind of answer to expect. */
  topic: string;
  icon: string;
}

/**
 * What the chat shows before the first message: who the assistant is and a few questions to start with.
 * Pressing a card only reports the question; the page sends it like any typed message.
 */
@Component({
  selector: 'app-chat-empty-state',
  imports: [AiAvatar],
  templateUrl: './chat-empty-state.html',
  styleUrl: './chat-empty-state.css',
})
export class ChatEmptyState {
  readonly ask = output<string>();

  // Icons are small inline drawings (24x24, stroke only), so no icon library is needed.
  protected readonly suggestions: Suggestion[] = [
    { topic: 'Patterns', question: 'Where does most of my money go?', icon: 'M21.21 15.89A10 10 0 1 1 8 2.83M22 12A10 10 0 0 0 12 2v10z' },
    { topic: 'This month', question: 'How much did I spend this month?', icon: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18' },
    { topic: 'Compare', question: 'Compare my spending this month vs. last month.', icon: 'M18 20V10M12 20V4M6 20v-6' },
    { topic: 'Biggest', question: 'What are my biggest expenses?', icon: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6' },
    { topic: 'Save', question: 'How can I reduce my monthly spending?', icon: 'M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6' },
    { topic: 'Categories', question: 'Show my spending by category.', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' },
  ];
}
