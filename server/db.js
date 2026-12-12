import fs from 'fs'
import path from 'path'
const dir = path.resolve('data')
const file = path.join(dir, 'db.json')
const initial = {
  settings: {
    name: 'IRON PULSE',
    slogan: "Bahonalarni eshik ortida qoldiring",
    address: "Toshkent, manzilni admin panelda kiriting",
    mapQuery: 'Toshkent',
    phone: '+998 90 000 00 00',
    hours: 'Dushanba–Shanba: 06:00–23:00, Yakshanba: 08:00–20:00',
    enroll: "Istalgan kuni yozilishingiz mumkin. Oylik muddat boshlagan kuningizdan hisoblanadi.",
    duration: "Bir mashg'ulot 1–1,5 soat. Haftasiga 3–4 marta tavsiya etiladi.",
    cardNumber: '',
    cardOwner: '',
    telegram: '',
    instagram: '',
    amenities: ['Trenajyor zali', 'Kardio zona', 'Erkin vazn zonasi', 'Shaxsiy murabbiy', 'Dush va kiyinish xonasi', 'Shaxsiy shkafchalar'],
    plans: [
      { id: 'm1', title: '1 oy', months: 1, price: 300000 },
      { id: 'm3', title: '3 oy', months: 3, price: 800000 },
      { id: 'm6', title: '6 oy', months: 6, price: 1500000 },
      { id: 'm12', title: '12 oy', months: 12, price: 2700000 }
    ]
  },
  applications: [], members: [], payments: [], expenses: [], reviews: [], chats: []
}
fs.mkdirSync(dir, { recursive: true })
export const db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : initial
db.settings = { ...initial.settings, ...db.settings } // yangi maydonlar eski bazaga qo'shiladi
db.reviews ||= []
db.chats ||= []
export function save() {
  fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2))
  fs.renameSync(file + '.tmp', file)
}
save()
