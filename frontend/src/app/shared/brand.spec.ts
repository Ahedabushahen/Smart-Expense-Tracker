import { TestBed } from '@angular/core/testing';
import { appName } from '../core/app-brand';
import { Brand } from './brand';

describe('Brand', () => {
  it('shows the product name, which includes the words AI and CRM', () => {
    const fixture = TestBed.createComponent(Brand);
    fixture.detectChanges();

    expect(appName).toMatch(/\bAI\b/);
    expect(appName).toMatch(/\bCRM\b/);
    expect((fixture.nativeElement as HTMLElement).querySelector('.brand-name')?.textContent).toBe(appName);
  });

  it('shows the app logo and hides it from screen readers', () => {
    const fixture = TestBed.createComponent(Brand);
    fixture.detectChanges();
    const logo = (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>('img.logo');

    expect(logo?.getAttribute('src')).toBe('logo.jpg');
    expect(logo?.getAttribute('aria-hidden')).toBe('true');
    expect(logo?.getAttribute('alt')).toBe('');
  });
});
