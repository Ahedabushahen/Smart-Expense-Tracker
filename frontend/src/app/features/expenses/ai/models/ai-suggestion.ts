/** One category the AI thinks could fit. */
export interface CategoryOption {
  category: string;
  confidence: number;
  message: string;
}

export interface AiSuggestion {
  /** The best option, repeated here for simple callers. Empty when nothing fits. */
  category: string;
  confidence: number;
  source: string;
  message: string;
  /** Up to three options from the default categories, best first. Empty when nothing fits. */
  options: CategoryOption[];
}
