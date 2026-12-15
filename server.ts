import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createReceiptForUser,
  deleteReceiptForUser,
  getOrCreateUser,
  getReceiptsForFirebaseUid,
  updateReceiptForUser,
} from './src/db/receipts.ts';
import {
  classifyExpenseItem,
  determinePrimaryCategory,
  normalizeCategory,
  parseReceiptText,
} from './src/utils/receiptParser.ts';
import type { ReceiptInput, ReceiptItemInput } from './src/types/receipt.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/receipts/scan', async (req, res) => {
  try {
    const { imageBase64, mimeType, rawText } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      rawText?: string;
    };

    if (rawText && !imageBase64) {
      const parsed = parseReceiptText(rawText);
      res.json({ receipt: parsed, engine: 'rule-parser' });
      return;
    }

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Chek rasmi yoki OCR matni yuborilishi shart.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'Gemini API kaliti sozlanmagan. Chek matnini qo‘lda kiritib tahlil qilishingiz mumkin.',
      });
      return;
    }

    const base64Clean = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: base64Clean,
            },
          },
          {
            text:
              'You are a high-precision receipt OCR & expense extraction engine supporting Uzbek (Latin & Cyrillic), Russian, and English thermal receipts. Extract storeName, receiptDate (YYYY-MM-DD), receiptNumber, currency (default UZS), rawOcrText, subtotalAmount (optional), taxAmount (optional), discountAmount (optional), totalAmount, and every line item (name, quantity, unitPrice, totalPrice, category). Categorize each item strictly into one of: Oziq-ovqat, Ichimliklar, Kafe va restoran, Dorixona, Maishiy kimyo, Transport, Texnika, Boshqa.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            storeName: { type: Type.STRING },
            receiptDate: { type: Type.STRING },
            receiptNumber: { type: Type.STRING },
            currency: { type: Type.STRING },
            subtotalAmount: { type: Type.NUMBER },
            taxAmount: { type: Type.NUMBER },
            discountAmount: { type: Type.NUMBER },
            totalAmount: { type: Type.NUMBER },
            rawOcrText: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unitPrice: { type: Type.NUMBER },
                  totalPrice: { type: Type.NUMBER },
                  category: { type: Type.STRING },
                },
                required: ['name', 'quantity', 'unitPrice', 'totalPrice', 'category'],
              },
            },
          },
          required: ['storeName', 'receiptDate', 'currency', 'totalAmount', 'items'],
        },
      },
    });

    const jsonStr = (response.text ?? '{}').trim();
    const rawParsed = JSON.parse(jsonStr) as {
      storeName?: string;
      receiptDate?: string;
      receiptNumber?: string;
      currency?: string;
      subtotalAmount?: number;
      taxAmount?: number;
      discountAmount?: number;
      totalAmount?: number;
      rawOcrText?: string;
      items?: Array<{
        name?: string;
        quantity?: number;
        unitPrice?: number;
        totalPrice?: number;
        category?: string;
      }>;
    };

    const storeName = (rawParsed.storeName || 'Noma’lum do‘kon').trim();
    const items: ReceiptItemInput[] = (rawParsed.items ?? []).map((item) => {
      const name = (item.name || 'Mahsulot').trim();
      const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
      const totalPrice = Number(item.totalPrice) >= 0 ? Number(item.totalPrice) : 0;
      const unitPrice =
        Number(item.unitPrice) > 0
          ? Number(item.unitPrice)
          : qty > 0
            ? Math.round((totalPrice / qty) * 100) / 100
            : totalPrice;

      const aiCat = normalizeCategory(item.category);
      const ruleHit = classifyExpenseItem(name, storeName);
      const category = aiCat !== 'Boshqa' ? aiCat : ruleHit.category;
      const classificationMethod = aiCat !== 'Boshqa' ? 'ml' : ruleHit.method;

      return {
        name,
        quantity: qty,
        unitPrice,
        totalPrice,
        category,
        classificationMethod,
      };
    });

    const computedTotal = items.reduce((sum, i) => sum + i.totalPrice, 0);
    const totalAmount =
      Number(rawParsed.totalAmount) > 0 ? Number(rawParsed.totalAmount) : computedTotal;

    const receipt: ReceiptInput = {
      storeName,
      receiptDate:
        rawParsed.receiptDate && /^\d{4}-\d{2}-\d{2}$/.test(rawParsed.receiptDate)
          ? rawParsed.receiptDate
          : new Date().toISOString().slice(0, 10),
      receiptNumber: rawParsed.receiptNumber || undefined,
      currency: rawParsed.currency || 'UZS',
      totalAmount,
      subtotalAmount: Number(rawParsed.subtotalAmount) > 0 ? Number(rawParsed.subtotalAmount) : undefined,
      taxAmount: Number(rawParsed.taxAmount) > 0 ? Number(rawParsed.taxAmount) : undefined,
      discountAmount: Number(rawParsed.discountAmount) > 0 ? Number(rawParsed.discountAmount) : undefined,
      primaryCategory: determinePrimaryCategory(items, storeName),
      rawOcrText: rawParsed.rawOcrText || '',
      sourceType: 'ocr',
      items,
    };

    res.json({ receipt, engine: 'gemini-ocr' });
  } catch (error: unknown) {
    console.error('Receipt scan failed:', error);
    const message =
      error instanceof Error ? error.message : 'Chekni OCR orqali o‘qishda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/receipts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    await getOrCreateUser(uid, email, name);
    const rows = await getReceiptsForFirebaseUid(uid);
    res.json({ receipts: rows });
  } catch (error: unknown) {
    console.error('Failed to fetch receipts:', error);
    const message = error instanceof Error ? error.message : 'Cheklarni yuklashda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

function sanitizeReceiptPayload(body: Partial<ReceiptInput>): ReceiptInput {
  const storeName = (body.storeName ?? '').trim();
  const items: ReceiptItemInput[] = Array.isArray(body.items)
    ? body.items
        .filter((item) => item && item.name && item.name.trim())
        .map((item) => {
          const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
          const totalPrice = Number(item.totalPrice) >= 0 ? Number(item.totalPrice) : 0;
          const unitPrice =
            Number(item.unitPrice) >= 0
              ? Number(item.unitPrice)
              : qty > 0
                ? Math.round((totalPrice / qty) * 100) / 100
                : 0;
          return {
            name: item.name.trim(),
            quantity: qty,
            unitPrice,
            totalPrice,
            category: normalizeCategory(item.category),
            classificationMethod: item.classificationMethod ?? 'manual',
          };
        })
    : [];

  const totalAmount =
    Number(body.totalAmount) >= 0
      ? Number(body.totalAmount)
      : items.reduce((sum, i) => sum + i.totalPrice, 0);

  return {
    storeName,
    receiptDate:
      body.receiptDate && /^\d{4}-\d{2}-\d{2}$/.test(body.receiptDate)
        ? body.receiptDate
        : new Date().toISOString().slice(0, 10),
    receiptNumber: body.receiptNumber?.trim() || undefined,
    currency: body.currency || 'UZS',
    totalAmount,
    primaryCategory:
      body.primaryCategory && body.primaryCategory !== 'Boshqa'
        ? normalizeCategory(body.primaryCategory)
        : determinePrimaryCategory(items, storeName),
    rawOcrText: body.rawOcrText,
    preprocessingSummary: body.preprocessingSummary,
    sourceType: body.sourceType ?? 'ocr',
    items,
  };
}

app.post('/api/receipts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const body = req.body as Partial<ReceiptInput>;

    if (!body.storeName || !body.storeName.trim()) {
      res.status(400).json({ error: 'Do‘kon nomi kiritilishi shart.' });
      return;
    }

    const payload = sanitizeReceiptPayload(body);
    const created = await createReceiptForUser(uid, email, name, payload);
    res.status(201).json({ receipt: created });
  } catch (error: unknown) {
    console.error('Failed to create receipt:', error);
    const message = error instanceof Error ? error.message : 'Chekni saqlashda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/receipts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri chek identifikatori.' });
      return;
    }

    const body = req.body as Partial<ReceiptInput>;
    if (!body.storeName || !body.storeName.trim()) {
      res.status(400).json({ error: 'Do‘kon nomi kiritilishi shart.' });
      return;
    }

    const payload = sanitizeReceiptPayload(body);
    const updated = await updateReceiptForUser(uid, id, payload);
    if (!updated) {
      res.status(404).json({ error: 'Yangilanadigan chek topilmadi.' });
      return;
    }
    res.json({ receipt: updated });
  } catch (error: unknown) {
    console.error('Failed to update receipt:', error);
    const message = error instanceof Error ? error.message : 'Chekni yangilashda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/receipts/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const body = req.body as { receipts?: ReceiptInput[] };

    if (!Array.isArray(body.receipts) || body.receipts.length === 0) {
      res.status(400).json({ error: 'Import uchun cheklar ro‘yxati bo‘sh.' });
      return;
    }

    const createdList = [];
    for (const r of body.receipts.slice(0, 20)) {
      if (!r || !r.storeName) continue;
      const created = await createReceiptForUser(uid, email, name, {
        ...r,
        primaryCategory: normalizeCategory(r.primaryCategory),
        items: (r.items ?? []).map((item) => ({
          ...item,
          category: normalizeCategory(item.category),
        })),
      });
      createdList.push(created);
    }

    res.status(201).json({ importedCount: createdList.length, receipts: createdList });
  } catch (error: unknown) {
    console.error('Failed to import receipts:', error);
    const message = error instanceof Error ? error.message : 'Cheklarni import qilishda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/receipts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri chek identifikatori.' });
      return;
    }

    const deleted = await deleteReceiptForUser(uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Chek topilmadi.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error: unknown) {
    console.error('Failed to delete receipt:', error);
    const message = error instanceof Error ? error.message : 'Chekni o‘chirishda xatolik yuz berdi.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChekTahlil server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
