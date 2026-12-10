import type { ReceiptInput, ReceiptRecord } from '../types/receipt.ts';

export interface SampleReceiptPreset {
  id: string;
  label: string;
  merchant: string;
  imagePath: string;
  recommendedAngle: number;
  fallbackParsed: ReceiptInput;
}

export const SAMPLE_RECEIPT_PRESETS: SampleReceiptPreset[] = [
  {
    id: 'korzinka',
    label: 'Korzinka Supermarket',
    merchant: 'Oziq-ovqat cheki (4° qiyshiq)',
    imagePath: '/src/assets/images/sample_receipt_grocery_1796878840854.jpg',
    recommendedAngle: -4,
    fallbackParsed: {
      storeName: 'KORZINKA SUPERMARKET',
      receiptDate: '2026-12-05',
      receiptNumber: '482103-09',
      currency: 'UZS',
      totalAmount: 83000,
      primaryCategory: 'Oziq-ovqat',
      sourceType: 'ocr',
      rawOcrText:
        'KORZINKA SUPERMARKET\nDate: 2026-12-05\nReceipt #: 482103-09\nMilk 1L | 1 | 14500\nNon Bread | 1 | 4500\nApples (KG) | 2 | 28000\nCheese | 1 | 36000\nTOTAL 83000 UZS',
      items: [
        { name: 'Milk 1L', quantity: 1, unitPrice: 14500, totalPrice: 14500, category: 'Oziq-ovqat', classificationMethod: 'rule' },
        { name: 'Non Bread', quantity: 1, unitPrice: 4500, totalPrice: 4500, category: 'Oziq-ovqat', classificationMethod: 'rule' },
        { name: 'Apples (KG)', quantity: 2, unitPrice: 14000, totalPrice: 28000, category: 'Oziq-ovqat', classificationMethod: 'rule' },
        { name: 'Cheese', quantity: 1, unitPrice: 36000, totalPrice: 36000, category: 'Oziq-ovqat', classificationMethod: 'rule' },
      ],
    },
  },
  {
    id: 'oqsaroy',
    label: 'Oqsaroy Dorixona',
    merchant: 'Dorixona cheki (3° qiyshiq)',
    imagePath: '/src/assets/images/sample_receipt_pharmacy_1796878841535.jpg',
    recommendedAngle: -3,
    fallbackParsed: {
      storeName: 'OQSAROY DORIXONA',
      receiptDate: '2026-12-07',
      receiptNumber: 'DOR-7741',
      currency: 'UZS',
      totalAmount: 54500,
      primaryCategory: 'Dorixona',
      sourceType: 'ocr',
      rawOcrText:
        'OQSAROY DORIXONA\nDate: 2026-12-07\nParacetamol 12000 UZS\nVitamin C 34000 UZS\nMedical Mask 8500 UZS\nTOTAL: 54500 UZS',
      items: [
        { name: 'Paracetamol', quantity: 1, unitPrice: 12000, totalPrice: 12000, category: 'Dorixona', classificationMethod: 'rule' },
        { name: 'Vitamin C', quantity: 1, unitPrice: 34000, totalPrice: 34000, category: 'Dorixona', classificationMethod: 'rule' },
        { name: 'Medical Mask', quantity: 1, unitPrice: 8500, totalPrice: 8500, category: 'Dorixona', classificationMethod: 'rule' },
      ],
    },
  },
  {
    id: 'evos',
    label: 'Evos Bistro',
    merchant: 'Kafe va restoran cheki',
    imagePath: '/src/assets/images/sample_receipt_cafe_1796878841551.jpg',
    recommendedAngle: 0,
    fallbackParsed: {
      storeName: 'EVOS BISTRO',
      receiptDate: '2026-12-08',
      receiptNumber: '98765',
      currency: 'UZS',
      totalAmount: 66000,
      primaryCategory: 'Kafe va restoran',
      sourceType: 'ocr',
      rawOcrText:
        'EVOS BISTRO\nDate: 2026-12-08\nOrder #98765\nLavash Classic (1) ..... 32,000\nAmericano Coffee (1) ... 18,000\nFrench Fries (1) ....... 16,000\nTotal Amount (UZS)...66,000 UZS',
      items: [
        { name: 'Lavash Classic', quantity: 1, unitPrice: 32000, totalPrice: 32000, category: 'Kafe va restoran', classificationMethod: 'rule' },
        { name: 'Americano Coffee', quantity: 1, unitPrice: 18000, totalPrice: 18000, category: 'Kafe va restoran', classificationMethod: 'rule' },
        { name: 'French Fries', quantity: 1, unitPrice: 16000, totalPrice: 16000, category: 'Kafe va restoran', classificationMethod: 'rule' },
      ],
    },
  },
];

export const INITIAL_DEMO_RECEIPTS: ReceiptRecord[] = [
  {
    id: 105,
    storeName: 'EVOS BISTRO',
    receiptDate: '2026-12-08',
    receiptNumber: '98765',
    currency: 'UZS',
    totalAmount: 66000,
    primaryCategory: 'Kafe va restoran',
    sourceType: 'ocr',
    preprocessingSummary: 'Deskew 0° · Kontrast 125% · Oq-qora',
    rawOcrText:
      'EVOS BISTRO\nDate: 2026-12-08\nLavash Classic (1) ..... 32,000\nAmericano Coffee (1) ... 18,000\nFrench Fries (1) ....... 16,000\nTotal: 66,000 UZS',
    items: [
      { id: 1001, name: 'Lavash Classic', quantity: 1, unitPrice: 32000, totalPrice: 32000, category: 'Kafe va restoran', classificationMethod: 'rule' },
      { id: 1002, name: 'Americano Coffee', quantity: 1, unitPrice: 18000, totalPrice: 18000, category: 'Kafe va restoran', classificationMethod: 'rule' },
      { id: 1003, name: 'French Fries', quantity: 1, unitPrice: 16000, totalPrice: 16000, category: 'Kafe va restoran', classificationMethod: 'rule' },
    ],
  },
  {
    id: 104,
    storeName: 'OQSAROY DORIXONA',
    receiptDate: '2026-12-07',
    receiptNumber: 'DOR-7741',
    currency: 'UZS',
    totalAmount: 54500,
    primaryCategory: 'Dorixona',
    sourceType: 'ocr',
    preprocessingSummary: 'Deskew -3° · Kontrast 135% · Binarlashtirish',
    rawOcrText:
      'OQSAROY DORIXONA\nDate: 2026-12-07\nParacetamol 12000 UZS\nVitamin C 34000 UZS\nMedical Mask 8500 UZS\nTOTAL: 54500 UZS',
    items: [
      { id: 1004, name: 'Paracetamol', quantity: 1, unitPrice: 12000, totalPrice: 12000, category: 'Dorixona', classificationMethod: 'rule' },
      { id: 1005, name: 'Vitamin C', quantity: 1, unitPrice: 34000, totalPrice: 34000, category: 'Dorixona', classificationMethod: 'rule' },
      { id: 1006, name: 'Medical Mask', quantity: 1, unitPrice: 8500, totalPrice: 8500, category: 'Dorixona', classificationMethod: 'rule' },
    ],
  },
  {
    id: 103,
    storeName: 'KORZINKA SUPERMARKET',
    receiptDate: '2026-12-05',
    receiptNumber: '482103-09',
    currency: 'UZS',
    totalAmount: 83000,
    primaryCategory: 'Oziq-ovqat',
    sourceType: 'ocr',
    preprocessingSummary: 'Deskew -4° · Kontrast 120% · Denoise',
    rawOcrText:
      'KORZINKA SUPERMARKET\nDate: 2026-12-05\nMilk 1L | 1 | 14500\nNon Bread | 1 | 4500\nApples (KG) | 2 | 28000\nCheese | 1 | 36000\nTOTAL 83000 UZS',
    items: [
      { id: 1007, name: 'Milk 1L', quantity: 1, unitPrice: 14500, totalPrice: 14500, category: 'Oziq-ovqat', classificationMethod: 'rule' },
      { id: 1008, name: 'Non Bread', quantity: 1, unitPrice: 4500, totalPrice: 4500, category: 'Oziq-ovqat', classificationMethod: 'rule' },
      { id: 1009, name: 'Apples (KG)', quantity: 2, unitPrice: 14000, totalPrice: 28000, category: 'Oziq-ovqat', classificationMethod: 'rule' },
      { id: 1010, name: 'Cheese', quantity: 1, unitPrice: 36000, totalPrice: 36000, category: 'Oziq-ovqat', classificationMethod: 'rule' },
    ],
  },
  {
    id: 102,
    storeName: 'MAKRO EXPRESS',
    receiptDate: '2026-11-22',
    receiptNumber: 'MK-11904',
    currency: 'UZS',
    totalAmount: 142000,
    primaryCategory: 'Oziq-ovqat',
    sourceType: 'ocr',
    preprocessingSummary: 'Deskew 1° · Kontrast 115%',
    items: [
      { id: 1011, name: 'Tovuq go‘shti 1.5kg', quantity: 1, unitPrice: 54000, totalPrice: 54000, category: 'Oziq-ovqat', classificationMethod: 'rule' },
      { id: 1012, name: 'Ariel kir yuvish kukuni', quantity: 1, unitPrice: 48000, totalPrice: 48000, category: 'Maishiy kimyo', classificationMethod: 'rule' },
      { id: 1013, name: 'Chortoq mineral suv 6x', quantity: 6, unitPrice: 6667, totalPrice: 40000, category: 'Ichimliklar', classificationMethod: 'rule' },
    ],
  },
  {
    id: 101,
    storeName: 'LUKOIL AZS #12',
    receiptDate: '2026-10-18',
    receiptNumber: 'AZS-3029',
    currency: 'UZS',
    totalAmount: 220000,
    primaryCategory: 'Transport',
    sourceType: 'ocr',
    preprocessingSummary: 'Kontrast 130% · Oq-qora',
    items: [
      { id: 1014, name: 'AI-95 Benzin 20L', quantity: 20, unitPrice: 11000, totalPrice: 220000, category: 'Transport', classificationMethod: 'rule' },
    ],
  },
  {
    id: 100,
    storeName: 'TEXNOMART CHILONZOR',
    receiptDate: '2026-09-29',
    receiptNumber: 'TM-5518',
    currency: 'UZS',
    totalAmount: 115000,
    primaryCategory: 'Texnika',
    sourceType: 'text',
    items: [
      { id: 1015, name: 'USB-C Tez quvvatlash kabeli', quantity: 1, unitPrice: 65000, totalPrice: 65000, category: 'Texnika', classificationMethod: 'rule' },
      { id: 1016, name: 'Sichqoncha simsiz', quantity: 1, unitPrice: 50000, totalPrice: 50000, category: 'Texnika', classificationMethod: 'rule' },
    ],
  },
];
