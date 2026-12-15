import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Cpu,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ScanLine,
  X,
} from 'lucide-react';
import { BudgetAndMerchantsPanel } from './components/BudgetAndMerchantsPanel.tsx';
import { CategoryBreakdown } from './components/CategoryBreakdown.tsx';
import { MonthlyChart } from './components/MonthlyChart.tsx';
import { PipelineArchitecture } from './components/PipelineArchitecture.tsx';
import { ReceiptHistory } from './components/ReceiptHistory.tsx';
import { ReceiptScanner } from './components/ReceiptScanner.tsx';
import { INITIAL_DEMO_RECEIPTS } from './data/demoData.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { BudgetMap, ExpenseCategory, ReceiptInput, ReceiptRecord } from './types/receipt.ts';
import {
  computeCategoryAggregates,
  computeMerchantAggregates,
  computeMonthOverMonthDelta,
  computeMonthlyAggregates,
  formatCurrency,
  formatMonthLabel,
} from './utils/receiptParser.ts';

type NavTab = 'overview' | 'scanner' | 'history' | 'architecture';

const LOCAL_STORAGE_KEY = 'chektahlil_demo_receipts_v1';
const BUDGETS_STORAGE_KEY = 'chektahlil_category_budgets_v1';

const DEFAULT_BUDGETS: BudgetMap = {
  'Oziq-ovqat': 350000,
  'Transport': 250000,
  'Kafe va restoran': 150000,
  'Dorixona': 100000,
};

function loadLocalReceipts(): ReceiptRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return INITIAL_DEMO_RECEIPTS;
    const parsed = JSON.parse(raw) as ReceiptRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEMO_RECEIPTS;
  } catch {
    return INITIAL_DEMO_RECEIPTS;
  }
}

function loadBudgets(): BudgetMap {
  try {
    const raw = localStorage.getItem(BUDGETS_STORAGE_KEY);
    if (!raw) return DEFAULT_BUDGETS;
    const parsed = JSON.parse(raw) as BudgetMap;
    return parsed && typeof parsed === 'object' ? parsed : DEFAULT_BUDGETS;
  } catch {
    return DEFAULT_BUDGETS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [receipts, setReceipts] = useState<ReceiptRecord[]>(() => loadLocalReceipts());
  const [budgets, setBudgets] = useState<BudgetMap>(() => loadBudgets());
  const [isLoadingReceipts, setIsLoadingReceipts] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | 'Barchasi'>('Barchasi');
  const [selectedMonth, setSelectedMonth] = useState<string | 'Barchasi'>('Barchasi');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setIsLoadingReceipts(true);
        setDbError(null);
        try {
          const res = await authFetch('/api/receipts');
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Cheklarni yuklashda xatolik.');
          }
          setReceipts(data.receipts ?? []);
        } catch (err: unknown) {
          setDbError(
            err instanceof Error ? err.message : 'PostgreSQL bazasidan ma’lumot olishda xatolik.',
          );
        } finally {
          setIsLoadingReceipts(false);
        }
      } else {
        setReceipts(loadLocalReceipts());
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user && authReady) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(receipts));
      } catch {
        // Ignore quota errors
      }
    }
  }, [receipts, user, authReady]);

  const handleUpdateBudgets = (next: BudgetMap) => {
    setBudgets(next);
    try {
      localStorage.setItem(BUDGETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'Google orqali kirishda xatolik yuz berdi.',
      );
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setDbError(null);
  };

  const handleResetDemoData = () => {
    setReceipts(INITIAL_DEMO_RECEIPTS);
    setSelectedCategory('Barchasi');
    setSelectedMonth('Barchasi');
  };

  const handleImportDemoToPostgres = async () => {
    if (!user) return;
    setIsSaving(true);
    setDbError(null);
    try {
      const res = await authFetch('/api/receipts/import', {
        method: 'POST',
        body: JSON.stringify({ receipts: INITIAL_DEMO_RECEIPTS }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Importda xatolik.');
      setReceipts((prev) => [...(data.receipts ?? []), ...prev]);
    } catch (err: unknown) {
      setDbError(err instanceof Error ? err.message : 'Namunalarni import qilishda xatolik.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveReceipt = async (input: ReceiptInput) => {
    setIsSaving(true);
    setDbError(null);
    try {
      if (user) {
        const res = await authFetch('/api/receipts', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Bazaga saqlashda xatolik.');
        setReceipts((prev) => [data.receipt, ...prev]);
      } else {
        const nextId = receipts.reduce((max, r) => Math.max(max, r.id), 100) + 1;
        const localRecord: ReceiptRecord = {
          ...input,
          id: nextId,
          createdAt: new Date().toISOString(),
          items: input.items.map((item, idx) => ({
            ...item,
            id: nextId * 100 + idx + 1,
            receiptId: nextId,
          })),
        };
        setReceipts((prev) => [localRecord, ...prev]);
      }
    } catch (err: unknown) {
      setDbError(err instanceof Error ? err.message : 'Chekni saqlashda xatolik.');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateReceipt = async (id: number, input: ReceiptInput) => {
    setDbError(null);
    if (user) {
      const res = await authFetch(`/api/receipts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Chekni yangilashda xatolik.';
        setDbError(msg);
        throw new Error(msg);
      }
      setReceipts((prev) => prev.map((r) => (r.id === id ? data.receipt : r)));
    } else {
      setReceipts((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                ...input,
                items: input.items.map((item, idx) => ({
                  ...item,
                  id: r.items[idx]?.id ?? id * 100 + idx + 1,
                  receiptId: id,
                })),
              }
            : r,
        ),
      );
    }
  };

  const handleDeleteReceipt = async (id: number) => {
    setDbError(null);
    if (user) {
      const res = await authFetch(`/api/receipts/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setDbError(data.error || 'Chekni o‘chirishda xatolik.');
        return;
      }
    }
    setReceipts((prev) => prev.filter((r) => r.id !== id));
  };

  const monthlyData = computeMonthlyAggregates(receipts);
  const availableMonths = monthlyData.map((m) => m.monthKey).reverse();
  const momDelta = computeMonthOverMonthDelta(monthlyData);

  const scopedReceipts =
    selectedMonth === 'Barchasi'
      ? receipts
      : receipts.filter((r) => (r.receiptDate || '').startsWith(selectedMonth));

  const categoryData = computeCategoryAggregates(scopedReceipts);
  const merchantData = computeMerchantAggregates(scopedReceipts);
  const totalSpend = scopedReceipts.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
  const averageReceipt = scopedReceipts.length > 0 ? totalSpend / scopedReceipts.length : 0;
  const topCategory = categoryData[0]?.category ?? '—';
  const periodLabel =
    selectedMonth === 'Barchasi' ? 'Barcha oylar' : formatMonthLabel(selectedMonth);

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
    { id: 'scanner', label: 'Chek skaneri', icon: ScanLine },
    { id: 'history', label: 'Xarajatlar tarixi', icon: History },
    { id: 'architecture', label: 'Arxitektura', icon: Cpu },
  ];

  const activeTitle = navItems.find((item) => item.id === activeTab)?.label ?? 'Umumiy ko‘rinish';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-5 border-b border-slate-200">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            ChekTahlil
          </a>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Asosiy navigatsiya">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Auth & Persistence Footer in Sidebar */}
        <div className="border-t border-slate-200 p-4 space-y-3">
          {user ? (
            <div className="space-y-2">
              <div className="text-xs text-slate-500">PostgreSQL hisobi</div>
              <div className="text-xs font-medium text-slate-900 truncate" title={user.email ?? ''}>
                {user.email}
              </div>
              {receipts.length === 0 && !isLoadingReceipts && (
                <button
                  type="button"
                  onClick={handleImportDemoToPostgres}
                  disabled={isSaving}
                  className="w-full rounded-md border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                >
                  Namunalarni yuklash
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Chiqish
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                Bazaga saqlash uchun hisobga kiring
              </div>
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                Google bilan kirish
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
              <span className="text-lg font-bold tracking-tight text-slate-900">ChekTahlil</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Menyuni yopish"
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Chiqish ({user.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Google bilan kirish
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 sm:gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Navigatsiya menyusini ochish"
              className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 whitespace-nowrap truncate">
              {activeTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 sm:px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span className="sm:hidden">Skanerlash</span>
              <span className="hidden sm:inline">Yangi chek skanerlash</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto space-y-6">
          {/* Error / Auth Notice */}
          {(authError || dbError) && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              {authError || dbError}
            </div>
          )}

          {!user && authReady && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
              <span>
                Namoyish rejimi faol · Cheklar brauzer xotirasida saqlanadi. Cloud SQL PostgreSQL bazasiga saqlash uchun Google hisobingiz bilan kiring.
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleResetDemoData}
                  className="text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap"
                >
                  Namunalarni tiklash
                </button>
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap"
                >
                  Google bilan kirish
                </button>
              </div>
            </div>
          )}

          {/* KPI Summary Strip */}
          {activeTab !== 'architecture' && (
            <section
              aria-label="Asosiy ko‘rsatkichlar"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            >
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">
                  Jami xarajat {selectedMonth !== 'Barchasi' ? `(${periodLabel})` : ''}
                </div>
                <div
                  data-testid="kpi-total-spend"
                  className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums"
                >
                  {formatCurrency(totalSpend, 'UZS')}
                </div>
                {selectedMonth === 'Barchasi' && momDelta.deltaPercent !== null && (
                  <div className="mt-1 text-[11px] text-slate-500">
                    Oxirgi oy ({momDelta.latest?.label}):{' '}
                    <span
                      className={`font-mono font-medium ${
                        momDelta.deltaPercent > 0 ? 'text-amber-700' : 'text-teal-700'
                      }`}
                    >
                      {momDelta.deltaPercent > 0 ? `+${momDelta.deltaPercent}%` : `${momDelta.deltaPercent}%`}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">Skanerlangan cheklar</div>
                <div
                  data-testid="kpi-receipt-count"
                  className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums"
                >
                  {scopedReceipts.length} ta
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {merchantData.length} ta do‘kon · {periodLabel}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">O‘rtacha chek summasi</div>
                <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatCurrency(averageReceipt, 'UZS')}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {scopedReceipts.reduce((sum, r) => sum + r.items.length, 0)} ta mahsulot jami
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">Yetakchi kategoriya</div>
                <div className="mt-1.5 text-lg font-bold text-slate-900 truncate">
                  {topCategory}
                </div>
                {categoryData[0] && (
                  <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                    Ulushi: {categoryData[0].sharePercent}%
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Active Tab Viewport */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
                  <MonthlyChart
                    data={monthlyData}
                    selectedMonth={selectedMonth}
                    onSelectMonth={setSelectedMonth}
                  />
                </div>
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
                  <CategoryBreakdown
                    categories={categoryData}
                    selectedCategory={selectedCategory}
                    onSelectCategory={setSelectedCategory}
                  />
                </div>
              </div>

              <BudgetAndMerchantsPanel
                categories={categoryData}
                merchants={merchantData}
                budgets={budgets}
                onUpdateBudgets={handleUpdateBudgets}
                periodLabel={periodLabel}
              />

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-slate-500" />
                    <h2 className="text-base font-semibold text-slate-900">So‘nggi cheklar</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2"
                  >
                    Barchasini ochish
                  </button>
                </div>
                <ReceiptHistory
                  receipts={receipts}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  availableMonths={availableMonths}
                  onUpdateReceipt={handleUpdateReceipt}
                  onDeleteReceipt={handleDeleteReceipt}
                  isLoading={isLoadingReceipts}
                />
              </div>
            </div>
          )}

          {activeTab === 'scanner' && (
            <ReceiptScanner
              onSaveReceipt={handleSaveReceipt}
              existingReceipts={receipts}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'history' && (
            <ReceiptHistory
              receipts={receipts}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              availableMonths={availableMonths}
              onUpdateReceipt={handleUpdateReceipt}
              onDeleteReceipt={handleDeleteReceipt}
              isLoading={isLoadingReceipts}
            />
          )}

          {activeTab === 'architecture' && <PipelineArchitecture />}
        </main>
      </div>
    </div>
  );
}
