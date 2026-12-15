import { useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Download,
  Eye,
  FileJson,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ReceiptInput,
  type ReceiptItemInput,
  type ReceiptRecord,
} from '../types/receipt.ts';
import {
  buildReceiptsCsv,
  buildReceiptsJson,
  classifyExpenseItem,
  determinePrimaryCategory,
  formatCurrency,
  formatMonthLabel,
} from '../utils/receiptParser.ts';

interface ReceiptHistoryProps {
  receipts: ReceiptRecord[];
  selectedCategory: ExpenseCategory | 'Barchasi';
  onSelectCategory: (cat: ExpenseCategory | 'Barchasi') => void;
  selectedMonth: string | 'Barchasi';
  onSelectMonth: (monthKey: string | 'Barchasi') => void;
  availableMonths: string[];
  onUpdateReceipt: (id: number, payload: ReceiptInput) => Promise<void>;
  onDeleteReceipt: (id: number) => Promise<void>;
  isLoading: boolean;
}

type SortField = 'date' | 'total' | 'store';
type SortDirection = 'asc' | 'desc';

export function ReceiptHistory({
  receipts,
  selectedCategory,
  onSelectCategory,
  selectedMonth,
  onSelectMonth,
  availableMonths,
  onUpdateReceipt,
  onDeleteReceipt,
  isLoading,
}: ReceiptHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const [activeReceipt, setActiveReceipt] = useState<ReceiptRecord | null>(null);
  const [isEditingModal, setIsEditingModal] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Edit modal draft fields
  const [editStoreName, setEditStoreName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNumber, setEditNumber] = useState('');
  const [editCurrency, setEditCurrency] = useState('UZS');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('Oziq-ovqat');
  const [editTotal, setEditTotal] = useState<number>(0);
  const [editItems, setEditItems] = useState<ReceiptItemInput[]>([]);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const queryLower = searchQuery.trim().toLowerCase();
  const filteredReceipts = receipts
    .filter((receipt) => {
      const matchesMonth =
        selectedMonth === 'Barchasi' || (receipt.receiptDate || '').startsWith(selectedMonth);
      if (!matchesMonth) return false;

      const matchesCategory =
        selectedCategory === 'Barchasi' ||
        receipt.primaryCategory === selectedCategory ||
        receipt.items.some((item) => item.category === selectedCategory);
      if (!matchesCategory) return false;

      if (!queryLower) return true;

      return (
        receipt.storeName.toLowerCase().includes(queryLower) ||
        (receipt.receiptNumber ?? '').toLowerCase().includes(queryLower) ||
        receipt.items.some((item) => item.name.toLowerCase().includes(queryLower))
      );
    })
    .sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'date') {
        return a.receiptDate.localeCompare(b.receiptDate) * mult || (b.id - a.id);
      }
      if (sortField === 'total') {
        return ((a.totalAmount || 0) - (b.totalAmount || 0)) * mult;
      }
      return a.storeName.localeCompare(b.storeName) * mult;
    });

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'store' ? 'asc' : 'desc');
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = (mode: 'items' | 'summary') => {
    const csvContent = buildReceiptsCsv(filteredReceipts, mode);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(csvContent, `chektahlil_${mode}_${dateStamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const jsonContent = buildReceiptsJson(filteredReceipts);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      jsonContent,
      `chektahlil_${dateStamp}.json`,
      'application/json;charset=utf-8;',
    );
  };

  const openModal = (receipt: ReceiptRecord, startInEdit = false) => {
    setActiveReceipt(receipt);
    setEditStoreName(receipt.storeName);
    setEditDate(receipt.receiptDate);
    setEditNumber(receipt.receiptNumber ?? '');
    setEditCurrency(receipt.currency || 'UZS');
    setEditCategory(receipt.primaryCategory);
    setEditTotal(receipt.totalAmount);
    setEditItems(receipt.items.map((item) => ({ ...item })));
    setEditError(null);
    setIsEditingModal(startInEdit);
  };

  const handleEditItemChange = (
    idx: number,
    field: keyof ReceiptItemInput,
    value: string | number,
  ) => {
    setEditItems((prev) => {
      const next = prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
          const qty = Number(updated.quantity) || 0;
          const unit = Number(updated.unitPrice) || 0;
          updated.totalPrice = Math.round(qty * unit * 100) / 100;
        }
        if (field === 'name' && typeof value === 'string') {
          const auto = classifyExpenseItem(value, editStoreName);
          if (auto.category !== 'Boshqa') {
            updated.category = auto.category;
            updated.classificationMethod = auto.method;
          }
        }
        if (field === 'category') {
          updated.classificationMethod = 'manual';
        }
        return updated;
      });
      const sum = next.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
      if (sum > 0) setEditTotal(Math.round(sum * 100) / 100);
      setEditCategory(determinePrimaryCategory(next, editStoreName));
      return next;
    });
  };

  const handleAddEditItem = () => {
    setEditItems((prev) => [
      ...prev,
      {
        name: '',
        quantity: 1,
        unitPrice: 0,
        totalPrice: 0,
        category: 'Boshqa',
        classificationMethod: 'manual',
      },
    ]);
  };

  const handleRemoveEditItem = (idx: number) => {
    setEditItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      const sum = next.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
      setEditTotal(Math.round(sum * 100) / 100);
      setEditCategory(determinePrimaryCategory(next, editStoreName));
      return next;
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReceipt) return;
    if (!editStoreName.trim()) {
      setEditError('Do‘kon nomi bo‘sh bo‘lishi mumkin emas.');
      return;
    }

    const validItems = editItems.filter((it) => it.name.trim().length > 0);
    setIsSavingEdit(true);
    setEditError(null);

    try {
      const payload: ReceiptInput = {
        storeName: editStoreName.trim(),
        receiptDate: editDate || activeReceipt.receiptDate,
        receiptNumber: editNumber.trim() || undefined,
        currency: editCurrency,
        totalAmount: editTotal,
        primaryCategory: editCategory,
        rawOcrText: activeReceipt.rawOcrText,
        preprocessingSummary: activeReceipt.preprocessingSummary,
        sourceType: activeReceipt.sourceType,
        items: validItems,
      };
      await onUpdateReceipt(activeReceipt.id, payload);
      setActiveReceipt({
        ...activeReceipt,
        ...payload,
        items: validItems.map((it, idx) => ({
          ...it,
          id: activeReceipt.items[idx]?.id ?? activeReceipt.id * 100 + idx + 1,
          receiptId: activeReceipt.id,
        })),
      });
      setIsEditingModal(false);
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDeleteReceipt(id);
      setConfirmDeleteId(null);
      if (activeReceipt?.id === id) {
        setActiveReceipt(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Cheklarni qidirish"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Do‘kon yoki mahsulot qidirish..."
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="history-category-filter" className="sr-only">
              Kategoriya bo‘yicha filtrlash
            </label>
            <select
              id="history-category-filter"
              value={selectedCategory}
              onChange={(e) =>
                onSelectCategory(e.target.value as ExpenseCategory | 'Barchasi')
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="Barchasi">Barcha kategoriyalar</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="history-month-filter" className="sr-only">
              Oy bo‘yicha filtrlash
            </label>
            <select
              id="history-month-filter"
              value={selectedMonth}
              onChange={(e) => onSelectMonth(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="Barchasi">Barcha oylar</option>
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredReceipts.length === 0}
            onClick={() => handleExportCsv('items')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV (Batafsil)
          </button>
          <button
            type="button"
            disabled={filteredReceipts.length === 0}
            onClick={() => handleExportCsv('summary')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV (Qisqa)
          </button>
          <button
            type="button"
            disabled={filteredReceipts.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Table / States */}
      {isLoading ? (
        <div className="p-6 space-y-3" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-10 w-full animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : filteredReceipts.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-800">Hech qanday chek topilmadi</p>
          <p className="mt-1 text-xs text-slate-500">
            Qidiruv so‘zini o‘zgartiring yoki kategoriya va oy filtrlarini tozalang.
          </p>
          {(searchQuery || selectedCategory !== 'Barchasi' || selectedMonth !== 'Barchasi') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onSelectCategory('Barchasi');
                onSelectMonth('Barchasi');
              }}
              className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Filtrlarni tozalash
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="receipts-table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('store')}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                  >
                    Do‘kon
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                  >
                    Sana
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Kategoriya</th>
                <th className="py-2.5 px-4 text-right">Mahsulotlar</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('total')}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 ml-auto"
                  >
                    Jami summa
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReceipts.map((receipt) => (
                <tr key={receipt.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{receipt.storeName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {receipt.receiptNumber ? `#${receipt.receiptNumber}` : 'Chek'} ·{' '}
                      {receipt.sourceType === 'ocr'
                        ? 'OCR'
                        : receipt.sourceType === 'text'
                          ? 'Matn'
                          : 'Qo‘lda'}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {receipt.receiptDate}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                    {receipt.primaryCategory}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {receipt.items.length}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatCurrency(receipt.totalAmount, receipt.currency)}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    {confirmDeleteId === receipt.id ? (
                      <div className="inline-flex items-center gap-1.5 text-xs">
                        <span className="text-slate-600">O‘chirish?</span>
                        <button
                          type="button"
                          disabled={deletingId === receipt.id}
                          onClick={() => handleDelete(receipt.id)}
                          className="rounded border border-red-300 bg-red-50 px-2 py-1 font-medium text-red-700 hover:bg-red-100"
                        >
                          Ha
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-slate-600 hover:bg-slate-50"
                        >
                          Yo‘q
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal(receipt, false)}
                          aria-label={`Chek tafsilotlarini ko‘rish: ${receipt.storeName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal(receipt, true)}
                          aria-label={`Chekni tahrirlash: ${receipt.storeName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(receipt.id)}
                          aria-label={`Chekni o‘chirish: ${receipt.storeName}`}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail / Edit Modal */}
      {activeReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeReceipt.storeName} chek tafsilotlari`}
        >
          <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white shadow-xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {isEditingModal ? 'Chekni tahrirlash' : activeReceipt.storeName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {activeReceipt.receiptDate} · {activeReceipt.primaryCategory}
                  {activeReceipt.receiptNumber ? ` · #${activeReceipt.receiptNumber}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isEditingModal && (
                  <button
                    type="button"
                    onClick={() => openModal(activeReceipt, true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Tahrirlash
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveReceipt(null);
                    setIsEditingModal(false);
                  }}
                  aria-label="Oynani yopish"
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {isEditingModal ? (
              <form onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="edit-store" className="block text-xs font-medium text-slate-700 mb-1">
                      Do‘kon nomi
                    </label>
                    <input
                      id="edit-store"
                      type="text"
                      value={editStoreName}
                      onChange={(e) => setEditStoreName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-date" className="block text-xs font-medium text-slate-700 mb-1">
                      Sana
                    </label>
                    <input
                      id="edit-date"
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-number" className="block text-xs font-medium text-slate-700 mb-1">
                      Chek raqami
                    </label>
                    <input
                      id="edit-number"
                      type="text"
                      value={editNumber}
                      onChange={(e) => setEditNumber(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="edit-category" className="block text-xs font-medium text-slate-700 mb-1">
                      Asosiy kategoriya
                    </label>
                    <select
                      id="edit-category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-currency" className="block text-xs font-medium text-slate-700 mb-1">
                      Valyuta
                    </label>
                    <select
                      id="edit-currency"
                      value={editCurrency}
                      onChange={(e) => setEditCurrency(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="UZS">UZS</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="RUB">RUB</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-total" className="block text-xs font-medium text-slate-700 mb-1">
                      Jami summa
                    </label>
                    <input
                      id="edit-total"
                      type="number"
                      min={0}
                      step="any"
                      value={editTotal}
                      onChange={(e) => setEditTotal(Number(e.target.value) || 0)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Mahsulotlar ({editItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddEditItem}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3 w-3" />
                      Qo‘shish
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2 px-2">Mahsulot</th>
                          <th className="py-2 px-2 w-16">Miqdor</th>
                          <th className="py-2 px-2 w-24">Narx</th>
                          <th className="py-2 px-2 w-32">Kategoriya</th>
                          <th className="py-2 px-2 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {editItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Tahrir mahsulot ${idx + 1}`}
                                value={item.name}
                                onChange={(e) => handleEditItemChange(idx, 'name', e.target.value)}
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0.01}
                                step="any"
                                aria-label={`Tahrir miqdor ${idx + 1}`}
                                value={item.quantity}
                                onChange={(e) =>
                                  handleEditItemChange(idx, 'quantity', Number(e.target.value) || 0)
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Tahrir narx ${idx + 1}`}
                                value={item.unitPrice}
                                onChange={(e) =>
                                  handleEditItemChange(idx, 'unitPrice', Number(e.target.value) || 0)
                                }
                                className="w-full rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                aria-label={`Tahrir kategoriya ${idx + 1}`}
                                value={item.category}
                                onChange={(e) =>
                                  handleEditItemChange(
                                    idx,
                                    'category',
                                    e.target.value as ExpenseCategory,
                                  )
                                }
                                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                              >
                                {EXPENSE_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveEditItem(idx)}
                                aria-label={`O‘chirish ${idx + 1}`}
                                className="rounded p-1 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {editError && (
                  <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                    {editError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsEditingModal(false)}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {isSavingEdit ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="overflow-y-auto p-5 space-y-4">
                  {activeReceipt.preprocessingSummary && (
                    <div className="text-xs text-slate-600 border border-slate-200 rounded-md bg-slate-50 px-3 py-2">
                      <span className="font-medium text-slate-800">Tasvir tayyorlash: </span>
                      {activeReceipt.preprocessingSummary}
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2 px-3 font-medium">Mahsulot</th>
                          <th className="py-2 px-3 font-medium">Kategoriya</th>
                          <th className="py-2 px-3 font-medium text-right">Miqdor</th>
                          <th className="py-2 px-3 font-medium text-right">Summa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeReceipt.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">{item.name}</td>
                            <td className="py-2 px-3 text-slate-600">{item.category}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {item.quantity}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatCurrency(item.totalPrice, activeReceipt.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {activeReceipt.rawOcrText && (
                    <div>
                      <div className="text-xs font-medium text-slate-700 mb-1">Xom OCR matni</div>
                      <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 whitespace-pre-wrap">
                        {activeReceipt.rawOcrText}
                      </pre>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3.5 bg-slate-50">
                  <span className="text-xs text-slate-600">Jami to‘lov</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatCurrency(activeReceipt.totalAmount, activeReceipt.currency)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
