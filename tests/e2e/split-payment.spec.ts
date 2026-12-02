import { expect, test } from '@playwright/test';

test('Cash and UPI can be entered together and saved as separate receipts', async ({ page }) => {
  let saved: any;
  await page.addInitScript(() => {
    localStorage.setItem('hb_erp_token', 'browser-test-only');
    localStorage.setItem('hb_erp_branch', 'test-branch');
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json: any = [];
    if (path === '/api/auth/me') json = { id: 'tester', name: 'Tester', isAdmin: false, branchIds: ['test-branch'] };
    if (path === '/api/branches') json = [{ id: 'test-branch', name: 'Test Branch', code: 'TEST' }];
    if (path === '/api/settings/invoice') json = { invoicePrefix: 'TEST', paymentTermsDays: 30, terms: '' };
    if (path === '/api/sales/next-number') json = { invoiceNumber: 'TEST/1', number: 1 };
    if (path === '/api/products') json = [{ id: 'item-1', sku: 'SHIRT', sellingPrice: '600', purchasePrice: '300', mrp: '600', size: 'M', product: { name: 'Test shirt', category: 'Shirts', hsnCode: '6205', taxRate: { rate: '0' } }, balances: [{ quantity: '10' }] }];
    if (path === '/api/sales' && route.request().method() === 'POST') {
      saved = route.request().postDataJSON();
      json = { id: 'saved', invoiceNumber: 'TEST/1', invoiceDate: saved.invoiceDate, party: null, grandTotal: '600', paidAmount: '600', paymentStatus: 'PAID', payments: saved.paymentBreakdown.map((p: any) => ({ amount: p.amount, payment: { mode: p.mode } })), lines: [] };
    }
    await route.fulfill({ json });
  });
  await page.goto('/');
  await page.locator('.new-sale-main-btn').click();
  await page.getByPlaceholder('+ Search SKU / Name').fill('SHIRT');
  await page.locator('.item-search .search-results button').click();
  await expect(page.getByLabel('Payment mode').locator('option')).toHaveText(['Cash ▾', 'UPI ▾']);
  await page.getByLabel('Receive in both Cash + UPI').check();
  await page.getByLabel('Cash received', { exact: true }).fill('300');
  await page.getByLabel('UPI received', { exact: true }).fill('300');
  await expect(page.locator('.ref-balance-row')).toContainText('0.00');
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect.poll(() => saved).toBeTruthy();
  expect(saved.paidAmount).toBe(600);
  expect(saved.paymentBreakdown).toEqual([{ mode: 'Cash', amount: 300 }, { mode: 'UPI', amount: 300 }]);
});
