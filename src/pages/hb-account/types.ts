export type HBAccountEntryInput = { type: "INWARD" | "EXPENSE"; amount: number; date: string; description: string };
export type HBAccountEntry = HBAccountEntryInput & { id: string; createdAt: string };
export type HBAccountSummary = {
  openingAmount: number;
  inwardAmount: number;
  expenses: number;
  availableAmount: number;
  entries: HBAccountEntry[];
};
