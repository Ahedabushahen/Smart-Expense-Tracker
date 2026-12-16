import { TermsAcceptance, TermsAcceptanceRepository } from './terms-acceptance-repository';

/** Keeps the acceptance in memory. Used in tests. */
export class FakeTermsAcceptanceRepository implements TermsAcceptanceRepository {
  constructor(private saved: TermsAcceptance | null = null) {}

  get(): Promise<TermsAcceptance | null> {
    return Promise.resolve(this.saved);
  }

  save(acceptance: TermsAcceptance): Promise<void> {
    this.saved = acceptance;
    return Promise.resolve();
  }
}
