import React, { useCallback, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api, som } from './api.js'
import { stars } from './Reviews.jsx'
import { Messages } from './Chat.jsx'

const TABS = ['Bosh sahifa', 'Arizalar', 'Xabarlar', "A'zolar", "To'lovlar", 'Xarajatlar', 'Izohlar', 'Sozlamalar']
const sum = list => list.reduce((a, x) => a + x.amount, 0)

export default function Admin() {
  const [token, setToken] = useState(sessionStorage.token || '')
  const [data, setData] = useState(null)
  const [tab, setTab] = useState(TABS[0])
  const [modal, setModal] = useState(null)
  const [error, setError] = useState('')
  const logout = () => { delete sessionStorage.token; setToken(''); setData(null) }
  const load = useCallback(() => api('/admin/data').then(setData).catch(e => e.status === 401 ? logout() : setError(e.message)), [])

  useEffect(() => {
    if (!token) return
    load()
    const socket = io({ auth: { token } })
    socket.on('changed', load).on('connect', load)
    return () => socket.close()
  }, [token, load])

  if (!token) return <Login onLogin={t => { sessionStorage.token = t; setToken(t) }} />
  if (!data) return <div className="loading">{error || 'Yuklanmoqda…'}</div>

  const act = async (url, method, body) => {
    setError('')
    try { await api('/admin' + url, method, body); await load(); return true }
    catch (e) { setError(e.message); alert(e.message); return false }
  }
  const remove = (key, id) => confirm("Rostdan o'chirilsinmi?") && act(`/${key}/${id}`, 'DELETE')
  const { members, payments, applications, expenses, settings, today } = data
  const rows = members.map(m => {
    const paid = sum(payments.filter(p => p.memberId === m.id))
    const left = Math.round((Date.parse(m.expiresAt) - Date.parse(today)) / 86400000)
    return { ...m, paid, debt: m.charged - paid, left }
  })
  const fresh = applications.filter(a => a.status === 'yangi').length
  const unread = data.chats.reduce((a, c) => a + c.unread, 0)
  const ctx = { rows, data, act, remove, setModal, settings, today }

  return <div className="admin">
    <aside>
      <b className="logo">{settings.name}</b>
      {TABS.map(t => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}{t === 'Arizalar' && fresh > 0 && <em>{fresh}</em>}{t === 'Xabarlar' && unread > 0 && <em>{unread}</em>}</button>)}
      <a href="#/">Saytga qaytish</a>
      <button onClick={logout}>Chiqish</button>
    </aside>
    <main>
      <h2>{tab}</h2>
      {tab === 'Bosh sahifa' && <Dashboard {...ctx} />}
      {tab === 'Xabarlar' && <Chats {...ctx} />}
      {tab === 'Arizalar' && <Applications {...ctx} />}
      {tab === "A'zolar" && <Members {...ctx} />}
      {tab === "To'lovlar" && <Table head={['Sana', "A'zo", 'Summa', 'Usul', '']} rows={payments.map(p => [p.date, p.name, som(p.amount), p.method, <button className="mini red" onClick={() => remove('payments', p.id)}>O'chirish</button>])} />}
      {tab === 'Xarajatlar' && <Expenses {...ctx} expenses={expenses} />}
      {tab === 'Izohlar' && <Table head={['Sana', 'Ism', 'Baho', 'Izoh', 'Amallar']} rows={data.reviews.map(r => [r.date, r.name, <span className="stars">{stars(r.rating)}</span>, r.comment,
        <div className="actions"><button className="mini red" onClick={() => remove('reviews', r.id)}>O'chirish</button></div>])} />}
      {tab === 'Sozlamalar' && <Settings {...ctx} />}
    </main>
    {modal && <Modal {...modal} close={() => setModal(null)} />}
  </div>
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  return <form className="card login" onSubmit={async e => {
    e.preventDefault()
    try { onLogin((await api('/login', 'POST', { email, password })).token) } catch (err) { setError(err.message) }
  }}>
    <h2>Admin</h2>
    <label>Email<input type="email" required autoFocus autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label>Parol<input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    {error && <p className="error">{error}</p>}
    <button className="btn">Kirish</button>
    <a href="#/">← Saytga qaytish</a>
  </form>
}

function Table({ head, rows }) {
  return <div className="table"><table>
    <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-label={head[j]}>{c}</td>)}</tr>)
      : <tr><td colSpan={head.length}>Hozircha ma'lumot yo'q</td></tr>}</tbody>
  </table></div>
}

function Modal({ title, fields, submit, close }) {
  const [v, setV] = useState(() => Object.fromEntries(fields.map(f => [f.key, f.value ?? ''])))
  return <div className="overlay"><form className="card modal" onSubmit={async e => { e.preventDefault(); if (await submit(v)) close() }}>
    <h3>{title}</h3>
    {fields.map(f => <label key={f.key}>{f.label}
      {f.options ? <select value={v[f.key]} onChange={e => setV({ ...v, [f.key]: e.target.value })}>{f.options.map(([val, t]) => <option key={val} value={val}>{t}</option>)}</select>
        : <input type={f.type || 'text'} min="0" value={v[f.key]} onChange={e => setV({ ...v, [f.key]: e.target.value })} />}
    </label>)}
    <div className="row"><button className="btn">Saqlash</button><button type="button" className="btn ghost" onClick={close}>Bekor qilish</button></div>
  </form></div>
}

function Dashboard({ rows, data, today }) {
  const month = today.slice(0, 7)
  const income = sum(data.payments.filter(p => p.date.startsWith(month)))
  const spent = sum(data.expenses.filter(p => p.date.startsWith(month)))
  const stats = [
    ["Faol a'zolar", rows.filter(r => r.left >= 0).length],
    ['Yangi arizalar', data.applications.filter(a => a.status === 'yangi').length],
    ['Shu oy tushum', som(income)], ['Shu oy xarajat', som(spent)], ['Shu oy foyda', som(income - spent)],
    ['Umumiy qarz', som(rows.reduce((a, r) => a + Math.max(0, r.debt), 0))]
  ]
  const soon = rows.filter(r => r.left <= 5)
  return <>
    <div className="grid">{stats.map(([t, v]) => <div className="card stat" key={t}><span>{t}</span><strong>{v}</strong></div>)}</div>
    <h3>Muddati tugayotgan yoki tugagan</h3>
    <Table head={["A'zo", 'Telefon', 'Tugash sanasi', 'Holat']} rows={soon.map(r => [`${r.firstName} ${r.lastName}`, <a href={'tel:' + r.phone}>{r.phone}</a>, r.expiresAt, r.left < 0 ? 'Tugagan' : `${r.left} kun qoldi`])} />
  </>
}

function Applications({ data, act, remove, setModal, settings }) {
  const planName = id => settings.plans.find(p => p.id === id)?.title || '—'
  const accept = a => setModal({ title: `${a.firstName}ni a'zo qilish`, fields: [
    { key: 'planId', label: 'Tarif', value: settings.plans.some(p => p.id === a.planId) ? a.planId : settings.plans[0]?.id, options: settings.plans.map(p => [p.id, `${p.title} — ${som(p.price)}`]) },
    { key: 'paid', label: "Tasdiqlangan to'lov (pul tushganini tekshiring)", type: 'number', value: 0 }
  ], submit: v => act(`/applications/${a.id}/accept`, 'POST', v) })
  return <Table head={['Ism familiya', 'Telefon', 'Tarif / vaqt', "Karta to'lovi", 'Holat', 'Amallar']} rows={data.applications.map(a => [
    `${a.firstName} ${a.lastName}`, <a href={'tel:' + a.phone}>{a.phone}</a>, `${planName(a.planId)}, ${a.time}`,
    a.notice ? `${som(a.notice.amount)} (**** ${a.notice.last4})` : '—', <span className="badge">{a.status}</span>,
    <div className="actions">
      {a.status !== 'qabul qilindi' && <>
        <button className="mini" onClick={() => accept(a)}>Qabul qilish</button>
        <button className="mini" onClick={() => act(`/applications/${a.id}/status`, 'POST', { status: "bog'lanildi" })}>Bog'lanildi</button>
        <button className="mini" onClick={() => act(`/applications/${a.id}/status`, 'POST', { status: 'rad etildi' })}>Rad</button>
      </>}
      <button className="mini red" onClick={() => remove('applications', a.id)}>O'chirish</button>
    </div>])} />
}

function Chats({ data, act, remove }) {
  const [id, setId] = useState('')
  const [reply, setReply] = useState('')
  const chat = data.chats.find(c => c.id === id)
  useEffect(() => { if (chat?.unread) act(`/chats/${chat.id}/read`, 'POST') }, [chat?.id, chat?.unread])
  const send = async e => {
    e.preventDefault()
    if (reply.trim() && await act(`/chats/${chat.id}/reply`, 'POST', { text: reply })) setReply('')
  }
  return <div className="inbox">
    <div className="inbox-list">
      {!data.chats.length && <p>Hozircha xabar yo'q</p>}
      {data.chats.map(c => <button key={c.id} className={c.id === id ? 'on' : ''} onClick={() => { setId(c.id); setReply('') }}>
        <b>{c.name}{c.unread > 0 && <em>{c.unread}</em>}</b>
        <span>{c.messages.at(-1)?.text}</span>
      </button>)}
    </div>
    {chat ? <div className="card thread">
      <div className="row"><b>{chat.name}</b>{chat.phone && <a href={'tel:' + chat.phone}>{chat.phone}</a>}<button className="mini red" onClick={() => remove('chats', chat.id)}>Suhbatni o'chirish</button></div>
      <Messages list={chat.messages} me="admin" />
      <form onSubmit={send}>
        <textarea required rows="2" maxLength="1000" placeholder="Javobingiz…" value={reply} onChange={e => setReply(e.target.value)} />
        <button className="btn small">Javob yuborish</button>
      </form>
    </div> : <p className="lead">Suhbatni tanlang</p>}
  </div>
}

function Members({ rows, act, remove, setModal, settings, today }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const list = rows.filter(r => `${r.firstName} ${r.lastName} ${r.phone}`.toLowerCase().includes(q.toLowerCase()))
    .filter(r => filter === 'all' || (filter === 'debt' ? r.debt > 0 : r.left < 0))
  const plans = { options: settings.plans.map(p => [p.id, `${p.title} — ${som(p.price)}`]), value: settings.plans[0]?.id }
  const methods = { key: 'method', label: "To'lov usuli", value: 'Naqd', options: [['Naqd', 'Naqd'], ['Karta', 'Karta']] }
  const person = m => [
    { key: 'firstName', label: 'Ism', value: m.firstName }, { key: 'lastName', label: 'Familiya', value: m.lastName },
    { key: 'phone', label: 'Telefon', value: m.phone || '+998' }, { key: 'note', label: 'Izoh', value: m.note },
    { key: 'joinedAt', label: 'Yozilgan sana', type: 'date', value: m.joinedAt || today }]
  const add = () => setModal({ title: "Yangi a'zo", fields: [...person({}), { key: 'planId', label: 'Tarif', ...plans }, { key: 'paid', label: "To'ladi", type: 'number', value: 0 }, methods], submit: v => act('/members', 'POST', v) })
  const edit = m => setModal({ title: 'Tahrirlash', fields: [...person(m), { key: 'expiresAt', label: 'Tugash sanasi', type: 'date', value: m.expiresAt }, { key: 'charged', label: 'Jami hisoblangan summa', type: 'number', value: m.charged }], submit: v => act(`/members/${m.id}`, 'PUT', v) })
  const pay = m => setModal({ title: `${m.firstName}: to'lov`, fields: [{ key: 'amount', label: 'Summa', type: 'number', value: Math.max(0, m.debt) }, methods], submit: v => act(`/members/${m.id}/pay`, 'POST', v) })
  const renew = m => setModal({ title: `${m.firstName}: muddatni uzaytirish`, fields: [{ key: 'planId', label: 'Tarif', ...plans }], submit: v => act(`/members/${m.id}/renew`, 'POST', v) })
  const exportCsv = () => {
    const cell = v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"` }
    const csv = [['Ism', 'Familiya', 'Telefon', 'Yozilgan', 'Tugaydi', "To'lagan", 'Qarz'], ...list.map(r => [r.firstName, r.lastName, r.phone, r.joinedAt, r.expiresAt, r.paid, r.debt])].map(r => r.map(cell).join(';')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'azolar.csv'; a.click()
  }
  return <>
    <div className="row tools">
      <input placeholder="Ism yoki telefon bo'yicha qidirish" value={q} onChange={e => setQ(e.target.value)} />
      <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Hammasi</option><option value="debt">Qarzdorlar</option><option value="old">Muddati tugagan</option></select>
      <button className="btn small" onClick={add}>+ A'zo qo'shish</button>
      <button className="btn small ghost" onClick={exportCsv}>Excelga yuklash</button>
    </div>
    <Table head={['Ism familiya', 'Telefon', 'Yozilgan', 'Tugaydi', "To'lagan", 'Qarz', 'Amallar']} rows={list.map(r => [
      <>{r.firstName} {r.lastName}{r.note && <small>{r.note}</small>}</>, r.phone, r.joinedAt,
      <span className={r.left < 0 ? 'bad' : ''}>{r.expiresAt}</span>, som(r.paid),
      <span className={r.debt > 0 ? 'bad' : 'good'}>{r.debt > 0 ? som(r.debt) : r.debt < 0 ? 'Ortiqcha: ' + som(-r.debt) : "Qarz yo'q"}</span>,
      <div className="actions"><button className="mini" onClick={() => pay(r)}>To'lov</button><button className="mini" onClick={() => renew(r)}>Uzaytirish</button><button className="mini" onClick={() => edit(r)}>Tahrirlash</button><button className="mini red" onClick={() => remove('members', r.id)}>O'chirish</button></div>])} />
  </>
}

function Expenses({ expenses, act, remove }) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  return <>
    <form className="row tools" onSubmit={async e => { e.preventDefault(); if (await act('/expenses', 'POST', { title, amount })) { setTitle(''); setAmount('') } }}>
      <input required placeholder="Nima uchun (ijara, svet, jihoz…)" value={title} onChange={e => setTitle(e.target.value)} />
      <input required type="number" min="1" placeholder="Summa" value={amount} onChange={e => setAmount(e.target.value)} />
      <button className="btn small">Qo'shish</button>
    </form>
    <Table head={['Sana', 'Nomi', 'Summa', '']} rows={expenses.map(x => [x.date, x.title, som(x.amount), <button className="mini red" onClick={() => remove('expenses', x.id)}>O'chirish</button>])} />
  </>
}

function Settings({ settings, act }) {
  const [s, setS] = useState({ ...settings, amenities: settings.amenities.join('\n') })
  const [ok, setOk] = useState(false)
  const change = patch => { setS({ ...s, ...patch }); setOk(false) }
  const plan = (i, key, value) => change({ plans: s.plans.map((p, j) => j === i ? { ...p, [key]: value } : p) })
  const labels = { name: 'Klub nomi', slogan: 'Shior', address: 'Manzil', mapQuery: 'Xarita uchun manzil yoki koordinata', phone: 'Telefon', hours: 'Ish vaqti', enroll: "Qachon yozilsa bo'ladi", duration: "Qancha shug'ullanish", cardNumber: "To'lov kartasi raqami (qabul qiluvchi)", cardOwner: 'Karta egasi', telegram: 'Telegram (username yoki havola)', instagram: 'Instagram (username yoki havola)' }
  return <form className="card settings" onSubmit={async e => { e.preventDefault(); setOk(await act('/settings', 'PUT', { ...s, amenities: s.amenities.split('\n') })) }}>
    {Object.entries(labels).map(([k, t]) => <label key={k}>{t}<input value={s[k]} onChange={e => change({ [k]: e.target.value })} /></label>)}
    <label>Zalda nima bor (har qatorga bittadan)<textarea rows="6" value={s.amenities} onChange={e => change({ amenities: e.target.value })} /></label>
    <h3>Tariflar (nomi, necha oy, narxi)</h3>
    {s.plans.map((p, i) => <div className="row tools" key={p.id}>
      <input required value={p.title} onChange={e => plan(i, 'title', e.target.value)} />
      <input type="number" min="1" value={p.months} onChange={e => plan(i, 'months', e.target.value)} />
      <input type="number" min="0" value={p.price} onChange={e => plan(i, 'price', e.target.value)} />
      <button type="button" className="mini red" disabled={s.plans.length === 1} onClick={() => change({ plans: s.plans.filter((_, j) => j !== i) })}>✕</button>
    </div>)}
    <button type="button" className="mini" onClick={() => change({ plans: [...s.plans, { id: 'p' + Date.now(), title: 'Yangi tarif', months: 1, price: 0 }] })}>+ Tarif</button>
    <button className="btn">Saqlash</button>
    {ok && <p className="good">Saqlandi ✓ Sayt darhol yangilandi.</p>}
  </form>
}
