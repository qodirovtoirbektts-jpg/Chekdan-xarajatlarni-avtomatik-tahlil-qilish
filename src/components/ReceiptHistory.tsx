import { useState } from 'react';
import { Download, Eye, Search, Trash2, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ReceiptRecord,
} from '../types/receipt.ts';
import { buildReceiptsCsv, formatCurrency } from '../utils/receiptParser.ts';

interface ReceiptHistoryProps {
  receipts: ReceiptRecord[];
  selectedCategory: ExpenseCategory | 'Barchasi';
  onSelectCategory: (cat: ExpenseCategory | 'Barchasi') => void;
  onDeleteReceipt: (id: number) => Promise<void>;
  isLoading: boolean;
}

export function ReceiptHistory({
  receipts,
  selectedCategory,
  onSelectCategory,
  onDeleteReceipt,
  isLoading,
}: ReceiptHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<ReceiptRecord | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const queryLower = searchQuery.trim().toLowerCase();
  const filteredReceipts = receipts.filter((receipt) => {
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
  });

  const handleExportCsv = (mode: 'items' | 'summary') => {
    const csvContent = buildReceiptsCsv(filteredReceipts, mode);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `chektahlil_${mode}_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDeleteReceipt(id);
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
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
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

          <div className="flex items-center gap-2">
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
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filteredReceipts.length === 0}
            onClick={() => handleExportCsv('items')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV eksport (Batafsil)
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
            Qidiruv so‘zini o‘zgartiring yoki kategoriya filtrini tozalang.
          </p>
          {(searchQuery || selectedCategory !== 'Barchasi') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onSelectCategory('Barchasi');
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
                <th className="py-2.5 px-4">Do‘kon</th>
                <th className="py-2.5 px-4">Sana</th>
                <th className="py-2.5 px-4">Kategoriya</th>
                <th className="py-2.5 px-4 text-right">Mahsulotlar</th>
                <th className="py-2.5 px-4 text-right">Jami summa</th>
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
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(receipt)}
                        aria-label={`Chek tafsilotlarini ko‘rish: ${receipt.storeName}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === receipt.id}
                        onClick={() => handleDelete(receipt.id)}
                        aria-label={`Chekni o‘chirish: ${receipt.storeName}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal */}
      {activeReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeReceipt.storeName} chek tafsilotlari`}
        >
          <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{activeReceipt.storeName}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {activeReceipt.receiptDate} · {activeReceipt.primaryCategory}
                  {activeReceipt.receiptNumber ? ` · #${activeReceipt.receiptNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                aria-label="Oynani yopish"
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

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
          </div>
        </div>
      )}
    </div>
  );
}
