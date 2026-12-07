import type { Expense } from "../../types";

export const expensePeriods = {
  all: "All Time", today: "Today", yesterday: "Yesterday", week: "This Week (Mon–Sun)",
  lastWeek: "Last Week (Mon–Sun)", last7: "Last 7 Days", month: "This Month", custom: "Custom Dates",
};
export type ExpensePeriod = keyof typeof expensePeriods;

export function expenseDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function expenseDateRange(period: ExpensePeriod, from: string, to: string, now = new Date()) {
  const today = expenseDateKey(now);
  const anchor = new Date(`${today}T00:00:00Z`);
  const offset = (days: number) => {
    const date = new Date(anchor);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const mondayOffset = -((anchor.getUTCDay() + 6) % 7);
  switch (period) {
    case "today": return { from: today, to: today };
    case "yesterday": return { from: offset(-1), to: offset(-1) };
    case "week": return { from: offset(mondayOffset), to: offset(mondayOffset + 6) };
    case "lastWeek": return { from: offset(mondayOffset - 7), to: offset(mondayOffset - 1) };
    case "last7": return { from: offset(-6), to: today };
    case "month": return { from: today.slice(0, 7) + "-01", to: today };
    case "custom": return { from, to };
    default: return { from: "", to: "" };
  }
}

export function filterExpenses(expenses: Expense[], category: string, paidTo: string, range: { from: string; to: string }) {
  const name = paidTo.trim().toLocaleLowerCase();
  return expenses.filter(expense => {
    const date = expenseDateKey(new Date(expense.expenseDate));
    return (category === "All" || expense.category === category)
      && (!name || (expense.paidTo ?? "").toLocaleLowerCase().includes(name))
      && (!range.from || date >= range.from) && (!range.to || date <= range.to);
  });
}
