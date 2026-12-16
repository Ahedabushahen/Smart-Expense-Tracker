import { TermsAcceptanceRepository } from '../repository/terms-acceptance-repository';
import { termsVersion } from '../terms-content';

export class TermsAcceptanceService {
  constructor(
    private readonly repository: TermsAcceptanceRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** True only when the person accepted the version that is in force today. */
  async hasAcceptedCurrentTerms(): Promise<boolean> {
    const acceptance = await this.repository.get();
    return acceptance?.version === termsVersion;
  }

  async accept(): Promise<void> {
    await this.repository.save({ version: termsVersion, acceptedAt: this.now().toISOString() });
  }
}
