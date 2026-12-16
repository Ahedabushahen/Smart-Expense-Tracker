import { FakeTermsAcceptanceRepository } from '../repository/fake-terms-acceptance-repository';
import { termsVersion } from '../terms-content';
import { TermsAcceptanceService } from './terms-acceptance-service';

describe('TermsAcceptanceService', () => {
  const fixedNow = () => new Date('2026-12-16T05:00:00.000Z');

  it('says not accepted when nothing was saved', async () => {
    const service = new TermsAcceptanceService(new FakeTermsAcceptanceRepository());

    expect(await service.hasAcceptedCurrentTerms()).toBe(false);
  });

  it('records the current version and the time when the person accepts', async () => {
    const repository = new FakeTermsAcceptanceRepository();
    const service = new TermsAcceptanceService(repository, fixedNow);

    await service.accept();

    expect(await repository.get()).toEqual({
      version: termsVersion,
      acceptedAt: '2026-12-16T05:00:00.000Z',
    });
    expect(await service.hasAcceptedCurrentTerms()).toBe(true);
  });

  it('asks again when the person accepted an older version', async () => {
    const repository = new FakeTermsAcceptanceRepository({
      version: '2020-01-01',
      acceptedAt: '2020-01-01T00:00:00.000Z',
    });
    const service = new TermsAcceptanceService(repository);

    expect(await service.hasAcceptedCurrentTerms()).toBe(false);
  });
});
