export const hbExpenseCategories = ["Home", "Savings", "Shop expenses", "Food", "Petrol", "Borrow return", "Salary", "Ads", "Zendly", "Bondcraft", "EMI", "Chit", "Group shirt profit", "Group shirt advance", "Other"] as const;
export type HBExpenseCategory = typeof hbExpenseCategories[number];
export type HBAccountEntryInput = { type: "INWARD" | "EXPENSE"; category?: HBExpenseCategory; amount: number; date: string; description: string };
export type HBAccountEntry = HBAccountEntryInput & { id: string; createdAt: string };
export type HBAccountSummary = {
  openingAmount: number;
  inwardAmount: number;
  expenses: number;
  availableAmount: number;
  entries: HBAccountEntry[];
};
