import type { CategoryAggregate, ExpenseCategory } from '../types/receipt.ts';
import { formatCurrency } from '../utils/receiptParser.ts';

interface CategoryBreakdownProps {
  categories: CategoryAggregate[];
  selectedCategory: ExpenseCategory | 'Barchasi';
  onSelectCategory: (category: ExpenseCategory | 'Barchasi') => void;
  currency?: string;
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Oziq-ovqat': '#0f766e',
  'Kafe va restoran': '#0284c7',
  'Dorixona': '#dc2626',
  'Ichimliklar': '#0d9488',
  'Maishiy kimyo': '#4f46e5',
  'Transport': '#d97706',
  'Texnika': '#334155',
  'Boshqa': '#64748b',
};

export function CategoryBreakdown({
  categories,
  selectedCategory,
  onSelectCategory,
  currency = 'UZS',
}: CategoryBreakdownProps) {
  if (categories.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 p-6 text-center">
        <div>
          <p className="text-sm font-medium text-slate-700">Kategoriya statistikasi mavjud emas</p>
          <p className="mt-1 text-xs text-slate-500">Mahsulotlar ajratilganda har bir yo‘nalish ulushi ko‘rinadi.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Kategoriya statistikasi</h3>
          <p className="text-xs text-slate-500">Filtrlash uchun istalgan kategoriyani bosing</p>
        </div>
        {selectedCategory !== 'Barchasi' && (
          <button
            type="button"
            onClick={() => onSelectCategory('Barchasi')}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Barchasini ko‘rsatish
          </button>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.category;
          const barColor = CATEGORY_COLORS[cat.category] ?? '#0f766e';
          return (
            <button
              key={cat.category}
              type="button"
              onClick={() => onSelectCategory(isSelected ? 'Barchasi' : cat.category)}
              className={`w-full py-2.5 px-2 -mx-2 rounded-md text-left transition-colors ${
                isSelected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="text-sm font-medium text-slate-900 truncate">{cat.category}</span>
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    {cat.itemCount} mahsulot · {cat.sharePercent}%
                  </span>
                </div>
                <span className="font-mono text-sm font-medium text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {formatCurrency(cat.totalAmount, currency)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                <div
                  className="h-full rounded-sm transition-all duration-200"
                  style={{
                    width: `${Math.max(3, cat.sharePercent)}%`,
                    backgroundColor: barColor,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
