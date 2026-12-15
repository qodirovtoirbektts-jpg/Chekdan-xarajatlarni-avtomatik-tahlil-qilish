import { desc, eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import { receiptItems, receipts, users } from './schema.ts';
import type { ReceiptInput, ReceiptRecord } from '../types/receipt.ts';
import { normalizeCategory } from '../utils/receiptParser.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: displayName ?? null })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: displayName ?? null },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Foydalanuvchi ma’lumotlarini saqlashda xatolik yuz berdi.', { cause: error });
  }
}

export async function getReceiptsForFirebaseUid(uid: string): Promise<ReceiptRecord[]> {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return [];
    const userId = userRows[0].id;

    const receiptRows = await db
      .select()
      .from(receipts)
      .where(eq(receipts.userId, userId))
      .orderBy(desc(receipts.receiptDate), desc(receipts.id));

    if (receiptRows.length === 0) return [];

    const allItems = await db
      .select({
        id: receiptItems.id,
        receiptId: receiptItems.receiptId,
        name: receiptItems.name,
        quantity: receiptItems.quantity,
        unitPrice: receiptItems.unitPrice,
        totalPrice: receiptItems.totalPrice,
        category: receiptItems.category,
        classificationMethod: receiptItems.classificationMethod,
      })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .where(eq(receipts.userId, userId));

    const itemsByReceipt = new Map<number, ReceiptRecord['items']>();
    for (const item of allItems) {
      const list = itemsByReceipt.get(item.receiptId) ?? [];
      list.push({
        id: item.id,
        receiptId: item.receiptId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        category: normalizeCategory(item.category),
        classificationMethod:
          item.classificationMethod === 'ml' || item.classificationMethod === 'manual'
            ? item.classificationMethod
            : 'rule',
      });
      itemsByReceipt.set(item.receiptId, list);
    }

    return receiptRows.map((row) => ({
      id: row.id,
      storeName: row.storeName,
      receiptDate: row.receiptDate,
      receiptNumber: row.receiptNumber ?? undefined,
      currency: row.currency,
      totalAmount: row.totalAmount,
      primaryCategory: normalizeCategory(row.primaryCategory),
      rawOcrText: row.rawOcrText ?? undefined,
      preprocessingSummary: row.preprocessingSummary ?? undefined,
      sourceType:
        row.sourceType === 'text' || row.sourceType === 'manual' ? row.sourceType : 'ocr',
      createdAt: row.createdAt ? row.createdAt.toISOString() : undefined,
      items: itemsByReceipt.get(row.id) ?? [],
    }));
  } catch (error) {
    console.error('Database receipt fetch failed:', error);
    throw new Error('Cheklar ro‘yxatini o‘qishda xatolik yuz berdi.', { cause: error });
  }
}

export async function createReceiptForUser(
  uid: string,
  email: string,
  displayName: string | undefined,
  payload: ReceiptInput,
): Promise<ReceiptRecord> {
  try {
    const user = await getOrCreateUser(uid, email, displayName);

    const created = await db.transaction(async (tx) => {
      const [insertedReceipt] = await tx
        .insert(receipts)
        .values({
          userId: user.id,
          storeName: payload.storeName,
          receiptDate: payload.receiptDate,
          receiptNumber: payload.receiptNumber ?? null,
          currency: payload.currency || 'UZS',
          totalAmount: payload.totalAmount,
          primaryCategory: payload.primaryCategory,
          rawOcrText: payload.rawOcrText ?? null,
          preprocessingSummary: payload.preprocessingSummary ?? null,
          sourceType: payload.sourceType || 'ocr',
        })
        .returning();

      let insertedItems: ReceiptRecord['items'] = [];
      if (payload.items && payload.items.length > 0) {
        const rows = await tx
          .insert(receiptItems)
          .values(
            payload.items.map((item) => ({
              receiptId: insertedReceipt.id,
              name: item.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              category: item.category,
              classificationMethod: item.classificationMethod ?? 'rule',
            })),
          )
          .returning();

        insertedItems = rows.map((row) => ({
          id: row.id,
          receiptId: row.receiptId,
          name: row.name,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          totalPrice: row.totalPrice,
          category: normalizeCategory(row.category),
          classificationMethod:
            row.classificationMethod === 'ml' || row.classificationMethod === 'manual'
              ? row.classificationMethod
              : 'rule',
        }));
      }

      const normalizedSourceType: ReceiptRecord['sourceType'] =
        insertedReceipt.sourceType === 'text' || insertedReceipt.sourceType === 'manual'
          ? insertedReceipt.sourceType
          : 'ocr';

      return {
        id: insertedReceipt.id,
        storeName: insertedReceipt.storeName,
        receiptDate: insertedReceipt.receiptDate,
        receiptNumber: insertedReceipt.receiptNumber ?? undefined,
        currency: insertedReceipt.currency,
        totalAmount: insertedReceipt.totalAmount,
        primaryCategory: normalizeCategory(insertedReceipt.primaryCategory),
        rawOcrText: insertedReceipt.rawOcrText ?? undefined,
        preprocessingSummary: insertedReceipt.preprocessingSummary ?? undefined,
        sourceType: normalizedSourceType,
        createdAt: insertedReceipt.createdAt ? insertedReceipt.createdAt.toISOString() : undefined,
        items: insertedItems,
      };
    });

    return created;
  } catch (error) {
    console.error('Database receipt creation failed:', error);
    throw new Error('Chekni ma’lumotlar bazasiga saqlashda xatolik yuz berdi.', { cause: error });
  }
}

export async function updateReceiptForUser(
  uid: string,
  receiptId: number,
  payload: ReceiptInput,
): Promise<ReceiptRecord | null> {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return null;
    const userId = userRows[0].id;

    const updated = await db.transaction(async (tx) => {
      const [updatedReceipt] = await tx
        .update(receipts)
        .set({
          storeName: payload.storeName,
          receiptDate: payload.receiptDate,
          receiptNumber: payload.receiptNumber ?? null,
          currency: payload.currency || 'UZS',
          totalAmount: payload.totalAmount,
          primaryCategory: payload.primaryCategory,
          rawOcrText: payload.rawOcrText ?? null,
          preprocessingSummary: payload.preprocessingSummary ?? null,
          sourceType: payload.sourceType || 'ocr',
        })
        .where(and(eq(receipts.id, receiptId), eq(receipts.userId, userId)))
        .returning();

      if (!updatedReceipt) return null;

      await tx.delete(receiptItems).where(eq(receiptItems.receiptId, receiptId));

      let insertedItems: ReceiptRecord['items'] = [];
      if (payload.items && payload.items.length > 0) {
        const rows = await tx
          .insert(receiptItems)
          .values(
            payload.items.map((item) => ({
              receiptId,
              name: item.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              category: item.category,
              classificationMethod: item.classificationMethod ?? 'manual',
            })),
          )
          .returning();

        insertedItems = rows.map((row) => ({
          id: row.id,
          receiptId: row.receiptId,
          name: row.name,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          totalPrice: row.totalPrice,
          category: normalizeCategory(row.category),
          classificationMethod:
            row.classificationMethod === 'ml' || row.classificationMethod === 'manual'
              ? row.classificationMethod
              : 'rule',
        }));
      }

      const normalizedSourceType: ReceiptRecord['sourceType'] =
        updatedReceipt.sourceType === 'text' || updatedReceipt.sourceType === 'manual'
          ? updatedReceipt.sourceType
          : 'ocr';

      return {
        id: updatedReceipt.id,
        storeName: updatedReceipt.storeName,
        receiptDate: updatedReceipt.receiptDate,
        receiptNumber: updatedReceipt.receiptNumber ?? undefined,
        currency: updatedReceipt.currency,
        totalAmount: updatedReceipt.totalAmount,
        primaryCategory: normalizeCategory(updatedReceipt.primaryCategory),
        rawOcrText: updatedReceipt.rawOcrText ?? undefined,
        preprocessingSummary: updatedReceipt.preprocessingSummary ?? undefined,
        sourceType: normalizedSourceType,
        createdAt: updatedReceipt.createdAt ? updatedReceipt.createdAt.toISOString() : undefined,
        items: insertedItems,
      };
    });

    return updated;
  } catch (error) {
    console.error('Database receipt update failed:', error);
    throw new Error('Chekni yangilashda xatolik yuz berdi.', { cause: error });
  }
}

export async function deleteReceiptForUser(uid: string, receiptId: number): Promise<boolean> {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return false;
    const userId = userRows[0].id;

    const deleted = await db
      .delete(receipts)
      .where(and(eq(receipts.id, receiptId), eq(receipts.userId, userId)))
      .returning({ id: receipts.id });

    return deleted.length > 0;
  } catch (error) {
    console.error('Database receipt deletion failed:', error);
    throw new Error('Chekni o‘chirishda xatolik yuz berdi.', { cause: error });
  }
}

