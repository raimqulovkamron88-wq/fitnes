import React, { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api, som } from './api.js'
import Reviews from './Reviews.jsx'
import Chat from './Chat.jsx'

// "@nom", "nom" yoki to'liq havoladan faqat username olinadi
const handle = v => (v || '').trim().replace(/^(https?:\/\/)?(www\.)?(t\.me|instagram\.com)\//i, '').replace(/^@/, '').split(/[/?]/)[0]

function Social({ s }) {
  const list = [['Telegram', 'https://t.me/', handle(s.telegram), 'tg'], ['Instagram', 'https://instagram.com/', handle(s.instagram), 'ig']].filter(x => x[2])
  return list.length > 0 && <div className="row social">
    {list.map(([name, base, user, cls]) => <a key={cls} className={cls} href={base + encodeURIComponent(user)} target="_blank" rel="noreferrer">{name} · @{user}</a>)}
  </div>
}

export default function Site() {
  const [s, setS] = useState(null)
  const [plan, setPlan] = useState('')
  useEffect(() => {
    const load = () => api('/settings').then(d => { setS(d); document.title = d.name })
    load()
    const socket = io()
    socket.on('settings', load).on('connect', load)
    return () => socket.close()
  }, [])
  if (!s) return <div className="loading">Yuklanmoqda…</div>
  const go = id => document.getElementById(id).scrollIntoView({ behavior: 'smooth' })
  const best = Math.max(...s.plans.map(p => p.months))
  return <>
    <header>
      <b className="logo">{s.name}</b>
      <nav>
        {[['zal', 'Zalda nima bor'], ['narx', 'Narxlar'], ['izohlar', 'Izohlar'], ['manzil', 'Manzil']].map(([i, t]) => <button key={i} onClick={() => go(i)}>{t}</button>)}
      </nav>
      <div className="head-actions">
        <a className="admin-btn" href="#/admin">🔒 Admin</a>
        <button className="btn small" onClick={() => go('yozilish')}>Yozilish</button>
      </div>
    </header>

    <section className="hero">
      <p className="tag">Fitnes klub</p>
      <h1>{s.slogan}</h1>
      <p className="lead">{s.enroll}</p>
      <div className="row">
        <button className="btn" onClick={() => go('yozilish')}>Hoziroq boshlash →</button>
        <button className="btn ghost" onClick={() => go('narx')}>Narxlarni ko'rish</button>
      </div>
    </section>
    <div className="strip"><div>{Array(2).fill(s.amenities).flat().map((a, i) => <span key={i}>{a} ✦</span>)}</div></div>

    <section id="zal">
      <h2>Zalda nima bor</h2>
      <div className="grid">{s.amenities.map((a, i) => <div className="card feature" key={a}><i>{String(i + 1).padStart(2, '0')}</i><h3>{a}</h3></div>)}</div>
      <div className="grid info">
        <div className="card"><h3>Ish vaqti</h3><p>{s.hours}</p></div>
        <div className="card"><h3>Qachon yozilsa bo'ladi</h3><p>{s.enroll}</p></div>
        <div className="card"><h3>Qancha shug'ullanish</h3><p>{s.duration}</p></div>
      </div>
    </section>

    <section id="narx">
      <h2>Abonement narxlari</h2>
      <div className="grid">{s.plans.map(p => <div key={p.id} className={'card price' + (p.months === best ? ' hot' : '')}>
        <h3>{p.title}</h3>
        <strong>{som(p.price)}</strong>
        <p>oyiga ≈ {som(Math.round(p.price / p.months))}</p>
        <button className="btn" onClick={() => { setPlan(p.id); go('yozilish') }}>Tanlash</button>
      </div>)}</div>
    </section>

    <Reviews />

    <section id="yozilish" className="join">
      <div><h2>Birinchi qadamni qo'ying</h2><p className="lead">Ma'lumotingizni qoldiring, qolganini o'zimiz hal qilamiz.</p></div>
      <Join s={s} plan={plan} setPlan={setPlan} />
    </section>

    <section id="manzil">
      <h2>Bizni toping</h2>
      <p className="lead">{s.address} · <a href={'tel:' + s.phone.replace(/\s/g, '')}>{s.phone}</a></p>
      <Social s={s} />
      <iframe title="Xarita" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(s.mapQuery)}&z=15&output=embed`} />
    </section>
    <footer>
      <Social s={s} />
      © {new Date().getFullYear()} {s.name}</footer>
    <Chat />
  </>
}

function Join({ s, plan, setPlan }) {
  const empty = { firstName: '', lastName: '', phone: '+998 ', time: 'Ertalab' }
  const [f, setF] = useState(empty)
  const [appId, setAppId] = useState('')
  const [pay, setPay] = useState(false)
  const [last4, setLast4] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const chosen = s.plans.find(p => p.id === plan) || s.plans[0]
  const run = async (e, fn) => {
    e.preventDefault(); setError(''); setBusy(true)
    try { await fn() } catch (err) { setError(err.message) }
    setBusy(false)
  }
  const input = (key, label, extra) => <label>{label}<input required value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })} {...extra} /></label>

  if (!appId) return <form className="card" onSubmit={e => run(e, async () => setAppId((await api('/apply', 'POST', { ...f, planId: chosen?.id })).id))}>
    {input('firstName', 'Ism')}
    {input('lastName', 'Familiya')}
    {input('phone', 'Telefon raqam', { type: 'tel' })}
    <label>Abonement<select value={chosen?.id} onChange={e => setPlan(e.target.value)}>{s.plans.map(p => <option key={p.id} value={p.id}>{p.title} — {som(p.price)}</option>)}</select></label>
    <label>Qulay vaqt<select value={f.time} onChange={e => setF({ ...f, time: e.target.value })}>{['Ertalab', 'Kunduzi', 'Kechqurun'].map(t => <option key={t}>{t}</option>)}</select></label>
    {error && <p className="error">{error}</p>}
    <button className="btn" disabled={busy}>{busy ? 'Yuborilmoqda…' : 'Yozilish'}</button>
  </form>

  return <div className="card">
    <div className="success">✓ Biz siz bilan 24 soat ichida bog'lanamiz</div>
    {sent ? <p>To'lov haqidagi xabaringiz qabul qilindi. Admin tekshirib tasdiqlaydi.</p>
      : !s.cardNumber ? <p>To'lovni zalda amalga oshirishingiz mumkin.</p>
      : !pay ? <button className="btn" onClick={() => setPay(true)}>Karta orqali to'lash</button>
      : <form onSubmit={e => run(e, async () => { await api('/pay-notice', 'POST', { applicationId: appId, amount: chosen.price, last4 }); setSent(true) })}>
        <p>1. Click, Payme yoki bank ilovasidan quyidagi kartaga <b>{som(chosen.price)}</b> o'tkazing:</p>
        <div className="bank">
          <b>{s.cardNumber}</b><span>{s.cardOwner}</span>
          <button type="button" onClick={() => navigator.clipboard?.writeText(s.cardNumber.replace(/\s/g, '')).then(() => setCopied(true))}>{copied ? 'Nusxalandi ✓' : 'Nusxalash'}</button>
        </div>
        <label>2. O'zingizning kartangiz oxirgi 4 raqami<input required inputMode="numeric" pattern="\d{4}" maxLength="4" value={last4} onChange={e => setLast4(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>To'lov qildim</button>
      </form>}
    <button className="link" onClick={() => { setAppId(''); setF(empty); setPay(false); setSent(false); setLast4('') }}>Yana bir kishini yozdirish</button>
  </div>
}
