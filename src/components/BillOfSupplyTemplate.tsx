import { isHappyBonding } from '../utils/businessBrand';
import React from "react";
import ownerSignatureUrl from "../assets/owner-signature.png";
import happyBondingLogo from "../assets/happy-bonding-logo-white.png";
import type { Invoice, InvoiceSetting } from "../types";
import { hasDiwaliInvoiceTheme } from "../utils/invoiceDateRange";
import "./invoice-festival.css";


export function numberToWords(num: number): string {
  if (!num || num === 0) return "Zero Rupees";
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  
  function inWords(n: number): string {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : "");
    if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 !== 0 ? " " + inWords(n % 100) : "");
    if (n < 100000) return inWords(Math.floor(n / 1000)) + " Thousand" + (n % 1000 !== 0 ? " " + inWords(n % 1000) : "");
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + " Lakh" + (n % 100000 !== 0 ? " " + inWords(n % 100000) : "");
    return inWords(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 !== 0 ? " " + inWords(n % 10000000) : "");
  }
  return inWords(Math.floor(num)) + " Rupees";
}

function CornerFiligree() {
  const ornament = (
    <svg width="22" height="22" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 2 H14 C20 2, 28 10, 28 16 V28" stroke="#d4af37" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M5 5 H12 C16 5, 23 12, 23 16 V23" stroke="#d4af37" strokeWidth="1" strokeLinecap="round"/>
      <circle cx="8" cy="8" r="1.5" fill="#d4af37"/>
    </svg>
  );

  return (
    <>
      <div className="gold-ornament top-left">{ornament}</div>
      <div className="gold-ornament top-right">{ornament}</div>
      <div className="gold-ornament bottom-right">{ornament}</div>
      <div className="gold-ornament bottom-left">{ornament}</div>
    </>
  );
}

export const BillOfSupplyTemplate = React.forwardRef<HTMLDivElement, { invoice: Invoice; setting: InvoiceSetting; seasonalTheme?: boolean }>(
  ({ invoice, setting, seasonalTheme = false }, ref) => {
    const diwali = seasonalTheme && hasDiwaliInvoiceTheme(invoice);
    const lines = invoice.lines ?? [];

    const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
    const subtotal = invoice.subtotal ?? lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
    const discount = invoice.discountTotal ?? lines.reduce((s, l) => s + l.discount, 0);
    const gst = (invoice.cgstTotal ?? 0) + (invoice.sgstTotal ?? 0) + (invoice.igstTotal ?? 0);
    const tax = invoice.taxTotal ?? gst;
    const additionalCharges = invoice.additionalCharges ?? 0;
    const total = invoice.amount;
    const paid = invoice.paidAmount ?? total;
    const balance = Math.max(0, Math.round((total - paid) * 100) / 100);
    const amountText = (value: number) => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return (
      <div ref={ref} className={`a4-bill-document gold-frame bill-of-supply-template exact-ref-design${diwali ? " diwali-invoice" : ""}`}>
        <CornerFiligree />
        {diwali && <div className="diwali-greeting">
          <svg aria-hidden="true" width="42" height="42" viewBox="0 0 48 48" fill="none">
            <path d="M24 5C17 14 19 20 24 22C30 19 31 14 24 5Z" fill="#d99b25" />
            <path d="M24 13C21 18 22 21 24 22C27 20 27 17 24 13Z" fill="#fff1b8" />
            <path d="M7 26H41C38 36 32 41 24 41C16 41 10 36 7 26Z" fill="#893c37" />
            <path d="M7 26Q24 33 41 26M14 35Q24 40 34 35" stroke="#d4af37" strokeWidth="2" />
          </svg>
          <div><strong>Happy Diwali</strong><span>Wishing you and your family light, happiness & prosperity</span></div>
          <span className="diwali-spark" aria-hidden="true">✦</span>
        </div>}

        {/* Header Section */}
        <div className="doc-header flex-header">
          <div className="header-left">
            {isHappyBonding() && <img src={happyBondingLogo} alt="Company logo" className="doc-logo" />}
            <div className="shop-info font-purple">
              <h1>{setting.business?.name || "Business details unavailable"}</h1>
              <p className="subtitle">Thank you for choosing {setting.business?.name || "our store"}</p>
              <p className="meta-line">
                <span><strong>Pan No</strong> {setting.business?.pan || "?"}</span>
                <span><strong>GSTIN</strong> {setting.business?.gstin || "?"}</span>
              </p>
              <p className="phone-line">{setting.business?.phone}</p>
              <p className="addr-line">{setting.business?.address}</p>
              <p className="web-line">happy bonding: <strong>www.happybonding.in</strong></p>
            </div>
          </div>
          <div className="header-right-badge">
            <div className="badge-box">
              <h3>BILL OF SUPPLY</h3>
              <span>ORIGINAL FOR RECIPIENT</span>
            </div>
          </div>
        </div>

        {/* Invoice Meta Strip */}
        <div className="doc-meta-strip grid-meta">
          <div>
            <span>Invoice No.</span>
            <strong>{invoice.number}</strong>
          </div>
          <div>
            <span>Invoice Date</span>
            <strong>{invoice.date}</strong>
          </div>
        </div>

        {/* Party Addresses */}
        <div className="doc-addresses grid-addr">
          <div className="addr-box">
            <strong>Bill To</strong>
            <p className="party-name font-purple">{invoice.party}</p>
            {invoice.partyPhone && <p>Mobile {invoice.partyPhone}</p>}
            {invoice.partyGstin && <p>GSTIN {invoice.partyGstin}</p>}
            {invoice.partyAddress && <p>{invoice.partyAddress}</p>}
            <p>Place of Supply Tamil Nadu</p>
          </div>
          <div className="addr-box">
            <strong>Ship To</strong>
            <p className="party-name font-purple">{invoice.party}</p>
            {invoice.partyPhone && <p>Mobile {invoice.partyPhone}</p>}
            {invoice.partyAddress && <p>{invoice.partyAddress}</p>}
          </div>
        </div>

        {/* Line Items Table */}
        <table className="doc-lines-table purple-header-table">
          <thead>
            <tr>
              <th style={{ width: 45, textAlign: "center" }}>No</th>
              <th>Items</th>
              <th style={{ width: 80, textAlign: "center" }}>Qty.</th>
              <th style={{ width: 100, textAlign: "right" }}>MRP</th>
              <th style={{ width: 90, textAlign: "right" }}>Rate</th>
              <th style={{ width: 100, textAlign: "right" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, idx) => {
              const mrp = l.mrp;
              return (
                <tr key={idx}>
                  <td style={{ textAlign: "center" }}>{idx + 1}</td>
                  <td>
                    <strong className="item-title">{l.itemName}</strong>
                    {l.sku && <div className="line-subtext">{l.sku}</div>}
                    {l.hsnCode && <div className="line-subtext">HSN: {l.hsnCode} · GST {l.taxRate}%</div>}
                  </td>
                  <td style={{ textAlign: "center" }}>{l.quantity} PCS</td>
                  <td style={{ textAlign: "right" }}>
                    {mrp == null ? "—" : amountText(mrp)}
                    {mrp != null && mrp > 0 && l.discount > 0 && <div className="discount-off">({Math.round((l.discount / (mrp * l.quantity)) * 100)}% OFF)</div>}
                  </td>
                  <td style={{ textAlign: "right" }}>{amountText(l.unitPrice)}</td>
                  <td style={{ textAlign: "right" }}><strong>{amountText(l.unitPrice * l.quantity)}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Subtotal Bar */}
        <div className="purple-subtotal-bar">
          <span className="subtotal-label">SUBTOTAL</span>
          <span className="subtotal-qty">{totalQty}</span>
          <span className="subtotal-amount">₹ {amountText(subtotal)}</span>
        </div>

        {/* Summary Footer */}
        <div className="doc-summary-footer purple-summary-footer">
          <div className="summary-left">
            {invoice.notes && <div className="amount-words-box"><span>Notes / Terms</span><strong>{invoice.notes}</strong></div>}
            {(setting.bankName || setting.accountNumber || setting.upiId) && (
              <div className="amount-words-box">
                <span>Bank / UPI</span>
                <strong>{setting.bankName || "Bank"} {setting.accountNumber ? `· A/c ${setting.accountNumber}` : ""}</strong>
                {(setting.ifsc || setting.upiId) && <p>{setting.ifsc ? `IFSC ${setting.ifsc}` : ""} {setting.upiId ? `· UPI ${setting.upiId}` : ""}</p>}
              </div>
            )}
            {setting.qrText && <div className="qr-box">{setting.qrText}</div>}
            {discount > 0 && <p className="discount-line">Discount: - ₹ {amountText(discount)}</p>}
            <div className="amount-words-box">
              <span>Total Amount (in words)</span>
              <strong>{numberToWords(total)}</strong>
            </div>
          </div>

          <div className="summary-right">
            <p><span>Sub Total</span><span>₹ {amountText(subtotal)}</span></p>
            {tax > 0 && <p><span>{invoice.taxTotal !== undefined ? "Tax Amount" : "GST"}</span><span>₹ {amountText(tax)}</span></p>}
            {additionalCharges > 0 && <p><span>Additional Charges</span><span>₹ {amountText(additionalCharges)}</span></p>}
            <p><span>Discount</span><span>- ₹ {amountText(discount)}</span></p>
            {(invoice.couponDiscount ?? 0) > 0 && <p><span>Coupon Discount</span><span>- &#8377; {amountText(invoice.couponDiscount ?? 0)}</span></p>}
            <h3 className="grand-total-row"><span>Total Amount</span><span>₹ {amountText(total)}</span></h3>
            <p><span>Received Amount</span><span>₹ {amountText(paid)}</span></p>
            <p className="balance-row"><span>Balance</span><span>₹ {amountText(balance)}</span></p>

            <div className="gold-signature-box">
              <div className="sig-img-wrap">
                {(setting.signatureUrl || isHappyBonding()) && <img src={setting.signatureUrl || ownerSignatureUrl} alt="Signature" />}
              </div>
              <div className="sig-label">Signature</div>
              <div className="sig-company">{setting.signatureText || setting.business?.name}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
