/**
 * The receipt on the SuprahPay pay page (2026-12-15): the same words and
 * amounts on screen, on paper and in the PDF a customer saves. It never
 * carries the customer's name, email or phone.
 */

/** The card, as the receipt may show it: its kind and last 4 digits. */
export interface ReceiptCard {
  brand: string;
  last4: string;
}

/** What a paid invoice's link brings back, as far as its amounts go. */
export interface PaidAmounts {
  amount?: number;
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  refundedAmount?: number;
}

export interface ReceiptTotal {
  label: string;
  amount: number;
  strong?: boolean;
}

/** A receipt as it's written down: every amount and date is already text. */
export interface ReceiptText {
  dealer: string;
  facts: { label: string; value: string }[];
  description?: string;
  lines: { label: string; detail: string; amount: string }[];
  totals: { label: string; amount: string; strong?: boolean }[];
}

const STORE_TIME_ZONE = "America/Denver";
const cents = (value: number) => Math.round(value * 100) / 100;

/** "December 15, 2026 at 8:04 AM MST" (Utah time), or "" without a real date. */
export function receiptPaidAt(iso?: string): string {
  const when = iso ? new Date(iso) : null;
  if (!when || !Number.isFinite(when.getTime())) return "";
  const day = when.toLocaleDateString("en-US", { timeZone: STORE_TIME_ZONE, month: "long", day: "numeric", year: "numeric" });
  const time = when.toLocaleTimeString("en-US", { timeZone: STORE_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  return `${day} at ${time}`;
}

/** "Visa ending in 4242", or "" when Stripe didn't say. */
export function receiptPaidWith(card?: ReceiptCard): string {
  return card?.last4 ? `${card.brand || "Card"} ending in ${card.last4}` : "";
}

/** Subtotal and tax when there is tax, the total paid, and anything refunded since. */
export function receiptTotals({ amount, subtotal, taxRate, taxAmount, refundedAmount }: PaidAmounts): ReceiptTotal[] {
  const paid = amount ?? 0;
  const tax = taxAmount && taxAmount > 0 ? taxAmount : 0;
  const refunded = refundedAmount && refundedAmount > 0 ? refundedAmount : 0;
  return [
    ...(tax > 0
      ? [
          { label: "Subtotal", amount: subtotal ?? cents(paid - tax) },
          { label: `Tax${taxRate ? ` (${taxRate}%)` : ""}`, amount: tax },
        ]
      : []),
    { label: "Total paid", amount: paid, strong: true },
    ...(refunded > 0
      ? [
          { label: "Refunded", amount: -refunded },
          { label: "Total after refund", amount: cents(paid - refunded), strong: true },
        ]
      : []),
  ];
}

/** "Receipt INV-202612-0007": the page's title while it shows, so a printed copy is named too. */
export const receiptTitle = (invoiceNumber?: string) => (invoiceNumber ? `Receipt ${invoiceNumber}` : "Receipt");

/** "Receipt-INV-202612-0007.pdf" */
export function receiptFileName(invoiceNumber?: string): string {
  const name = receiptTitle(invoiceNumber).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return `${name}.pdf`;
}

/** Curly quotes, dashes, the bullet and the euro sign: the PDF font has these besides Western letters. */
const PDF_EXTRAS = "\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178";
const inPdfFont = (char: string) => /[\n\x20-\x7E\xA0-\xFF]/.test(char) || PDF_EXTRAS.includes(char);

/**
 * Text as the PDF's built-in font can show it. A letter it doesn't have loses
 * its accent; a symbol it doesn't have (an emoji) is left out.
 */
export function pdfText(text: string): string {
  return Array.from(text.replace(/\u2212/g, "-").replace(/\t/g, " ").normalize("NFC"))
    .map((char) => (inPdfFont(char) ? char : Array.from(char.normalize("NFD")).filter(inPdfFont).join("")))
    .join("");
}

/** Saves the receipt as a PDF on the customer's phone or computer. */
export async function saveReceiptPdf(receipt: ReceiptText, fileName: string): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const left = 54;
  const right = doc.internal.pageSize.getWidth() - left;
  const bottom = doc.internal.pageSize.getHeight() - 54;
  const grey = 90;
  let y = 64;

  const write = (text: string, { size = 10.5, bold = false, color = 20, gap = 0 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
    for (const line of doc.splitTextToSize(pdfText(text), right - left) as string[]) {
      if (y > bottom) {
        doc.addPage();
        y = 64;
      }
      doc.text(line, left, y);
      y += size * 1.35;
    }
    y += gap;
  };
  // Two columns, words on the left and amounts on the right. Long words wrap, and a long list goes on to the next page.
  const rows = (body: string[][], options: { strong?: boolean[]; ruled?: boolean; valueWidth: number }) => {
    autoTable(doc, {
      startY: y,
      margin: { left, right: left, top: 54, bottom: 54 },
      theme: "plain",
      body: body.map((row) => row.map(pdfText)),
      styles: { font: "helvetica", fontSize: 10.5, textColor: 20, cellPadding: { top: 5, bottom: 5, left: 0, right: 0 }, overflow: "linebreak" },
      columnStyles: { 0: { cellPadding: { top: 5, bottom: 5, left: 0, right: 12 } }, 1: { halign: "right", cellWidth: options.valueWidth } },
      rowPageBreak: "avoid",
      didParseCell: ({ row, cell }) => {
        if (options.strong?.[row.index]) cell.styles.fontStyle = "bold";
        if (options.ruled) {
          cell.styles.lineWidth = { bottom: 0.5 };
          cell.styles.lineColor = 210;
        }
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  };

  write("Receipt", { size: 20, bold: true });
  write(receipt.dealer, { size: 12, color: grey, gap: 8 });
  if (receipt.facts.length) rows(receipt.facts.map((fact) => [fact.label, fact.value]), { valueWidth: 300 });
  y += 8;
  if (receipt.description) {
    write("What it's for", { size: 9, bold: true, color: grey });
    write(receipt.description, { gap: 6 });
  }
  if (receipt.lines.length) {
    rows(receipt.lines.map((line) => [`${line.label}\n${line.detail}`, line.amount]), { ruled: true, valueWidth: 110 });
  }
  rows(receipt.totals.map((total) => [total.label, total.amount]), { strong: receipt.totals.map((total) => Boolean(total.strong)), valueWidth: 140 });
  y += 10;
  write("SuprahPay is Suprah AI's payment service. Card payments are handled by Stripe.", { size: 9, color: grey });

  await doc.save(fileName, { returnPromise: true });
}
