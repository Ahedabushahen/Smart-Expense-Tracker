import { ChatMessage } from '../models/chat-message';
import { FakeChatRepository } from './fake-chat-repository';

function userSays(text: string): ChatMessage {
  return { id: 'u1', role: 'user', text, sentAt: '2026-12-16T08:00:00.000Z' };
}

describe('FakeChatRepository', () => {
  const repository = new FakeChatRepository();

  it('answers a greeting warmly', async () => {
    for (const text of ['hi', 'Hello there!', 'how are you?', 'Good morning']) {
      const reply = await repository.reply([userSays(text)]);

      expect(reply.role).toBe('assistant');
      expect(reply.text).toContain('How can I help with your expenses today?');
    }
  });

  it('answers a Hebrew greeting in Hebrew', async () => {
    for (const text of ['שלום', 'מה שלומך?', 'היי']) {
      const reply = await repository.reply([userSays(text)]);

      expect(reply.text).toContain('איך אפשר לעזור');
    }
  });

  it('explains in Hebrew what it can do when the question is in Hebrew', async () => {
    const reply = await repository.reply([userSays('תשמע אני רוצה לדעת כמה אני מבזבז כסף על אוכל')]);

    expect(reply.text).toContain('תכנית תקציב');
    expect(reply.text).toContain('Excel');
    expect(reply.text).not.toContain('budget plan');
  });

  it('explains what it can do for anything else', async () => {
    const reply = await repository.reply([userSays('how much did I spend on gasoline?')]);

    expect(reply.text).toContain('budget plan');
    expect(reply.text).toContain('Excel or PDF');
    expect(reply.text).toContain('receipts');
  });

  it('does not treat a word that only starts with "hi" as a greeting', async () => {
    const reply = await repository.reply([userSays('history of my spending')]);

    expect(reply.text).not.toContain('How can I help with your expenses today?');
  });

  it('gently asks for text when the message is empty', async () => {
    const reply = await repository.reply([userSays('   ')]);

    expect(reply.text).toContain('Type a message');
  });

  it('uses only the last message from the person', async () => {
    const reply = await repository.reply([
      userSays('hi'),
      { id: 'a1', role: 'assistant', text: 'Hello!', sentAt: '2026-12-16T08:00:01.000Z' },
      userSays('export my expenses'),
    ]);

    expect(reply.text).toContain('Excel or PDF');
  });

  it('gives each reply its own id and a valid time', async () => {
    const first = await repository.reply([userSays('hi')]);
    const second = await repository.reply([userSays('hi')]);

    expect(first.id).not.toBe(second.id);
    expect(Number.isNaN(Date.parse(first.sentAt))).toBe(false);
  });
});
