import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TermsPage } from './terms-page';
import { termsSections, termsVersion } from './terms-content';

describe('TermsPage', () => {
  function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(TermsPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows every section and the version', () => {
    const element = render();

    expect(element.querySelector('h1')?.textContent).toContain('Terms of Use and Privacy');
    expect(element.textContent).toContain(termsVersion);
    expect(element.querySelectorAll('section').length).toBeGreaterThanOrEqual(termsSections.length);
    for (const section of termsSections) {
      expect(element.querySelector(`#${section.id} h2`)?.textContent).toContain(section.title);
    }
  });

  it('offers a way back to the app', () => {
    const element = render();

    expect(element.querySelector('a[href="/"]')).not.toBeNull();
  });
});
