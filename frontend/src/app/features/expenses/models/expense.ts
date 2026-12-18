export interface Expense {
  id: string;
  amountMinor: number;
  currency: string;
  category: string;
  /** Shop or seller name, for example from a receipt. Empty is allowed. */
  place: string;
  note: string;
  spentOn: string;
}
