export type PaymentPart = { mode: string; amount: number };
export function validateSplit(parts: PaymentPart[] | undefined, paid: number) {
  if (!parts) return;
  const cents = (value: number) => Math.round(value * 100);
  if (new Set(parts.map(p => p.mode)).size !== parts.length || parts.some(p => !Number.isFinite(p.amount) || p.amount < 0)
    || parts.reduce((sum, p) => sum + cents(p.amount), 0) !== cents(paid)) {
    throw new Error('Cash and UPI amounts must add up to the amount received.');
  }
}
