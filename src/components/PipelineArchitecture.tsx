import { useState } from 'react';
import { classifyExpenseItem } from '../utils/receiptParser.ts';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Chek formatlari va asosiy maydonlarni aniqlash',
    detail:
      'Termal cheklardagi do‘kon nomi, sana (YYYY-MM-DD / DD.MM.YYYY), chek raqami, chegirma, QQS, mahsulotlar jadvali va JAMI qatorlarini ajratib olish sxemasi.',
  },
  {
    step: '02',
    title: 'Avto-deskew, denoise, sharpen va kontrast CV',
    detail:
      'Gorizontal proyeksiya dispersiyasi orqali avtomatik tekislash (-15°..+15°), 3×3 shovqin tozalash, Laplacian o‘tkirlash va binarlashtirish.',
  },
  {
    step: '03',
    title: 'OCR orqali matn va struktura olish',
    detail:
      'Tayyorlangan tasvir server-side multimodal OCR API orqali tahlil qilinib, xom matn hamda JSON struktura ko‘rinishiga keltiriladi.',
  },
  {
    step: '04',
    title: 'Mahsulot, miqdor, narx va jami summani parse qilish',
    detail:
      'Regex va qator tahlilchisi yordamida ustunli (|), nuqtali (.....) va ko‘paytirishli (2 x 14500) yozuvlardan miqdor, birlik narx va takroriy cheklar aniqlanadi.',
  },
  {
    step: '05',
    title: 'Xarajat kategoriyalarini qoidalar va ML bilan belgilash',
    detail:
      'O‘zbek (Lotin/Kirill), rus va ingliz tilidagi mahsulot kalit so‘zlari hamda do‘kon konteksti asosida 8 ta kategoriya avtomatik biriktiriladi.',
  },
  {
    step: '06',
    title: 'PostgreSQL CRUD, byudjet nazorati va CSV/JSON eksport',
    detail:
      'Tasdiqlangan cheklar Drizzle ORM orqali Cloud SQL PostgreSQL jadvallariga saqlanadi, tahrirlanadi, byudjet bilan taqqoslanadi va CSV/JSON ga eksport qilinadi.',
  },
];

const SCHEMA_TABLES = [
  {
    name: 'users',
    columns: 'id (PK) · uid (UNIQUE) · email · display_name · created_at',
  },
  {
    name: 'receipts',
    columns:
      'id (PK) · user_id (FK) · store_name · receipt_date · receipt_number · currency · total_amount · primary_category · raw_ocr_text · source_type',
  },
  {
    name: 'receipt_items',
    columns:
      'id (PK) · receipt_id (FK) · name · quantity · unit_price · total_price · category · classification_method',
  },
];

export function PipelineArchitecture() {
  const [testItem, setTestItem] = useState('Paracetamol 500mg');
  const [testStore, setTestStore] = useState('Oqsaroy Dorixona');
  const prediction = classifyExpenseItem(testItem, testStore);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Chekni qayta ishlash va tahlil qilish konveyeri
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Tasvirdan tuzilgan moliyaviy ma’lumotlargacha bo‘lgan 6 bosqichli avtomatik jarayon.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PIPELINE_STEPS.map((item) => (
            <div key={item.step} className="border border-slate-200 rounded-md p-4 bg-slate-50/50">
              <div className="font-mono text-xs font-semibold text-teal-700">{item.step}</div>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Kategoriya klassifikatorini sinab ko‘rish
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Mahsulot nomi va do‘kon bo‘yicha qoida/kontekst tasniflash qanday ishlashini tekshiring.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="test-item-input" className="block text-xs font-medium text-slate-700 mb-1">
                Mahsulot nomi
              </label>
              <input
                id="test-item-input"
                type="text"
                value={testItem}
                onChange={(e) => setTestItem(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                placeholder="Masalan: Sut 1L"
              />
            </div>
            <div>
              <label htmlFor="test-store-input" className="block text-xs font-medium text-slate-700 mb-1">
                Do‘kon nomi (ixtiyoriy)
              </label>
              <input
                id="test-store-input"
                type="text"
                value={testStore}
                onChange={(e) => setTestStore(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                placeholder="Masalan: Korzinka"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-slate-200 rounded-md bg-slate-50 px-4 py-3 text-sm">
            <div>
              <span className="text-slate-500">Aniqlangan kategoriya: </span>
              <span className="font-semibold text-slate-900">{prediction.category}</span>
            </div>
            <div className="font-mono text-xs text-slate-600 tabular-nums">
              Usul: {prediction.method} · Ishonchlilik: {Math.round(prediction.confidence * 100)}%
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-base font-semibold text-slate-900">PostgreSQL ma’lumotlar bazasi sxemasi</h3>
          <p className="mt-1 text-xs text-slate-500">
            Drizzle ORM va Cloud SQL PostgreSQL asosidagi normallashtirilgan jadvallar.
          </p>

          <div className="mt-4 divide-y divide-slate-200 border border-slate-200 rounded-md">
            {SCHEMA_TABLES.map((tbl) => (
              <div key={tbl.name} className="p-3">
                <div className="font-mono text-xs font-semibold text-teal-700">{tbl.name}</div>
                <p className="mt-1 font-mono text-xs text-slate-600 leading-relaxed">{tbl.columns}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
