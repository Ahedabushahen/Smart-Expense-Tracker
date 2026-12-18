import { TestBed } from '@angular/core/testing';
import { FormattedText } from './formatted-text';

describe('FormattedText', () => {
  function render(text: string): HTMLElement {
    const fixture = TestBed.createComponent(FormattedText);
    fixture.componentRef.setInput('text', text);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows plain text as exactly that text', () => {
    expect(render('Hello! How can I help?').textContent).toBe('Hello! How can I help?');
  });

  it('shows headings, lists, and a table with real elements', () => {
    const element = render('# Plan\n\n1. Save\n2. Track\n\n- Food\n- Travel\n\n| A | B |\n| - | - |\n| 1 ILS | 2 |');

    expect(element.querySelector('h3')?.textContent).toBe('Plan');
    expect(element.querySelectorAll('ol li')).toHaveLength(2);
    expect(element.querySelectorAll('ul li')).toHaveLength(2);
    expect(element.querySelectorAll('thead th')).toHaveLength(2);
    expect(element.querySelector('.table-wrap')?.getAttribute('role')).toBe('region');
    expect(element.querySelector('.table-wrap')?.getAttribute('tabindex')).toBe('0');
  });

  it('highlights amounts and keeps them left-to-right inside Hebrew text', () => {
    const element = render('הוצאת 845.5 ILS על אוכל');

    const amount = element.querySelector('.amount');
    expect(amount?.textContent).toBe('845.5 ILS');
    expect(amount?.getAttribute('dir')).toBe('ltr');
    expect(element.querySelector('p')?.getAttribute('dir')).toBe('auto');
    expect(element.textContent).toBe('הוצאת 845.5 ILS על אוכל');
  });

  it('never creates an element from tags written in the text', () => {
    const element = render('<b>bold?</b> <a href="https://evil.example">click</a>');

    expect(element.querySelector('b, a')).toBeNull();
    expect(element.textContent).toBe('<b>bold?</b> <a href="https://evil.example">click</a>');
  });
});
