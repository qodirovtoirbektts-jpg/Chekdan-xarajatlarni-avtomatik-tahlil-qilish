import { useState } from 'react';
import { SlidersHorizontal, Store } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type BudgetMap,
  type CategoryAggregate,
  type ExpenseCategory,
  type MerchantAggregate,
} from '../types/receipt.ts';
import { computeBudgetStatuses, formatCurrency } from '../utils/receiptParser.ts';

interface BudgetAndMerchantsPanelProps {
  categories: CategoryAggregate[];
  merchants: MerchantAggregate[];
  budgets: BudgetMap;
  onUpdateBudgets: (next: BudgetMap) => void;
  periodLabel: string;
}

export function BudgetAndMerchantsPanel({
  categories,
  merchants,
  budgets,
  onUpdateBudgets,
  periodLabel,
}: BudgetAndMerchantsPanelProps) {
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [draftBudgets, setDraftBudgets] = useState<BudgetMap>(budgets);

  const statuses = computeBudgetStatuses(categories, budgets);

  const handleOpenEdit = () => {
    setDraftBudgets(budgets);
    setEditingBudgets((v) => !v);
  };

  const handleSaveBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateBudgets(draftBudgets);
    setEditingBudgets(false);
  };

  const handleDraftChange = (cat: ExpenseCategory, rawValue: string) => {
    const val = Number.parseFloat(rawValue);
    setDraftBudgets((prev) => ({
      ...prev,
      [cat]: Number.isFinite(val) && val > 0 ? val : undefined,
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Category Budget Tracker */}
      <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Byudjet nazorati</h3>
            <p className="text-xs text-slate-500">
              {periodLabel} · Kategoriyalar bo‘yicha xarajat limitlari
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenEdit}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {editingBudgets ? 'Bekor qilish' : 'Limitlarni sozlash'}
          </button>
        </div>

        {editingBudgets ? (
          <form onSubmit={handleSaveBudgets} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat}>
                  <label
                    htmlFor={`budget-${cat}`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    {cat} (UZS)
                  </label>
                  <input
                    id={`budget-${cat}`}
                    type="number"
                    min={0}
                    step={10000}
                    value={draftBudgets[cat] ?? ''}
                    onChange={(e) => handleDraftChange(cat, e.target.value)}
                    placeholder="Cheklanmagan"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                Limitlarni saqlash
              </button>
            </div>
          </form>
        ) : statuses.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
            Hali byudjet limitlari belgilanmagan. “Limitlarni sozlash” tugmasi orqali oylik chegara qo‘ying.
          </div>
        ) : (
          <div className="space-y-3.5">
            {statuses.map((item) => {
              const barColor =
                item.status === 'exceeded'
                  ? '#dc2626'
                  : item.status === 'warning'
                    ? '#d97706'
                    : '#0f766e';
              const statusLabel =
                item.status === 'exceeded'
                  ? 'Limit oshdi'
                  : item.status === 'warning'
                    ? 'Chegaraga yaqin'
                    : 'Me’yorida';

              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-medium text-slate-900 truncate">{item.category}</span>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap ${
                          item.status === 'exceeded'
                            ? 'text-red-700'
                            : item.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {statusLabel} ({item.percentUsed}%)
                      </span>
                    </div>
                    <span className="font-mono text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                      {formatCurrency(item.spent, 'UZS')} / {formatCurrency(item.limit, 'UZS')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className="h-full rounded-sm transition-all duration-200"
                      style={{
                        width: `${Math.min(100, Math.max(2, item.percentUsed))}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Top Merchants Breakdown */}
      <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Eng ko‘p xarajat qilingan do‘konlar</h3>
            <p className="text-xs text-slate-500">{periodLabel} · Savdo nuqtalari kesimi</p>
          </div>
          <Store className="h-4 w-4 text-slate-400 shrink-0" />
        </div>

        {merchants.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
            Tanlangan davr uchun do‘konlar kesimida ma’lumot mavjud emas.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {merchants.slice(0, 5).map((m) => (
              <div key={m.storeName} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{m.storeName}</div>
                  <div className="text-xs text-slate-500">
                    {m.receiptCount} ta chek · {m.primaryCategory} · o‘rtacha{' '}
                    <span className="font-mono tabular-nums">{formatCurrency(m.averageAmount, 'UZS')}</span>
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {formatCurrency(m.totalAmount, 'UZS')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
