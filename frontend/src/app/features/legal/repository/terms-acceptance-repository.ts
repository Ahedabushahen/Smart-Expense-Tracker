export interface TermsAcceptance {
  /** The terms version the person agreed to. */
  version: string;
  /** When they agreed, as an ISO date-time. */
  acceptedAt: string;
}

export interface TermsAcceptanceRepository {
  /** The signed-in person's saved acceptance, or null if they have never accepted. */
  get(): Promise<TermsAcceptance | null>;
  save(acceptance: TermsAcceptance): Promise<void>;
}
