import express from 'express'
import http from 'http'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { Server } from 'socket.io'
import { db, save } from './db.js'

if (fs.existsSync('.env')) process.loadEnvFile('.env')
const EMAIL = (process.env.ADMIN_EMAIL || 'admin@fitnes.uz').trim().toLowerCase()
if (!process.env.ADMIN_EMAIL) console.log('Admin email:', EMAIL)
const PASSWORD = process.env.ADMIN_PASSWORD || crypto.randomBytes(5).toString('hex')
if (!process.env.ADMIN_PASSWORD) console.log('Vaqtinchalik admin paroli:', PASSWORD)

const app = express()
const server = http.createServer(app)
const io = new Server(server)
app.use(express.json({ limit: '100kb' }))

const tokens = new Map()          // token -> tugash vaqti
const valid = t => (tokens.get(t) || 0) > Date.now()
const hits = new Map()            // spamdan himoya
const limit = (max) => (req, res, next) => {
  const key = req.ip + req.path, now = Date.now()
  const list = (hits.get(key) || []).filter(t => now - t < 10 * 60000)
  if (list.length >= max) return res.status(429).json({ error: "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring." })
  hits.set(key, [...list, now]); next()
}
io.use((s, next) => { if (valid(s.handshake.auth?.token)) s.join('admin'); next() })

const id = () => crypto.randomUUID()
const text = (v, n = 100) => String(v ?? '').trim().slice(0, n)
const money = v => Math.max(0, Math.round(Number(v) || 0))
const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10) // Toshkent
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))
function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const fail = (res, msg, code = 400) => res.status(code).json({ error: msg })
const changed = () => { save(); io.to('admin').emit('changed') }
const phoneOk = p => /^\+?\d{9,13}$/.test(p.replace(/[\s()-]/g, ''))

// ---------- Ommaviy ----------
app.get('/api/settings', (req, res) => res.json(db.settings))

const publicReviews = () => db.reviews.map(({ id, name, rating, comment, date }) => ({ id, name, rating, comment, date }))
app.get('/api/reviews', (req, res) => res.json(publicReviews()))
app.post('/api/reviews', limit(3), (req, res) => {
  const name = text(req.body?.name, 40), comment = text(req.body?.comment, 500), rating = Number(req.body?.rating)
  if (!name || !comment || ![1, 2, 3, 4, 5].includes(rating)) return fail(res, 'Ism, baho va fikringizni kiriting')
  db.reviews.unshift({ id: id(), name, comment, rating, date: today() }); changed(); io.emit('reviews')
  res.json({ ok: true })
})

app.post('/api/apply', limit(5), (req, res) => {
  const b = req.body || {}
  const a = { id: id(), firstName: text(b.firstName, 40), lastName: text(b.lastName, 40), phone: text(b.phone, 20),
    planId: text(b.planId, 20), time: text(b.time, 30), status: 'yangi', createdAt: new Date().toISOString() }
  if (!a.firstName || !a.lastName || !phoneOk(a.phone)) return fail(res, "Ism, familiya va telefon raqamini to'g'ri kiriting")
  db.applications.unshift(a); changed()
  res.json({ id: a.id })
})

// Mijoz kartaga o'tkazganini xabar qiladi; admin tekshirib tasdiqlaydi
app.post('/api/pay-notice', limit(5), (req, res) => {
  const a = db.applications.find(x => x.id === req.body?.applicationId)
  const amount = money(req.body?.amount), last4 = text(req.body?.last4, 4)
  if (!a) return fail(res, 'Ariza topilmadi', 404)
  if (!amount || !/^\d{4}$/.test(last4)) return fail(res, "Summa va kartangizning oxirgi 4 raqamini kiriting")
  a.notice = { amount, last4, at: new Date().toISOString() }; changed()
  res.json({ ok: true })
})

// ---------- Chat: har bir suhbat maxfiy kalit bilan ochiladi ----------
const findChat = key => typeof key === 'string' && key ? db.chats.find(c => c.key === key) : null
const chatChanged = c => { changed(); io.to('chat:' + c.id).emit('chat') }
function addMessage(c, from, value) {
  c.messages = [...c.messages, { from, text: value, at: new Date().toISOString() }].slice(-200)
  c.updatedAt = new Date().toISOString()
  if (from === 'user') c.unread += 1; else c.unread = 0
  db.chats = [c, ...db.chats.filter(x => x !== c)]
}
io.on('connection', s => s.on('chat:join', key => { const c = findChat(key); if (c) s.join('chat:' + c.id) }))

app.post('/api/chat/start', limit(3), (req, res) => {
  const name = text(req.body?.name, 40), message = text(req.body?.text, 1000)
  if (!name || !message) return fail(res, 'Ism va xabaringizni yozing')
  const c = { id: id(), key: crypto.randomBytes(24).toString('hex'), name, phone: text(req.body?.phone, 20), messages: [], unread: 0 }
  addMessage(c, 'user', message); chatChanged(c)
  res.json({ key: c.key })
})
app.post('/api/chat/history', (req, res) => {
  const c = findChat(req.body?.key)
  return c ? res.json({ messages: c.messages }) : fail(res, 'Suhbat topilmadi', 404)
})
app.post('/api/chat/send', limit(40), (req, res) => {
  const c = findChat(req.body?.key), message = text(req.body?.text, 1000)
  if (!c) return fail(res, 'Suhbat topilmadi', 404)
  if (!message) return fail(res, 'Xabar yozing')
  addMessage(c, 'user', message); chatChanged(c)
  res.json({ ok: true })
})

app.post('/api/login', limit(10), (req, res) => {
  const hash = v => crypto.createHash('sha256').update(String(v)).digest()
  const emailOk = crypto.timingSafeEqual(hash(String(req.body?.email ?? '').trim().toLowerCase()), hash(EMAIL))
  const passOk = crypto.timingSafeEqual(hash(req.body?.password), hash(PASSWORD))
  if (!emailOk || !passOk) return fail(res, "Email yoki parol noto'g'ri", 401)
  const token = crypto.randomBytes(24).toString('hex')
  tokens.set(token, Date.now() + 12 * 3600000)
  res.json({ token })
})

// ---------- Admin ----------
const admin = express.Router()
admin.use((req, res, next) => valid(req.headers.authorization) ? next() : fail(res, 'Qayta kiring', 401))
admin.get('/data', (req, res) => res.json({ ...db, chats: db.chats.map(({ key, ...c }) => c), today: today() }))

function addMember(b) {
  const plan = db.settings.plans.find(p => p.id === b.planId)
  const firstName = text(b.firstName, 40), lastName = text(b.lastName, 40), phone = text(b.phone, 20)
  if (!firstName || !lastName || !phoneOk(phone) || !plan) return null
  const joinedAt = isDate(b.joinedAt) ? b.joinedAt : today()
  const m = { id: id(), firstName, lastName, phone, note: text(b.note, 200), time: text(b.time, 30), joinedAt,
    planTitle: plan.title, expiresAt: addMonths(joinedAt, plan.months), charged: plan.price }
  db.members.unshift(m)
  return m
}
const addPayment = (m, amount, method) => db.payments.unshift({ id: id(), memberId: m.id,
  name: `${m.firstName} ${m.lastName}`, amount, method: text(method, 20) || 'Naqd', date: today() })

admin.post('/members', (req, res) => {
  const m = addMember(req.body || {})
  if (!m) return fail(res, "Ma'lumotlarni to'liq kiriting")
  if (money(req.body.paid)) addPayment(m, money(req.body.paid), req.body.method)
  changed(); res.json(m)
})
admin.put('/members/:id', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  if (!m) return fail(res, "A'zo topilmadi", 404)
  const b = req.body || {}
  if (!text(b.firstName) || !text(b.lastName) || !phoneOk(text(b.phone, 20))) return fail(res, "Ism, familiya, telefonni tekshiring")
  Object.assign(m, { firstName: text(b.firstName, 40), lastName: text(b.lastName, 40), phone: text(b.phone, 20), note: text(b.note, 200),
    joinedAt: isDate(b.joinedAt) ? b.joinedAt : m.joinedAt, expiresAt: isDate(b.expiresAt) ? b.expiresAt : m.expiresAt, charged: money(b.charged) })
  changed(); res.json(m)
})
admin.post('/members/:id/pay', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  if (!m || !money(req.body?.amount)) return fail(res, 'Summani kiriting')
  addPayment(m, money(req.body.amount), req.body.method); changed(); res.json({ ok: true })
})
admin.post('/members/:id/renew', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  const plan = db.settings.plans.find(p => p.id === req.body?.planId)
  if (!m || !plan) return fail(res, 'Tarifni tanlang')
  m.expiresAt = addMonths(m.expiresAt > today() ? m.expiresAt : today(), plan.months)
  m.charged += plan.price; m.planTitle = plan.title
  changed(); res.json(m)
})

admin.post('/applications/:id/accept', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || a.status === 'qabul qilindi') return fail(res, 'Ariza topilmadi yoki allaqachon qabul qilingan')
  const m = addMember({ ...a, planId: req.body?.planId || a.planId })
  if (!m) return fail(res, 'Tarifni tanlang')
  if (money(req.body?.paid)) addPayment(m, money(req.body.paid), 'Karta')
  a.status = 'qabul qilindi'; changed(); res.json(m)
})
admin.post('/applications/:id/status', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || !["bog'lanildi", 'rad etildi'].includes(req.body?.status)) return fail(res, "Noto'g'ri so'rov")
  a.status = req.body.status; changed(); res.json(a)
})

admin.post('/expenses', (req, res) => {
  const title = text(req.body?.title), amount = money(req.body?.amount)
  if (!title || !amount) return fail(res, 'Nomi va summani kiriting')
  db.expenses.unshift({ id: id(), title, amount, date: today() }); changed(); res.json({ ok: true })
})
admin.post('/chats/:id/reply', (req, res) => {
  const c = db.chats.find(x => x.id === req.params.id), message = text(req.body?.text, 1000)
  if (!c || !message) return fail(res, 'Xabar yozing')
  addMessage(c, 'admin', message); chatChanged(c); res.json({ ok: true })
})
admin.post('/chats/:id/read', (req, res) => {
  const c = db.chats.find(x => x.id === req.params.id)
  if (c?.unread) { c.unread = 0; changed() }
  res.json({ ok: true })
})
for (const key of ['members', 'applications', 'payments', 'expenses', 'reviews', 'chats'])
  admin.delete(`/${key}/:id`, (req, res) => {
    db[key] = db[key].filter(x => x.id !== req.params.id) // to'lovlar tarixi a'zo o'chsa ham qoladi
    changed(); if (key === 'reviews') io.emit('reviews'); if (key === 'chats') io.to('chat:' + req.params.id).emit('chat'); res.json({ ok: true })
  })

admin.put('/settings', (req, res) => {
  const b = req.body || {}, s = db.settings
  for (const k of ['name', 'slogan', 'address', 'mapQuery', 'phone', 'hours', 'enroll', 'duration', 'cardNumber', 'cardOwner', 'telegram', 'instagram'])
    if (k in b) s[k] = text(b[k], 300)
  if (Array.isArray(b.amenities)) s.amenities = b.amenities.map(x => text(x, 60)).filter(Boolean).slice(0, 20)
  if (Array.isArray(b.plans)) s.plans = b.plans.slice(0, 8).map(p => ({ id: text(p.id, 20), title: text(p.title, 30), months: Math.max(1, money(p.months)), price: money(p.price) }))
  changed(); io.emit('settings'); res.json(s)
})
app.use('/api/admin', admin)

const dist = path.resolve('dist')
app.use(express.static(dist))
app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')))
const PORT = process.env.PORT || 4000
server.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`))
