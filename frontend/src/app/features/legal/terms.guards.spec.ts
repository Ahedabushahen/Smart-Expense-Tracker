import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { User } from 'firebase/auth';
import { AuthSession } from '../../core/auth-session';
import { FakeTermsAcceptanceRepository } from './repository/fake-terms-acceptance-repository';
import { TermsAcceptanceRepository } from './repository/terms-acceptance-repository';
import { TermsAcceptanceService } from './services/terms-acceptance-service';
import { requireAcceptedTermsGuard } from './terms.guards';

describe('requireAcceptedTermsGuard', () => {
  function run(options: { user: User | null; repository: TermsAcceptanceRepository }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthSession,
          useValue: {
            user: signal(options.user),
            userId: () => options.user?.uid ?? null,
            whenReady: async () => undefined,
          },
        },
        { provide: TermsAcceptanceService, useValue: new TermsAcceptanceService(options.repository) },
      ],
    });

    return TestBed.runInInjectionContext(() => requireAcceptedTermsGuard({} as never, {} as never));
  }

  async function acceptedRepository() {
    const repository = new FakeTermsAcceptanceRepository();
    await new TermsAcceptanceService(repository).accept();
    return repository;
  }

  it('lets a person who accepted the current terms in', async () => {
    const result = await run({ user: { uid: 'u' } as User, repository: await acceptedRepository() });

    expect(result).toBe(true);
  });

  it('sends a person who has not accepted to the accept-terms page', async () => {
    const result = await run({ user: { uid: 'u' } as User, repository: new FakeTermsAcceptanceRepository() });

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/accept-terms');
  });

  it('leaves signed-out visitors to the sign-in guard', async () => {
    const result = await run({ user: null, repository: new FakeTermsAcceptanceRepository() });

    expect(result).toBe(true);
  });

  it('asks again when the saved answer cannot be read', async () => {
    const broken: TermsAcceptanceRepository = {
      get: () => Promise.reject(new Error('offline')),
      save: () => Promise.resolve(),
    };

    const result = await run({ user: { uid: 'u' } as User, repository: broken });

    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/accept-terms');
  });
});
