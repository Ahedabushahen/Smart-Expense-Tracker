import { TestBed } from '@angular/core/testing';
import { ChatMemory } from './chat-memory';

describe('ChatMemory', () => {
  it('keeps messages until the visit is cleared', () => {
    const memory = TestBed.inject(ChatMemory);
    memory.messages.set([{ id: '1', role: 'user', text: 'hi', sentAt: '2026-12-16T08:00:00.000Z' }]);
    memory.draft.set('and then');

    expect(memory.hasOpenChat()).toBe(true);
    expect(memory.messages()).toHaveLength(1);

    memory.reset();

    expect(memory.hasOpenChat()).toBe(false);
    expect(memory.messages()).toEqual([]);
    expect(memory.draft()).toBe('');
  });

  it('stops a reply that is still running when the visit is cleared', () => {
    const memory = TestBed.inject(ChatMemory);
    const inflight = memory.beginReply();

    expect(inflight.signal.aborted).toBe(false);
    memory.reset();
    expect(inflight.signal.aborted).toBe(true);
  });
});
