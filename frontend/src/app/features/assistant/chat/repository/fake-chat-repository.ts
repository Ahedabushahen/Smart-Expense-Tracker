import { ChatMessage } from '../models/chat-message';
import { ChatRepository } from './chat-repository';

// "hi", "hello there", "how are you?", "good morning", and Hebrew greetings. The word must end there,
// so "hiking" or "history" is not a greeting.
const greeting =
  /^(?:hi|hello|hey|hiya|yo|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|how'?s\s+it\s+going|what'?s\s+up|שלום|היי|הי|אהלן|בוקר טוב|ערב טוב|מה\s+שלומך|מה\s+נשמע)(?![\p{L}])/iu;

const greetingReply = "Hi! I'm doing well, thanks. How can I help with your expenses today?";

const helpReply =
  "I can only say hello while the assistant is offline. When it is back, I can: tell you how much you spent in a " +
  'category or month, suggest a budget plan, make an Excel or PDF report, and answer questions about your receipts. ' +
  'Start the backend and try again, or just say hi.';

const emptyReply = 'Type a message and press Send. You can start with "hi".';

// The same answers in Hebrew, for a person who writes in Hebrew.
const hebrew = /[\u0590-\u05FF]/;
const greetingReplyHebrew = 'היי! אני בסדר, תודה. איך אפשר לעזור עם ההוצאות שלך היום?';
const helpReplyHebrew =
  'אני יכול רק להגיד שלום כשהעוזר לא מחובר. כשהוא חוזר, אני יכול: להגיד לך כמה הוצאת בקטגוריה או בחודש, ' +
  'להציע תכנית תקציב, להכין דוח Excel או PDF, ולענות על שאלות על הקבלות שלך. ' +
  'כדאי להפעיל את השרת ולנסות שוב, או פשוט להגיד שלום.';

/**
 * A chat engine with no AI and no network. It answers greetings warmly and explains what the chat will do
 * for everything else. Later it is also the fallback when the backend is off or the model fails.
 */
export class FakeChatRepository implements ChatRepository {
  async reply(messages: ChatMessage[]): Promise<ChatMessage> {
    const lastUserText = [...messages].reverse().find((message) => message.role === 'user')?.text.trim() ?? '';

    return {
      id: crypto.randomUUID(),
      role: 'assistant',
      text: pickReply(lastUserText),
      sentAt: new Date().toISOString(),
    };
  }
}

function pickReply(text: string): string {
  // An empty box has no language, so it gets the English hint.
  if (text === '') {
    return emptyReply;
  }

  const inHebrew = hebrew.test(text);
  if (greeting.test(text)) {
    return inHebrew ? greetingReplyHebrew : greetingReply;
  }

  return inHebrew ? helpReplyHebrew : helpReply;
}
