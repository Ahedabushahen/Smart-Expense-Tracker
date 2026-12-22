import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChatMemory } from '../chat-memory';
import { ChatRobot } from './chat-robot';

describe('ChatRobot', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ imports: [ChatRobot], providers: [provideRouter([])] });
    TestBed.inject(ChatMemory).reset();
  });

  function setup() {
    const fixture = TestBed.createComponent(ChatRobot);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('says hi and invites the person to plan their spending', () => {
    const { element } = setup();

    expect(element.querySelector('.bubble')?.textContent).toContain("Hi! Let's chat and make a plan for your spending.");
  });

  it('invites the person back when a chat is already open', () => {
    TestBed.inject(ChatMemory).messages.set([{ id: '1', role: 'user', text: 'hi', sentAt: '2026-12-16T08:00:00.000Z' }]);
    const { element } = setup();

    expect(element.querySelector('.bubble')?.textContent).toContain('Your chat is still here');
  });

  it('is a link to the chat page', () => {
    const { element } = setup();

    expect(element.querySelector('a')?.getAttribute('href')).toBe('/chat');
  });

  it('hides the drawing from screen readers, so the link is read by its message', () => {
    const { element } = setup();

    expect(element.querySelector('.stage')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('stays fully up while the pointer is on it, so the peek loop cannot hide it', () => {
    const { fixture, element } = setup();
    const mascot = element.querySelector('.mascot')!;

    mascot.dispatchEvent(new PointerEvent('pointerenter'));
    fixture.detectChanges();
    expect(mascot.classList.contains('up')).toBe(true);

    mascot.dispatchEvent(new PointerEvent('pointerleave'));
    fixture.detectChanges();
    expect(mascot.classList.contains('up')).toBe(false);
  });

  it('can be hidden, and stays hidden for the rest of the visit', () => {
    const { fixture, element } = setup();

    element.querySelector('.mascot')!.dispatchEvent(new PointerEvent('pointerenter'));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.close')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.robot-link')).toBeNull();

    const next = setup();
    expect(next.element.querySelector('.robot-link')).toBeNull();
  });
});
