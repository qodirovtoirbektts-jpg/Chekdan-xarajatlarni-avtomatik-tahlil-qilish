# ChekTahlil — Chekdan xarajatlarni avtomatik tahlil qilish

Do‘kon cheklarini kompyuter ko‘rishi (deskew, denoise, kontrast, binarlashtirish) va OCR orqali o‘qib, mahsulotlar, miqdor, narx hamda xarajat kategoriyalarini avtomatik ajratuvchi web tizim.

## Imkoniyatlar
- **Chek skaneri va CV tayyorlash**: Rasmni yuklash yoki namuna chek tanlash, burchakni tekislash (deskew), shovqinni kamaytirish (denoise), kontrast va binarlashtirish sozlamalari.
- **OCR va matn parseri**: Server-side multimodal OCR (`/api/receipts/scan`) va tuzilgan matn parseri orqali do‘kon nomi, sana, chek raqami va har bir mahsulotni ajratish.
- **Kategoriyalash**: O‘zbek, rus va ingliz tilidagi mahsulotlar va do‘kon konteksti asosida 8 ta kategoriya bo‘yicha avtomatik tasniflash.
- **Tahlil va CSV eksport**: Oylik xarajatlar grafigi, kategoriya statistikasi, qidiruv/filtr va Excel/Pandas uchun UTF-8 BOM CSV eksporti.
- **PostgreSQL va Google Auth**: Cloud SQL PostgreSQL bazasi (Drizzle ORM) va Firebase Authentication orqali foydalanuvchi ma’lumotlarini saqlash.

## Ishga tushirish
1. `npm install`
2. `.env.example` asosida muhit o‘zgaruvchilarini sozlang (`GEMINI_API_KEY`, `SQL_*`).
3. `npm run dev` — serverni `http://localhost:3000` manzilida ishga tushirish.
4. `npx --yes tsx --test src/utils/receiptParser.test.ts` — parser va klassifikator testlarini ishga tushirish.
