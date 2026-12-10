import {
  EXPENSE_CATEGORIES,
  type CategoryAggregate,
  type ExpenseCategory,
  type MonthlyAggregate,
  type ReceiptInput,
  type ReceiptItemInput,
  type ReceiptRecord,
} from '../types/receipt.ts';

const CATEGORY_RULES: Array<{
  category: ExpenseCategory;
  keywords: string[];
  storeHints?: string[];
}> = [
  {
    category: 'Dorixona',
    storeHints: ['dorixona', 'apteka', 'pharmacy', 'pharma', 'med', 'oqsaroy'],
    keywords: [
      'paracetamol',
      'paratsetamol',
      'vitamin',
      'aspirin',
      'ibuprofen',
      'analgin',
      'spirt',
      'bint',
      'mask',
      'maska',
      'niqob',
      'dori',
      'sirop',
      'tablet',
      'shprits',
      'plastir',
      'antibiotik',
      'trimol',
      'sitramon',
      'nurofen',
    ],
  },
  {
    category: 'Kafe va restoran',
    storeHints: [
      'bistro',
      'cafe',
      'kafe',
      'restoran',
      'restaurant',
      'evos',
      'oqtepa',
      'kfc',
      'wendy',
      'max way',
      'bon!',
      'safia',
      'osh',
      'pizza',
      'burger',
    ],
    keywords: [
      'lavash',
      'burger',
      'pizza',
      'pitsa',
      'fries',
      'fri',
      'americano',
      'cappuccino',
      'latte',
      'espresso',
      'shashlik',
      'somsa',
      'plov',
      'osh',
      'lagmon',
      'doner',
      'xot-dog',
      'hot dog',
      'sendvich',
      'sandwich',
      'tort',
      'desert',
      'croissant',
      'salad',
      'salat',
    ],
  },
  {
    category: 'Ichimliklar',
    keywords: [
      'suv',
      'water',
      'choy',
      'tea',
      'kofe',
      'coffee',
      'qahva',
      'cola',
      'pepsi',
      'fanta',
      'sprite',
      'sok',
      'sharbat',
      'juice',
      'nektar',
      'limonad',
      'kefir',
      'ayron',
      'mineral',
      'hydrolife',
      'nestle',
      'chortoq',
      'energy',
      'red bull',
      'fuse tea',
    ],
  },
  {
    category: 'Maishiy kimyo',
    keywords: [
      'sovun',
      'soap',
      'shampun',
      'shampoo',
      'kukun',
      'poroshok',
      'persil',
      'ariel',
      'tide',
      'fairy',
      'domestos',
      'salfetka',
      'tualet',
      'qogoz',
      'gubka',
      'pasta',
      'tish',
      'moyuvchi',
      'gel',
      'dezodorant',
      'clean',
      'detergent',
    ],
  },
  {
    category: 'Transport',
    storeHints: ['azs', 'lukoil', 'ung', 'gaz', 'metan', 'benzin', 'yandex', 'taxi', 'taksi', 'metro'],
    keywords: [
      'benzin',
      'ai-92',
      'ai-95',
      'ai-80',
      'dizel',
      'metan',
      'propan',
      'yoqilgi',
      'taksi',
      'taxi',
      'avtobus',
      'metro',
      'parkovka',
      'moyka',
      'chipta',
      'yol haqi',
    ],
  },
  {
    category: 'Texnika',
    storeHints: ['mediapark', 'texnomart', 'elmakon', 'ishonch', 'olcha'],
    keywords: [
      'kabel',
      'cable',
      'usb',
      'zaryadka',
      'charger',
      'adapter',
      'naushnik',
      'earphone',
      'batareya',
      'battery',
      'lampa',
      'lampochka',
      'fleshka',
      'flash',
      'sichqoncha',
      'mouse',
      'klaviatura',
      'rozetka',
    ],
  },
  {
    category: 'Oziq-ovqat',
    storeHints: ['korzinka', 'makro', 'havas', 'baraka', 'andalus', 'magnum', 'bozor', 'market', 'supermarket'],
    keywords: [
      'sut',
      'milk',
      'non',
      'bread',
      'olma',
      'apple',
      'apples',
      'banan',
      'banana',
      'pishloq',
      'cheese',
      'tuxum',
      'egg',
      'gosht',
      'meat',
      'tovuq',
      'chicken',
      'guruch',
      'rice',
      'un',
      'flour',
      'shakar',
      'sugar',
      'yog',
      'oil',
      'makaron',
      'kartoshka',
      'piyoz',
      'pomidor',
      'bodring',
      'qatiq',
      'yogurt',
      'saryog',
      'butter',
      'kolbasa',
      'sosiska',
      'pechenye',
      'shokolad',
    ],
  },
];

export function normalizeCategory(raw: string | undefined | null): ExpenseCategory {
  if (!raw) return 'Boshqa';
  const cleaned = raw.trim().toLowerCase();
  const exact = EXPENSE_CATEGORIES.find((cat) => cat.toLowerCase() === cleaned);
  if (exact) return exact;

  if (cleaned.includes('food') || cleaned.includes('grocer') || cleaned.includes('oziq')) {
    return 'Oziq-ovqat';
  }
  if (cleaned.includes('drink') || cleaned.includes('bever') || cleaned.includes('ichim')) {
    return 'Ichimliklar';
  }
  if (cleaned.includes('cafe') || cleaned.includes('rest') || cleaned.includes('dining') || cleaned.includes('kafe')) {
    return 'Kafe va restoran';
  }
  if (cleaned.includes('pharm') || cleaned.includes('med') || cleaned.includes('dori')) {
    return 'Dorixona';
  }
  if (cleaned.includes('clean') || cleaned.includes('house') || cleaned.includes('kimyo')) {
    return 'Maishiy kimyo';
  }
  if (cleaned.includes('trans') || cleaned.includes('fuel') || cleaned.includes('taxi')) {
    return 'Transport';
  }
  if (cleaned.includes('tech') || cleaned.includes('electr') || cleaned.includes('texnik')) {
    return 'Texnika';
  }
  return 'Boshqa';
}

export function classifyExpenseItem(
  itemName: string,
  storeName = '',
): { category: ExpenseCategory; method: 'rule' | 'ml'; confidence: number } {
  const itemLower = itemName.toLowerCase();
  const storeLower = storeName.toLowerCase();

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => itemLower.includes(kw))) {
      return { category: rule.category, method: 'rule', confidence: 0.92 };
    }
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.storeHints?.some((hint) => storeLower.includes(hint))) {
      return { category: rule.category, method: 'ml', confidence: 0.74 };
    }
  }

  return { category: 'Boshqa', method: 'rule', confidence: 0.5 };
}

export function determinePrimaryCategory(
  items: Pick<ReceiptItemInput, 'category' | 'totalPrice'>[],
  storeName = '',
): ExpenseCategory {
  if (items.length === 0) {
    return classifyExpenseItem('', storeName).category;
  }

  const totals = new Map<ExpenseCategory, number>();
  for (const item of items) {
    const prev = totals.get(item.category) ?? 0;
    totals.set(item.category, prev + (Number.isFinite(item.totalPrice) ? item.totalPrice : 0));
  }

  let bestCat: ExpenseCategory = items[0].category;
  let bestVal = -1;
  for (const [cat, val] of totals.entries()) {
    if (val > bestVal) {
      bestVal = val;
      bestCat = cat;
    }
  }
  return bestCat;
}

function parseNumericToken(token: string): number {
  const cleaned = token.replace(/[\s,](?=\d{3}(\D|$))/g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned.replace(/[^\d.]/g, ''));
  return Number.isFinite(num) ? num : 0;
}

function normalizeDateString(raw: string): string | null {
  const isoMatch = raw.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dmyMatch = raw.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return null;
}

const SKIP_LINE_REGEX =
  /^(date|sana|time|vaqt|receipt|chek|order|buyurtma|table|stol|address|manzil|item description|subtotal|tax|qqs|nds|paid|tolandi|cash|naqd|card|karta|total qty|items:|thank you|raxmat|rahmat|kelib|-{3,}|={3,}|\*{3,})/i;

const TOTAL_LINE_REGEX = /^(total|total amount|jami|итого|всего|hammasi|to['’`]?lov)/i;

export function parseReceiptText(rawText: string): ReceiptInput {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let storeName = 'Noma’lum do‘kon';
  for (const line of lines.slice(0, 4)) {
    if (
      line.length >= 2 &&
      !/^[-=*_]+$/.test(line) &&
      !normalizeDateString(line) &&
      !/^(date|time|address|receipt|tel|phone|inn|stir)/i.test(line)
    ) {
      storeName = line.replace(/\s{2,}/g, ' ');
      break;
    }
  }

  let receiptDate = new Date().toISOString().slice(0, 10);
  let receiptNumber = '';
  let currency = 'UZS';
  let parsedTotal = 0;
  const items: ReceiptItemInput[] = [];

  const fullLower = rawText.toLowerCase();
  if (fullLower.includes('$') || fullLower.includes('usd')) currency = 'USD';
  else if (fullLower.includes('rub') || fullLower.includes('₽')) currency = 'RUB';
  else if (fullLower.includes('eur') || fullLower.includes('€')) currency = 'EUR';

  for (const line of lines) {
    const maybeDate = normalizeDateString(line);
    if (maybeDate) {
      receiptDate = maybeDate;
    }

    const receiptNumMatch = line.match(/(?:receipt\s*#|chek\s*№?|order\s*#|№)\s*[:#]?\s*([A-Za-z0-9-]+)/i);
    if (receiptNumMatch && !receiptNumber) {
      receiptNumber = receiptNumMatch[1];
    }

    if (TOTAL_LINE_REGEX.test(line)) {
      const nums = line.match(/[\d\s,.]+/g);
      if (nums) {
        const candidates = nums.map(parseNumericToken).filter((n) => n > 0);
        if (candidates.length > 0) {
          parsedTotal = candidates[candidates.length - 1];
        }
      }
      continue;
    }

    if (SKIP_LINE_REGEX.test(line) || line === storeName) {
      continue;
    }

    // Pattern 1: Pipe-delimited e.g. "Milk 1L | 1 | 14500"
    if (line.includes('|')) {
      const parts = line
        .split('|')
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 3) {
        const name = parts[0];
        const qty = parseNumericToken(parts[1]) || 1;
        const price = parseNumericToken(parts[parts.length - 1]);
        if (name && price > 0) {
          const totalPrice = price;
          const unitPrice = qty > 0 ? Math.round((totalPrice / qty) * 100) / 100 : totalPrice;
          const { category, method } = classifyExpenseItem(name, storeName);
          items.push({
            name,
            quantity: qty,
            unitPrice,
            totalPrice,
            category,
            classificationMethod: method,
          });
          continue;
        }
      }
    }

    // Pattern 2: Quantity multiplier e.g. "Non Bread 2 x 4500 = 9000" or "Sut 2x12000 24000"
    const multMatch = line.match(
      /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*[xх*]\s*([\d\s,.]+?)(?:\s*=?\s*([\d\s,.]+))?(?:\s*(?:uzs|so['’`]?m|sum|usd|rub))?$/i,
    );
    if (multMatch) {
      const name = multMatch[1].replace(/[.\s]+$/, '').trim();
      const qty = parseNumericToken(multMatch[2]) || 1;
      const unitPrice = parseNumericToken(multMatch[3]);
      const explicitTotal = multMatch[4] ? parseNumericToken(multMatch[4]) : 0;
      const totalPrice = explicitTotal > 0 ? explicitTotal : Math.round(qty * unitPrice * 100) / 100;
      if (name && totalPrice > 0) {
        const { category, method } = classifyExpenseItem(name, storeName);
        items.push({
          name,
          quantity: qty,
          unitPrice: unitPrice || totalPrice,
          totalPrice,
          category,
          classificationMethod: method,
        });
        continue;
      }
    }

    // Pattern 3: Name [(qty)] [dot leaders / spaces] Price [Currency]
    const stdMatch = line.match(
      /^(.+?)\s*(?:\((\d+(?:[.,]\d+)?)\))?\s*(?:\.{2,}|\s{2,}|\t)\s*([\d][\d\s,.]*)\s*(?:uzs|so['’`]?m|sum|usd|rub|€|\$)?$/i,
    );
    if (stdMatch) {
      const name = stdMatch[1].replace(/[.\s]+$/, '').trim();
      const qty = stdMatch[2] ? parseNumericToken(stdMatch[2]) || 1 : 1;
      const totalPrice = parseNumericToken(stdMatch[3]);
      if (name && totalPrice > 0 && !/^(subtotal|tax|qqs|date|time|table|order)/i.test(name)) {
        const unitPrice = qty > 0 ? Math.round((totalPrice / qty) * 100) / 100 : totalPrice;
        const { category, method } = classifyExpenseItem(name, storeName);
        items.push({
          name,
          quantity: qty,
          unitPrice,
          totalPrice,
          category,
          classificationMethod: method,
        });
      }
    }
  }

  const computedSum = items.reduce((acc, item) => acc + item.totalPrice, 0);
  const totalAmount = parsedTotal > 0 ? parsedTotal : computedSum;
  const primaryCategory = determinePrimaryCategory(items, storeName);

  return {
    storeName,
    receiptDate,
    receiptNumber: receiptNumber || undefined,
    currency,
    totalAmount,
    primaryCategory,
    rawOcrText: rawText,
    sourceType: 'text',
    items,
  };
}

const UZ_MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number.parseInt(m, 10) - 1;
  if (idx >= 0 && idx < UZ_MONTHS.length) {
    return `${UZ_MONTHS[idx]} ${y}`;
  }
  return monthKey;
}

export function computeMonthlyAggregates(receipts: ReceiptRecord[]): MonthlyAggregate[] {
  const map = new Map<string, { totalAmount: number; receiptCount: number }>();

  for (const r of receipts) {
    const monthKey = (r.receiptDate || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    const prev = map.get(monthKey) ?? { totalAmount: 0, receiptCount: 0 };
    map.set(monthKey, {
      totalAmount: prev.totalAmount + (Number.isFinite(r.totalAmount) ? r.totalAmount : 0),
      receiptCount: prev.receiptCount + 1,
    });
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, stats]) => ({
      monthKey,
      label: formatMonthLabel(monthKey),
      totalAmount: Math.round(stats.totalAmount * 100) / 100,
      receiptCount: stats.receiptCount,
    }));
}

export function computeCategoryAggregates(receipts: ReceiptRecord[]): CategoryAggregate[] {
  const map = new Map<
    ExpenseCategory,
    { totalAmount: number; itemCount: number; receiptIds: Set<number> }
  >();

  let grandTotal = 0;

  for (const receipt of receipts) {
    if (receipt.items && receipt.items.length > 0) {
      for (const item of receipt.items) {
        const cat = normalizeCategory(item.category);
        const amount = Number.isFinite(item.totalPrice) ? item.totalPrice : 0;
        grandTotal += amount;
        const entry = map.get(cat) ?? { totalAmount: 0, itemCount: 0, receiptIds: new Set<number>() };
        entry.totalAmount += amount;
        entry.itemCount += 1;
        entry.receiptIds.add(receipt.id);
        map.set(cat, entry);
      }
    } else {
      const cat = normalizeCategory(receipt.primaryCategory);
      const amount = Number.isFinite(receipt.totalAmount) ? receipt.totalAmount : 0;
      grandTotal += amount;
      const entry = map.get(cat) ?? { totalAmount: 0, itemCount: 0, receiptIds: new Set<number>() };
      entry.totalAmount += amount;
      entry.receiptIds.add(receipt.id);
      map.set(cat, entry);
    }
  }

  return Array.from(map.entries())
    .map(([category, stats]) => ({
      category,
      totalAmount: Math.round(stats.totalAmount * 100) / 100,
      itemCount: stats.itemCount,
      receiptCount: stats.receiptIds.size,
      sharePercent: grandTotal > 0 ? Math.round((stats.totalAmount / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function formatCurrency(amount: number, currency = 'UZS'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') {
    return `$${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === 'EUR') {
    return `€${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(safe).toLocaleString('fr-FR')} ${currency}`;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildReceiptsCsv(receipts: ReceiptRecord[], mode: 'summary' | 'items' = 'items'): string {
  const BOM = '\uFEFF';
  if (mode === 'summary') {
    const header = [
      'ID',
      'Do‘kon',
      'Sana',
      'Chek raqami',
      'Asosiy kategoriya',
      'Mahsulotlar soni',
      'Jami summa',
      'Valyuta',
      'Manba',
    ];
    const rows = receipts.map((r) =>
      [
        r.id,
        r.storeName,
        r.receiptDate,
        r.receiptNumber ?? '',
        r.primaryCategory,
        r.items.length,
        r.totalAmount,
        r.currency,
        r.sourceType,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return BOM + [header.join(','), ...rows].join('\n');
  }

  const header = [
    'Chek ID',
    'Do‘kon',
    'Sana',
    'Chek raqami',
    'Mahsulot',
    'Miqdor',
    'Birlik narxi',
    'Jami narx',
    'Kategoriya',
    'Valyuta',
  ];
  const rows: string[] = [];
  for (const r of receipts) {
    if (r.items.length === 0) {
      rows.push(
        [
          r.id,
          r.storeName,
          r.receiptDate,
          r.receiptNumber ?? '',
          'Umumiy xarajat',
          1,
          r.totalAmount,
          r.totalAmount,
          r.primaryCategory,
          r.currency,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }
    for (const item of r.items) {
      rows.push(
        [
          r.id,
          r.storeName,
          r.receiptDate,
          r.receiptNumber ?? '',
          item.name,
          item.quantity,
          item.unitPrice,
          item.totalPrice,
          item.category,
          r.currency,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }
  return BOM + [header.join(','), ...rows].join('\n');
}
