import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceiptsCsv,
  buildReceiptsJson,
  classifyExpenseItem,
  computeBudgetStatuses,
  computeCategoryAggregates,
  computeMerchantAggregates,
  computeMonthOverMonthDelta,
  computeMonthlyAggregates,
  detectDuplicateReceipt,
  determinePrimaryCategory,
  parseReceiptText,
} from './receiptParser.ts';
import type { ReceiptRecord } from '../types/receipt.ts';

test('classifyExpenseItem matches Uzbek Latin, Cyrillic, English product keywords and store context', () => {
  assert.equal(classifyExpenseItem('Milk 1L', 'Korzinka').category, 'Oziq-ovqat');
  assert.equal(classifyExpenseItem('Сут 1л', 'Корзинка').category, 'Oziq-ovqat');
  assert.equal(classifyExpenseItem('Paracetamol 500mg', 'Oqsaroy').category, 'Dorixona');
  assert.equal(classifyExpenseItem('Витамин C', 'Аптека').category, 'Dorixona');
  assert.equal(classifyExpenseItem('Lavash Classic', 'Evos Bistro').category, 'Kafe va restoran');
  assert.equal(classifyExpenseItem('Chortoq Mineral Suv', 'Havas').category, 'Ichimliklar');
  assert.equal(classifyExpenseItem('Maxsus tozalagich', 'Makro').category, 'Oziq-ovqat');
  assert.equal(classifyExpenseItem('Domestos gel', 'Makro').category, 'Maishiy kimyo');
  assert.equal(classifyExpenseItem('АИ-95 Бензин', 'Лукойл АЗС').category, 'Transport');
});

test('parseReceiptText parses pipe-delimited thermal receipt text accurately', () => {
  const sample = `
KORZINKA SUPERMARKET
Date: 2026-12-05
Receipt #: 482103-09
ITEM DESCRIPTION | QTY | PRICE (UZS)
Milk 1L | 1 | 14500
Non Bread | 1 | 4500
Apples (KG) | 2 | 28000
Cheese | 1 | 36000
TOTAL 83000 UZS
`;
  const parsed = parseReceiptText(sample);
  assert.equal(parsed.storeName, 'KORZINKA SUPERMARKET');
  assert.equal(parsed.receiptDate, '2026-12-05');
  assert.equal(parsed.receiptNumber, '482103-09');
  assert.equal(parsed.currency, 'UZS');
  assert.equal(parsed.items.length, 4);
  assert.equal(parsed.totalAmount, 83000);
  assert.equal(parsed.items[2].quantity, 2);
  assert.equal(parsed.items[2].unitPrice, 14000);
  assert.equal(parsed.primaryCategory, 'Oziq-ovqat');
});

test('parseReceiptText parses dot-leader, multiplier lines, QQS, and discount lines', () => {
  const sample = `
EVOS BISTRO
Date: 08.12.2026
Order #98765
Lavash Classic (1) ..... 32,000
Americano Coffee 2 x 18000 = 36000
Subtotal: 68,000
Chegirma: 8,000
QQS: 7,200
Jami: 67,200 so'm
`;
  const parsed = parseReceiptText(sample);
  assert.equal(parsed.storeName, 'EVOS BISTRO');
  assert.equal(parsed.receiptDate, '2026-12-08');
  assert.equal(parsed.receiptNumber, '98765');
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.subtotalAmount, 68000);
  assert.equal(parsed.discountAmount, 8000);
  assert.equal(parsed.taxAmount, 7200);
  assert.equal(parsed.totalAmount, 67200);
});

test('determinePrimaryCategory picks highest-spend category', () => {
  const cat = determinePrimaryCategory([
    { category: 'Ichimliklar', totalPrice: 12000 },
    { category: 'Oziq-ovqat', totalPrice: 75000 },
  ]);
  assert.equal(cat, 'Oziq-ovqat');
});

test('computeMonthlyAggregates, MoM delta, merchants, and category aggregates summarize receipts', () => {
  const receipts: ReceiptRecord[] = [
    {
      id: 1,
      storeName: 'Korzinka',
      receiptDate: '2026-11-12',
      currency: 'UZS',
      totalAmount: 100000,
      primaryCategory: 'Oziq-ovqat',
      sourceType: 'ocr',
      items: [
        { id: 1, name: 'Sut', quantity: 2, unitPrice: 15000, totalPrice: 30000, category: 'Oziq-ovqat' },
        { id: 2, name: 'Choy', quantity: 1, unitPrice: 70000, totalPrice: 70000, category: 'Ichimliklar' },
      ],
    },
    {
      id: 2,
      storeName: 'Evos',
      receiptDate: '2026-12-08',
      currency: 'UZS',
      totalAmount: 150000,
      primaryCategory: 'Kafe va restoran',
      sourceType: 'ocr',
      items: [
        { id: 3, name: 'Lavash', quantity: 3, unitPrice: 50000, totalPrice: 150000, category: 'Kafe va restoran' },
      ],
    },
  ];

  const monthly = computeMonthlyAggregates(receipts);
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].monthKey, '2026-11');
  assert.equal(monthly[1].monthKey, '2026-12');

  const mom = computeMonthOverMonthDelta(monthly);
  assert.equal(mom.deltaPercent, 50);

  const merchants = computeMerchantAggregates(receipts);
  assert.equal(merchants[0].storeName, 'Evos');
  assert.equal(merchants[0].totalAmount, 150000);

  const categories = computeCategoryAggregates(receipts);
  assert.equal(categories[0].category, 'Kafe va restoran');
  assert.equal(categories[0].totalAmount, 150000);

  const budgets = computeBudgetStatuses(categories, {
    'Kafe va restoran': 120000,
    'Ichimliklar': 80000,
    'Oziq-ovqat': 100000,
  });
  assert.equal(budgets[0].category, 'Kafe va restoran');
  assert.equal(budgets[0].status, 'exceeded');
  assert.equal(budgets[1].category, 'Ichimliklar');
  assert.equal(budgets[1].status, 'warning');
  assert.equal(budgets[2].status, 'normal');
});

test('detectDuplicateReceipt detects matching receipt number or store+date+total', () => {
  const existing: ReceiptRecord[] = [
    {
      id: 10,
      storeName: 'Korzinka Supermarket',
      receiptDate: '2026-12-05',
      receiptNumber: '482103-09',
      currency: 'UZS',
      totalAmount: 83000,
      primaryCategory: 'Oziq-ovqat',
      sourceType: 'ocr',
      items: [],
    },
  ];

  assert.ok(
    detectDuplicateReceipt(
      { storeName: 'korzinka supermarket', receiptDate: '2026-12-06', receiptNumber: '482103-09', totalAmount: 90000 },
      existing,
    ),
  );
  assert.ok(
    detectDuplicateReceipt(
      { storeName: 'Korzinka Supermarket', receiptDate: '2026-12-05', totalAmount: 83000 },
      existing,
    ),
  );
  assert.equal(
    detectDuplicateReceipt(
      { storeName: 'Korzinka Supermarket', receiptDate: '2026-12-05', totalAmount: 83000 },
      existing,
      10,
    ),
    null,
  );
  assert.equal(
    detectDuplicateReceipt(
      { storeName: 'Havas Market', receiptDate: '2026-12-05', totalAmount: 83000 },
      existing,
    ),
    null,
  );
});

test('buildReceiptsCsv escapes commas and quotes with UTF-8 BOM and buildReceiptsJson serializes cleanly', () => {
  const receipts: ReceiptRecord[] = [
    {
      id: 7,
      storeName: 'Market, "Plus"',
      receiptDate: '2026-12-01',
      currency: 'UZS',
      totalAmount: 15000,
      primaryCategory: 'Oziq-ovqat',
      sourceType: 'manual',
      items: [
        { id: 1, name: 'Olma, qizil', quantity: 1, unitPrice: 15000, totalPrice: 15000, category: 'Oziq-ovqat' },
      ],
    },
  ];
  const csv = buildReceiptsCsv(receipts, 'items');
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('"Market, ""Plus"""'), true);
  assert.equal(csv.includes('"Olma, qizil"'), true);

  const json = buildReceiptsJson(receipts);
  const parsed = JSON.parse(json) as ReceiptRecord[];
  assert.equal(parsed[0].storeName, 'Market, "Plus"');
});

