export const EXPENSE_CATEGORIES = [
  'Oziq-ovqat',
  'Ichimliklar',
  'Kafe va restoran',
  'Dorixona',
  'Maishiy kimyo',
  'Transport',
  'Texnika',
  'Boshqa',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface ReceiptItemInput {
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  category: ExpenseCategory;
  classificationMethod?: 'rule' | 'ml' | 'manual';
}

export interface ReceiptItemRecord extends ReceiptItemInput {
  id: number;
  receiptId?: number;
}

export interface ReceiptInput {
  storeName: string;
  receiptDate: string; // YYYY-MM-DD
  receiptNumber?: string;
  currency: string;
  totalAmount: number;
  subtotalAmount?: number;
  taxAmount?: number;
  discountAmount?: number;
  primaryCategory: ExpenseCategory;
  rawOcrText?: string;
  preprocessingSummary?: string;
  sourceType: 'ocr' | 'text' | 'manual';
  items: ReceiptItemInput[];
}

export interface ReceiptRecord extends ReceiptInput {
  id: number;
  createdAt?: string;
  items: ReceiptItemRecord[];
}

export interface PreprocessingSettings {
  angleDeg: number; // -15 to +15
  contrast: number; // 50 to 200 (%)
  brightness: number; // 70 to 140 (%)
  grayscale: boolean;
  denoise: boolean;
  sharpen: boolean;
  threshold: boolean;
  thresholdLevel: number; // 90 to 210
}

export interface MonthlyAggregate {
  monthKey: string; // YYYY-MM
  label: string;
  totalAmount: number;
  receiptCount: number;
}

export interface CategoryAggregate {
  category: ExpenseCategory;
  totalAmount: number;
  itemCount: number;
  receiptCount: number;
  sharePercent: number;
}

export interface MerchantAggregate {
  storeName: string;
  totalAmount: number;
  receiptCount: number;
  averageAmount: number;
  primaryCategory: ExpenseCategory;
}

export type BudgetMap = Partial<Record<ExpenseCategory, number>>;

export interface BudgetStatus {
  category: ExpenseCategory;
  spent: number;
  limit: number;
  percentUsed: number;
  status: 'normal' | 'warning' | 'exceeded';
}

