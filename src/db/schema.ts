import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const receipts = pgTable('receipts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  storeName: text('store_name').notNull(),
  receiptDate: text('receipt_date').notNull(), // YYYY-MM-DD
  receiptNumber: text('receipt_number'),
  currency: text('currency').notNull().default('UZS'),
  totalAmount: doublePrecision('total_amount').notNull().default(0),
  primaryCategory: text('primary_category').notNull().default('Boshqa'),
  rawOcrText: text('raw_ocr_text'),
  preprocessingSummary: text('preprocessing_summary'),
  sourceType: text('source_type').notNull().default('ocr'), // 'ocr' | 'text' | 'manual'
  createdAt: timestamp('created_at').defaultNow(),
});

export const receiptItems = pgTable('receipt_items', {
  id: serial('id').primaryKey(),
  receiptId: integer('receipt_id')
    .references(() => receipts.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  quantity: doublePrecision('quantity').notNull().default(1),
  unitPrice: doublePrecision('unit_price').notNull().default(0),
  totalPrice: doublePrecision('total_price').notNull().default(0),
  category: text('category').notNull().default('Boshqa'),
  classificationMethod: text('classification_method').notNull().default('rule'),
});

export const usersRelations = relations(users, ({ many }) => ({
  receipts: many(receipts),
}));

export const receiptsRelations = relations(receipts, ({ one, many }) => ({
  owner: one(users, {
    fields: [receipts.userId],
    references: [users.id],
  }),
  items: many(receiptItems),
}));

export const receiptItemsRelations = relations(receiptItems, ({ one }) => ({
  receipt: one(receipts, {
    fields: [receiptItems.receiptId],
    references: [receipts.id],
  }),
}));
