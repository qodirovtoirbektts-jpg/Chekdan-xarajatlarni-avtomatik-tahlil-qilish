import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceiptsCsv,
  classifyExpenseItem,
  computeCategoryAggregates,
  computeMonthlyAggregates,
  determinePrimaryCategory,
  parseReceiptText,
} from './receiptParser.ts';
import type { ReceiptRecord } from '../types/receipt.ts';

test('classifyExpenseItem matches Uzbek and English product keywords and store context', () => {
  assert.equal(classifyExpenseItem('Milk 1L', 'Korzinka').category, 'Oziq-ovqat');
  assert.equal(classifyExpenseItem('Paracetamol 500mg', 'Oqsaroy').category, 'Dorixona');
  assert.equal(classifyExpenseItem('Lavash Classic', 'Evos Bistro').category, 'Kafe va restoran');
  assert.equal(classifyExpenseItem('Chortoq Mineral Suv', 'Havas').category, 'Ichimliklar');
  assert.equal(classifyExpenseItem('Maxsus tozalagich', 'Makro').category, 'Oziq-ovqat');
  assert.equal(classifyExpenseItem('Domestos gel', 'Makro').category, 'Maishiy kimyo');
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

test('parseReceiptText parses dot-leader and multiplier lines', () => {
  const sample = `
EVOS BISTRO
Date: 08.12.2026
Order #98765
Lavash Classic (1) ..... 32,000
Americano Coffee 2 x 18000 = 36000
Jami: 68 000 so'm
`;
  const parsed = parseReceiptText(sample);
  assert.equal(parsed.storeName, 'EVOS BISTRO');
  assert.equal(parsed.receiptDate, '2026-12-08');
  assert.equal(parsed.receiptNumber, '98765');
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].totalPrice, 32000);
  assert.equal(parsed.items[1].quantity, 2);
  assert.equal(parsed.items[1].totalPrice, 36000);
  assert.equal(parsed.totalAmount, 68000);
});

test('determinePrimaryCategory picks highest-spend category', () => {
  const cat = determinePrimaryCategory([
    { category: 'Ichimliklar', totalPrice: 12000 },
    { category: 'Oziq-ovqat', totalPrice: 75000 },
  ]);
  assert.equal(cat, 'Oziq-ovqat');
});

test('computeMonthlyAggregates and computeCategoryAggregates summarize receipts', () => {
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
      totalAmount: 50000,
      primaryCategory: 'Kafe va restoran',
      sourceType: 'ocr',
      items: [
        { id: 3, name: 'Lavash', quantity: 1, unitPrice: 50000, totalPrice: 50000, category: 'Kafe va restoran' },
      ],
    },
  ];

  const monthly = computeMonthlyAggregates(receipts);
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].monthKey, '2026-11');
  assert.equal(monthly[0].totalAmount, 100000);
  assert.equal(monthly[1].monthKey, '2026-12');
  assert.equal(monthly[1].totalAmount, 50000);

  const categories = computeCategoryAggregates(receipts);
  assert.equal(categories[0].category, 'Ichimliklar');
  assert.equal(categories[0].totalAmount, 70000);
  assert.equal(categories[1].category, 'Kafe va restoran');
});

test('buildReceiptsCsv escapes commas and quotes with UTF-8 BOM', () => {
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
});
