import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth-session';
import { AcceptTermsPage } from './accept-terms-page';
import { FakeTermsAcceptanceRepository } from './repository/fake-terms-acceptance-repository';
import { TermsAcceptanceRepository } from './repository/terms-acceptance-repository';
import { TermsAcceptanceService } from './services/terms-acceptance-service';

describe('AcceptTermsPage', () => {
  function setup(repository: TermsAcceptanceRepository = new FakeTermsAcceptanceRepository()) {
    const signOut = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthSession, useValue: { signOut } },
        { provide: TermsAcceptanceService, useValue: new TermsAcceptanceService(repository) },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AcceptTermsPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const agree = element.querySelector<HTMLButtonElement>('.btn-primary')!;
    const checkbox = element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    return { fixture, element, agree, checkbox, repository, navigate, signOut };
  }

  async function tick(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  it('keeps the button disabled until the box is ticked', async () => {
    const { fixture, agree, checkbox } = setup();

    expect(agree.disabled).toBe(true);

    checkbox.click();
    await tick(fixture);

    expect(agree.disabled).toBe(false);
  });

  it('links to the full terms in a new tab', () => {
    const { element } = setup();
    const link = element.querySelector<HTMLAnchorElement>('a[href="/terms"]')!;

    expect(link.target).toBe('_blank');
  });

  it('saves the agreement and opens the app', async () => {
    const { fixture, agree, checkbox, repository, navigate } = setup();

    checkbox.click();
    await tick(fixture);
    agree.click();
    await tick(fixture);

    expect(await repository.get()).not.toBeNull();
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('stays here and says so when saving fails', async () => {
    const failing: TermsAcceptanceRepository = {
      get: () => Promise.resolve(null),
      save: () => Promise.reject(new Error('offline')),
    };
    const { fixture, element, agree, checkbox, navigate } = setup(failing);

    checkbox.click();
    await tick(fixture);
    agree.click();
    await tick(fixture);

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be saved');
    expect(navigate).not.toHaveBeenCalled();
    expect(agree.disabled).toBe(false);
  });

  it('lets the person sign out instead', async () => {
    const { fixture, element, signOut, navigate } = setup();

    element.querySelector<HTMLButtonElement>('.btn-ghost')!.click();
    await tick(fixture);

    expect(signOut).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/sign-in');
  });
});
