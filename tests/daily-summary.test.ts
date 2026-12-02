import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeDaily } from '../src/pages/reports/dailySummaryTotals.ts';

test('collections use payment modes and expenses are deducted once, including deleted expense payments', () => {
  const result = summarizeDaily([{ Amount: 2000 }], [
    { Mode: 'Cash', Received: 700, Paid: 0 },
    { Mode: 'UPI', Received: 500, Paid: 0 },
    { Mode: 'Bank', Received: 100, Paid: 0 },
    { Mode: 'Cash', Received: 0, Paid: 150, Reference: 'Expense: Rent' },
    { Mode: 'Cash', Received: 0, Paid: 50, Reference: 'Expense: Deleted' },
    { Mode: 'Cash', Received: 0, Paid: 80, Reference: 'Supplier' },
  ], [{ Mode: 'Cash', Amount: 150 }, { Mode: 'UPI', Amount: 50 }]);
  assert.equal(result.sales, 2000);
  assert.equal(result.received, 1300);
  assert.equal(result.expenses, 200);
  assert.equal(result.cash, 470);
  assert.equal(result.account, 550);
  assert.equal(result.balance, 1020);
});

test('empty periods, decimals and negative cash are retained', () => {
  assert.equal(summarizeDaily([], [], []).balance, 0);
  const result = summarizeDaily([], [], [{ Mode: 'Cash', Amount: 0.1 }, { Mode: 'Cash', Amount: 0.2 }]);
  assert.equal(result.cash, -0.3);
  assert.equal(result.balance, -0.3);
});
