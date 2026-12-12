# Fitnes sayt

Kerak: Node.js 20.12 yoki yangiroq.

## Ishga tushirish
1. `npm install`
2. `.env.example` faylidan nusxa olib, nomini `.env` qiling va ikki qatorni to'ldiring: `ADMIN_EMAIL=emailingiz` va `ADMIN_PASSWORD=uzun-parolingiz`
3. `npm run dev` — sayt: http://localhost:5173 , admin: http://localhost:5173/#/admin

## Internetga joylash
`npm run build`, keyin `npm start`. Doimiy ishlaydigan Node serveri va doimiy disk kerak (VPS yoki disk ulangan hosting). HTTPS yoqing.

## Birinchi ish
Admin > Sozlamalar: nom, manzil, telefon, narxlar va to'lov kartasini o'zingiznikiga almashtiring.

## Eslatma
- Ma'lumotlar `data/db.json` faylida. Uni vaqti-vaqti bilan nusxalab qo'ying.
- Karta to'lovi: mijoz pulni kartangizga o'tkazadi, admin tekshirib tasdiqlaydi. Avtomatik to'lov uchun Payme yoki Click bilan merchant shartnomasi kerak.
- Server qayta ishga tushsa, admin qaytadan kiradi.
# fitnes
