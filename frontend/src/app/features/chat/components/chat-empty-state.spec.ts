import { TestBed } from '@angular/core/testing';
import { ChatEmptyState } from './chat-empty-state';

describe('ChatEmptyState', () => {
  function render() {
    const fixture = TestBed.createComponent(ChatEmptyState);
    fixture.detectChanges();
    const asked: string[] = [];
    fixture.componentInstance.ask.subscribe((question) => asked.push(question));
    return { element: fixture.nativeElement as HTMLElement, asked };
  }

  it('introduces the assistant with a heading and a subtitle', () => {
    const { element } = render();

    expect(element.querySelector('h2')?.textContent).toBe('Your personal spending assistant');
    expect(element.querySelector('.lead')?.textContent).toContain('Understand your finances, discover spending patterns');
  });

  it('offers the six suggested questions as buttons', () => {
    const { element } = render();

    const questions = [...element.querySelectorAll('.question')].map((item) => item.textContent);
    expect(questions).toEqual([
      'Where does most of my money go?',
      'How much did I spend this month?',
      'Compare my spending this month vs. last month.',
      'What are my biggest expenses?',
      'How can I reduce my monthly spending?',
      'Show my spending by category.',
    ]);
    expect([...element.querySelectorAll('button')].every((button) => button.type === 'button')).toBe(true);
  });

  it('reports the question of the card that was pressed', () => {
    const { element, asked } = render();

    element.querySelectorAll<HTMLButtonElement>('button')[2].click();

    expect(asked).toEqual(['Compare my spending this month vs. last month.']);
  });

  it('hides its decorative icons from screen readers', () => {
    const { element } = render();

    expect(element.querySelectorAll('.icon[aria-hidden="true"]')).toHaveLength(6);
  });
});
