import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eraser,
  FileText,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_RECEIPT_PRESETS, type SampleReceiptPreset } from '../data/demoData.ts';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type PreprocessingSettings,
  type ReceiptInput,
  type ReceiptItemInput,
  type ReceiptRecord,
} from '../types/receipt.ts';
import {
  DEFAULT_PREPROCESSING,
  estimateDeskewAngle,
  loadImageElement,
  renderPreprocessedCanvas,
  summarizePreprocessing,
} from '../utils/imagePreprocessing.ts';
import {
  classifyExpenseItem,
  detectDuplicateReceipt,
  determinePrimaryCategory,
  formatCurrency,
  parseReceiptText,
} from '../utils/receiptParser.ts';

interface ReceiptScannerProps {
  onSaveReceipt: (receipt: ReceiptInput) => Promise<void>;
  existingReceipts: ReceiptRecord[];
  isSaving: boolean;
}

const DEFAULT_RAW_TEXT = `KORZINKA SUPERMARKET
Date: 2026-12-09
Receipt #: 509122-04
ITEM DESCRIPTION | QTY | PRICE (UZS)
Sut 1L | 2 | 29000
Non | 2 | 9000
Paracetamol | 1 | 12000
Chortoq Suv | 3 | 18000
TOTAL 68000 UZS`;

const CYRILLIC_SAMPLE_TEXT = `EVOS BISTRO TOSHKENT
Sana: 12.12.2026
Chek № 88412
Лаваш классик 2 x 32000 = 64000
Кофе Американо (1) ..... 18 000
Чойнак чой (1) ......... 12 000
Subtotal: 94 000
Chegirma: 9 000
QQS: 10 200
Jami: 95 200 so'm`;

type PreviewMode = 'processed' | 'original' | 'split';

export function ReceiptScanner({
  onSaveReceipt,
  existingReceipts,
  isSaving,
}: ReceiptScannerProps) {
  const [inputMode, setInputMode] = useState<'image' | 'text'>('image');
  const [selectedPreset, setSelectedPreset] = useState<SampleReceiptPreset | null>(
    SAMPLE_RECEIPT_PRESETS[0],
  );
  const [imageSrc, setImageSrc] = useState<string>(SAMPLE_RECEIPT_PRESETS[0].imagePath);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('processed');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [imageLoadError, setImageLoadError] = useState<string | null>(null);
  const [isEstimatingDeskew, setIsEstimatingDeskew] = useState<boolean>(false);

  const [cvSettings, setCvSettings] = useState<PreprocessingSettings>({
    ...DEFAULT_PREPROCESSING,
    angleDeg: SAMPLE_RECEIPT_PRESETS[0].recommendedAngle,
  });

  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedDataUrlRef = useRef<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawTextInput, setRawTextInput] = useState<string>(DEFAULT_RAW_TEXT);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  // Editable draft state
  const [storeName, setStoreName] = useState<string>('');
  const [receiptDate, setReceiptDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [receiptNumber, setReceiptNumber] = useState<string>('');
  const [currency, setCurrency] = useState<string>('UZS');
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [subtotalAmount, setSubtotalAmount] = useState<number | undefined>(undefined);
  const [taxAmount, setTaxAmount] = useState<number | undefined>(undefined);
  const [discountAmount, setDiscountAmount] = useState<number | undefined>(undefined);
  const [primaryCategory, setPrimaryCategory] = useState<ExpenseCategory>('Oziq-ovqat');
  const [extractedRawText, setExtractedRawText] = useState<string>('');
  const [sourceType, setSourceType] = useState<'ocr' | 'text' | 'manual'>('ocr');
  const [items, setItems] = useState<ReceiptItemInput[]>([]);
  const [showRawOcr, setShowRawOcr] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (inputMode !== 'image' || !imageSrc) return;
    let cancelled = false;

    loadImageElement(imageSrc)
      .then((img) => {
        if (cancelled || !canvasRef.current) return;
        loadedImgRef.current = img;
        setImageLoadError(null);
        const dataUrl = renderPreprocessedCanvas(img, canvasRef.current, cvSettings);
        processedDataUrlRef.current = dataUrl;
      })
      .catch(() => {
        if (!cancelled) {
          loadedImgRef.current = null;
          setImageLoadError('Tanlangan chek rasmini yuklab bo‘lmadi.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [imageSrc, cvSettings, inputMode]);

  const applyDraft = (draft: ReceiptInput, notice?: string) => {
    setStoreName(draft.storeName);
    setReceiptDate(draft.receiptDate);
    setReceiptNumber(draft.receiptNumber ?? '');
    setCurrency(draft.currency || 'UZS');
    setItems(draft.items);
    setTotalAmount(draft.totalAmount);
    setSubtotalAmount(draft.subtotalAmount);
    setTaxAmount(draft.taxAmount);
    setDiscountAmount(draft.discountAmount);
    setPrimaryCategory(draft.primaryCategory);
    setExtractedRawText(draft.rawOcrText ?? '');
    setSourceType(draft.sourceType);
    setValidationError(null);
    setSaveSuccessMsg(null);
    if (notice) setScanNotice(notice);
  };

  const handleResetDraft = () => {
    setStoreName('');
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setReceiptNumber('');
    setCurrency('UZS');
    setItems([]);
    setTotalAmount(0);
    setSubtotalAmount(undefined);
    setTaxAmount(undefined);
    setDiscountAmount(undefined);
    setPrimaryCategory('Boshqa');
    setExtractedRawText('');
    setSourceType('manual');
    setShowRawOcr(false);
    setValidationError(null);
    setSaveSuccessMsg(null);
    setScanNotice(null);
  };

  const loadUploadedFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setScanError('Faqat rasm fayllarini (JPG, PNG, WEBP) yuklash mumkin.');
      return;
    }
    setSelectedPreset(null);
    setCvSettings({ ...DEFAULT_PREPROCESSING });
    setScanError(null);
    setScanNotice(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setInputMode('image');
        setImageSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPreset = (preset: SampleReceiptPreset) => {
    setInputMode('image');
    setSelectedPreset(preset);
    setImageSrc(preset.imagePath);
    setCvSettings({
      ...DEFAULT_PREPROCESSING,
      angleDeg: preset.recommendedAngle,
    });
    setScanError(null);
    setScanNotice(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadUploadedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadUploadedFile(file);
  };

  const handleAutoDeskew = () => {
    if (!loadedImgRef.current) return;
    setIsEstimatingDeskew(true);
    try {
      const detectedAngle = estimateDeskewAngle(loadedImgRef.current);
      setCvSettings((s) => ({ ...s, angleDeg: detectedAngle }));
      setScanNotice(`Avtomatik tekislash burchagi aniqlandi: ${detectedAngle}°`);
    } finally {
      setIsEstimatingDeskew(false);
    }
  };

  const handleAutoPreprocess = () => {
    const detectedAngle = loadedImgRef.current
      ? estimateDeskewAngle(loadedImgRef.current)
      : selectedPreset
        ? selectedPreset.recommendedAngle
        : 0;
    setCvSettings({
      angleDeg: detectedAngle,
      contrast: 135,
      brightness: 105,
      grayscale: true,
      denoise: true,
      sharpen: true,
      threshold: true,
      thresholdLevel: 148,
    });
  };

  const handleResetPreprocess = () => {
    setCvSettings({
      ...DEFAULT_PREPROCESSING,
      angleDeg: selectedPreset ? selectedPreset.recommendedAngle : 0,
    });
  };

  const handleRunImageOcr = async () => {
    if (!processedDataUrlRef.current) {
      setScanError('Avval chek rasmini yuklang yoki namunani tanlang.');
      return;
    }

    setIsScanning(true);
    setScanError(null);
    setScanNotice(null);

    try {
      const response = await fetch('/api/receipts/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: processedDataUrlRef.current,
          mimeType: 'image/jpeg',
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'OCR xizmatida xatolik yuz berdi.');
      }
      applyDraft(
        data.receipt,
        `OCR muvaffaqiyatli yakunlandi (${data.receipt.items.length} ta mahsulot ajratildi).`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Chekni tahlil qilishda xatolik.';
      setScanError(msg);
    } finally {
      setIsScanning(false);
    }
  };

  const handleParseText = () => {
    if (!rawTextInput.trim()) {
      setScanError('Tahlil qilish uchun chek matnini kiriting.');
      return;
    }
    setScanError(null);
    const parsed = parseReceiptText(rawTextInput);
    applyDraft(
      parsed,
      `Matndan ${parsed.items.length} ta mahsulot va ${parsed.primaryCategory} kategoriyasi ajratildi.`,
    );
  };

  const handleItemChange = (
    idx: number,
    field: keyof ReceiptItemInput,
    value: string | number,
  ) => {
    setItems((prev) => {
      const next = prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
          const qty = Number(updated.quantity) || 0;
          const unit = Number(updated.unitPrice) || 0;
          updated.totalPrice = Math.round(qty * unit * 100) / 100;
        }
        if (field === 'name' && typeof value === 'string') {
          const auto = classifyExpenseItem(value, storeName);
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
      const newSum = next.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
      setTotalAmount(Math.round(newSum * 100) / 100);
      setPrimaryCategory(determinePrimaryCategory(next, storeName));
      return next;
    });
  };

  const handleAddItem = () => {
    setItems((prev) => [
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

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      const newSum = next.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
      setTotalAmount(Math.round(newSum * 100) / 100);
      setPrimaryCategory(determinePrimaryCategory(next, storeName));
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSaveSuccessMsg(null);

    if (!storeName.trim()) {
      setValidationError('Do‘kon nomini kiriting.');
      return;
    }

    const validItems = items.filter((item) => item.name.trim().length > 0);
    if (validItems.length === 0 && totalAmount <= 0) {
      setValidationError('Kamida bitta mahsulot yoki jami summani kiriting.');
      return;
    }

    const computedTotal =
      totalAmount > 0
        ? totalAmount
        : validItems.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);

    await onSaveReceipt({
      storeName: storeName.trim(),
      receiptDate: receiptDate || new Date().toISOString().slice(0, 10),
      receiptNumber: receiptNumber.trim() || undefined,
      currency,
      totalAmount: computedTotal,
      subtotalAmount,
      taxAmount,
      discountAmount,
      primaryCategory,
      rawOcrText: extractedRawText || undefined,
      preprocessingSummary:
        inputMode === 'image' ? summarizePreprocessing(cvSettings) : 'Matn parseri',
      sourceType,
      items: validItems,
    });

    setSaveSuccessMsg('Chek muvaffaqiyatli saqlandi va xarajatlar tarixiga qo‘shildi.');
  };

  const itemsSum = items.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  const duplicateMatch = storeName.trim()
    ? detectDuplicateReceipt(
        { storeName, receiptDate, totalAmount, receiptNumber },
        existingReceipts,
      )
    : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Image Preprocessing & OCR Input */}
      <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Chekni kiritish va tayyorlash</h2>
            <p className="text-xs text-slate-500">CV tasvir tayyorlash yoki OCR matn tahlili</p>
          </div>

          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setInputMode('image')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                inputMode === 'image'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Rasm skaneri
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                inputMode === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Matn parseri
            </button>
          </div>
        </div>

        {inputMode === 'image' ? (
          <>
            {/* Sample presets & file upload */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">Namuna cheklar</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Chek rasmini yuklash"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Rasm yuklash
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SAMPLE_RECEIPT_PRESETS.map((preset) => {
                  const active = selectedPreset?.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`rounded-md border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-teal-700 bg-teal-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">{preset.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{preset.merchant}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canvas / Original / Split Preview with Drag-and-Drop */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {previewMode === 'original'
                    ? 'Asl tasvir'
                    : previewMode === 'split'
                      ? 'Solishtirish (Asl ↔ CV)'
                      : 'Tayyorlangan tasvir (CV)'}
                </span>
                <div className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('processed')}
                    className={`rounded px-2 py-1 font-medium whitespace-nowrap ${
                      previewMode === 'processed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Tayyorlangan
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('split')}
                    className={`rounded px-2 py-1 font-medium whitespace-nowrap ${
                      previewMode === 'split' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Solishtirish
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('original')}
                    className={`rounded px-2 py-1 font-medium whitespace-nowrap ${
                      previewMode === 'original' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Asl rasm
                  </button>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleDrop}
                className={`relative flex min-h-[260px] max-h-[340px] items-center justify-center overflow-hidden rounded-md border p-2 transition-colors ${
                  isDraggingFile
                    ? 'border-teal-600 bg-teal-50/50'
                    : 'border-slate-200 bg-slate-100'
                }`}
              >
                {imageLoadError ? (
                  <div className="p-6 text-center text-xs text-red-700">{imageLoadError}</div>
                ) : (
                  <div className="relative flex items-center justify-center max-h-[320px] w-full">
                    {/* Original Image layer */}
                    <img
                      src={imageSrc}
                      alt={selectedPreset ? `${selectedPreset.label} chek namunasi` : 'Yuklangan chek'}
                      referrerPolicy="no-referrer"
                      style={
                        previewMode === 'split'
                          ? { clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }
                          : undefined
                      }
                      className={
                        previewMode === 'original'
                          ? 'max-h-[320px] w-auto object-contain rounded'
                          : previewMode === 'split'
                            ? 'max-h-[320px] w-auto object-contain rounded pointer-events-none'
                            : 'hidden'
                      }
                    />
                    {/* CV Canvas layer */}
                    <canvas
                      ref={canvasRef}
                      data-testid="preprocessed-canvas"
                      aria-label="Ishlov berilgan chek tasviri"
                      style={
                        previewMode === 'split'
                          ? { clipPath: `inset(0 0 0 ${splitPercent}%)` }
                          : undefined
                      }
                      className={
                        previewMode === 'processed'
                          ? 'max-h-[320px] w-auto object-contain rounded'
                          : previewMode === 'split'
                            ? 'absolute inset-0 m-auto max-h-[320px] w-auto object-contain rounded pointer-events-none'
                            : 'hidden'
                      }
                    />
                  </div>
                )}

                {isDraggingFile && (
                  <div className="absolute inset-0 flex items-center justify-center bg-teal-900/20 text-xs font-semibold text-teal-950">
                    Chek rasmini shu yerga tashlang
                  </div>
                )}
              </div>

              {previewMode === 'split' && (
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span>Asl</span>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label="Asl va tayyorlangan tasvir chegarasi"
                    className="flex-1 accent-teal-700"
                  />
                  <span>CV</span>
                </div>
              )}
            </div>

            {/* CV Controls */}
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Tasvirni tayyorlash (CV)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isEstimatingDeskew || Boolean(imageLoadError)}
                    onClick={handleAutoDeskew}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap disabled:opacity-40"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Avto-tekislash
                  </button>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoPreprocess}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                  >
                    Avto-sozlash
                  </button>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPreprocess}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Tiklash
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="cv-angle" className="text-slate-600">
                      Deskew
                    </label>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {cvSettings.angleDeg}°
                    </span>
                  </div>
                  <input
                    id="cv-angle"
                    type="range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={cvSettings.angleDeg}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, angleDeg: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="cv-contrast" className="text-slate-600">
                      Kontrast
                    </label>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {cvSettings.contrast}%
                    </span>
                  </div>
                  <input
                    id="cv-contrast"
                    type="range"
                    min={70}
                    max={180}
                    step={5}
                    value={cvSettings.contrast}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, contrast: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="cv-brightness" className="text-slate-600">
                      Yorug‘lik
                    </label>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {cvSettings.brightness}%
                    </span>
                  </div>
                  <input
                    id="cv-brightness"
                    type="range"
                    min={70}
                    max={140}
                    step={2}
                    value={cvSettings.brightness}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, brightness: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cvSettings.grayscale}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, grayscale: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Kulrang
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cvSettings.denoise}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, denoise: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Denoise
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cvSettings.sharpen}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, sharpen: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  O‘tkirlash
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cvSettings.threshold}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, threshold: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Binarlashtirish
                </label>
              </div>

              {cvSettings.threshold && (
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="cv-threshold-level" className="text-slate-600">
                      Binar chegarasi (Threshold)
                    </label>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {cvSettings.thresholdLevel}
                    </span>
                  </div>
                  <input
                    id="cv-threshold-level"
                    type="range"
                    min={90}
                    max={210}
                    step={5}
                    value={cvSettings.thresholdLevel}
                    onChange={(e) =>
                      setCvSettings((s) => ({ ...s, thresholdLevel: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleRunImageOcr}
              disabled={isScanning || Boolean(imageLoadError)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
            >
              <ScanLine className="h-4 w-4" />
              {isScanning ? 'OCR tahlili bajarilmoqda...' : 'OCR tahlilini boshlash'}
            </button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="raw-ocr-textarea" className="text-xs font-medium text-slate-700">
                Chekning xom matnini kiriting yoki tahrirlang
              </label>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRawTextInput(DEFAULT_RAW_TEXT)}
                  className="text-teal-700 hover:text-teal-900 underline underline-offset-2"
                >
                  Lotin namuna
                </button>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setRawTextInput(CYRILLIC_SAMPLE_TEXT)}
                  className="text-teal-700 hover:text-teal-900 underline underline-offset-2"
                >
                  Kirill + Chegirma namuna
                </button>
              </div>
            </div>

            <textarea
              id="raw-ocr-textarea"
              rows={11}
              value={rawTextInput}
              onChange={(e) => setRawTextInput(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-teal-600 focus:outline-none leading-relaxed"
              placeholder="Do‘kon nomi, sana va mahsulotlar ro‘yxatini kiriting..."
            />

            <button
              type="button"
              onClick={handleParseText}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
            >
              <ScanLine className="h-4 w-4" />
              Matnni ajratish va kategoriyalash
            </button>
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2"
          >
            <p className="font-medium">{scanError}</p>
            {selectedPreset && (
              <button
                type="button"
                onClick={() => {
                  setScanError(null);
                  applyDraft(
                    selectedPreset.fallbackParsed,
                    `${selectedPreset.label} namunasi uchun OCR ma’lumotlari yuklandi.`,
                  );
                }}
                className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2"
              >
                Namuna OCR matnini qo‘llash
              </button>
            )}
          </div>
        )}

        {scanNotice && !scanError && (
          <div className="flex items-start gap-2 rounded-md border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>{scanNotice}</span>
          </div>
        )}
      </section>

      {/* Right Column: Parsed Receipt Review & Save Form */}
      <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. Ajratilgan maydonlar va kategoriyalar
              </h2>
              <p className="text-xs text-slate-500">
                Saqlashdan oldin mahsulot nomi, miqdor, narx va kategoriyani tekshiring
              </p>
            </div>
            <div className="flex items-center gap-3">
              {extractedRawText && (
                <button
                  type="button"
                  onClick={() => setShowRawOcr((v) => !v)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap"
                >
                  {showRawOcr ? 'Xom OCR matnini yopish' : 'Xom OCR matnini ko‘rish'}
                </button>
              )}
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <Eraser className="h-3.5 w-3.5" />
                Tozalash
              </button>
            </div>
          </div>

          {duplicateMatch && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Takroriy chek ehtimoli: </span>
                <span>
                  Tarixda {duplicateMatch.receiptDate} sanasidagi “{duplicateMatch.storeName}” (
                  {formatCurrency(duplicateMatch.totalAmount, duplicateMatch.currency)}) cheki allaqachon mavjud.
                </span>
              </div>
            </div>
          )}

          {showRawOcr && extractedRawText && (
            <pre className="max-h-40 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 whitespace-pre-wrap">
              {extractedRawText}
            </pre>
          )}

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="receipt-store" className="block text-xs font-medium text-slate-700 mb-1">
                Do‘kon nomi
              </label>
              <input
                id="receipt-store"
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Masalan: Korzinka Supermarket"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="receipt-date" className="block text-xs font-medium text-slate-700 mb-1">
                Sana
              </label>
              <input
                id="receipt-date"
                type="date"
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="receipt-number" className="block text-xs font-medium text-slate-700 mb-1">
                Chek raqami
              </label>
              <input
                id="receipt-number"
                type="text"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="482103-09"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="receipt-category" className="block text-xs font-medium text-slate-700 mb-1">
                Asosiy kategoriya
              </label>
              <select
                id="receipt-category"
                value={primaryCategory}
                onChange={(e) => setPrimaryCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="receipt-currency" className="block text-xs font-medium text-slate-700 mb-1">
                Valyuta
              </label>
              <select
                id="receipt-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="UZS">UZS</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="RUB">RUB</option>
              </select>
            </div>

            <div>
              <label htmlFor="receipt-total" className="block text-xs font-medium text-slate-700 mb-1">
                Jami summa
              </label>
              <input
                id="receipt-total"
                type="number"
                min={0}
                step="any"
                value={totalAmount}
                onChange={(e) => setTotalAmount(Number(e.target.value) || 0)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {(subtotalAmount || taxAmount || discountAmount) && (
            <div className="flex flex-wrap items-center gap-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {subtotalAmount !== undefined && (
                <span>
                  Oraliq jami:{' '}
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {formatCurrency(subtotalAmount, currency)}
                  </strong>
                </span>
              )}
              {discountAmount !== undefined && (
                <span>
                  Chegirma:{' '}
                  <strong className="font-mono text-emerald-700 tabular-nums">
                    -{formatCurrency(discountAmount, currency)}
                  </strong>
                </span>
              )}
              {taxAmount !== undefined && (
                <span>
                  QQS:{' '}
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {formatCurrency(taxAmount, currency)}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Line Items Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Mahsulotlar ro‘yxati ({items.length})
              </span>
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Mahsulot qo‘shish
              </button>
            </div>

            {items.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                <p className="text-sm font-medium text-slate-700">Hali mahsulotlar ajratilmagan</p>
                <p className="mt-1 text-xs text-slate-500">
                  Chap tomonda “OCR tahlilini boshlash” tugmasini bosing yoki “Mahsulot qo‘shish” orqali qo‘lda kiriting.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2.5 font-medium">Mahsulot</th>
                      <th className="py-2 px-2 font-medium w-20">Miqdor</th>
                      <th className="py-2 px-2 font-medium w-28">Narxi</th>
                      <th className="py-2 px-2 font-medium w-28 text-right">Jami</th>
                      <th className="py-2 px-2 font-medium w-36">Kategoriya</th>
                      <th className="py-2 px-2 w-10">
                        <span className="sr-only">Amal</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="p-2">
                          <input
                            type="text"
                            aria-label={`Mahsulot nomi ${idx + 1}`}
                            value={item.name}
                            onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                            placeholder="Mahsulot nomi"
                            className="w-full min-w-[130px] rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            aria-label={`Miqdor ${idx + 1}`}
                            value={item.quantity}
                            onChange={(e) =>
                              handleItemChange(idx, 'quantity', Number(e.target.value) || 0)
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            aria-label={`Birlik narxi ${idx + 1}`}
                            value={item.unitPrice}
                            onChange={(e) =>
                              handleItemChange(idx, 'unitPrice', Number(e.target.value) || 0)
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="p-2 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(item.totalPrice, currency)}
                        </td>
                        <td className="p-2">
                          <select
                            aria-label={`Kategoriya ${idx + 1}`}
                            value={item.category}
                            onChange={(e) =>
                              handleItemChange(idx, 'category', e.target.value as ExpenseCategory)
                            }
                            className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            aria-label={`Mahsulotni o‘chirish: ${item.name || idx + 1}`}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Summary & Validation */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <div className="text-xs text-slate-600">
              Mahsulotlar yig‘indisi:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(itemsSum, currency)}
              </span>
              {Math.abs(itemsSum - totalAmount) > 1 && totalAmount > 0 && (
                <span className="ml-2 text-amber-700 font-medium">
                  (Chek jami summasi bilan farq: {formatCurrency(Math.abs(itemsSum - totalAmount), currency)})
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {isSaving ? 'Saqlanmoqda...' : 'Chekni saqlash'}
            </button>
          </div>

          {validationError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {validationError}
            </div>
          )}

          {saveSuccessMsg && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              {saveSuccessMsg}
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
