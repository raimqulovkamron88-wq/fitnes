import React, { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api } from './api.js'

export const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n)

export default function Reviews() {
  const [list, setList] = useState([])
  const [f, setF] = useState({ name: '', comment: '', rating: 0 })
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false)

  useEffect(() => {
    const load = () => api('/reviews').then(setList).catch(() => {})
    load()
    const socket = io()
    socket.on('reviews', load).on('connect', load)
    return () => socket.close()
  }, [])

  const send = async e => {
    e.preventDefault(); setError(''); setMsg('')
    if (!f.rating) return setError('Yulduzchalardan bahoni tanlang')
    setBusy(true)
    try {
      await api('/reviews', 'POST', f)
      setList(await api('/reviews'))
      setF({ name: '', comment: '', rating: 0 })
      setMsg("Rahmat! Fikringiz saytda chiqdi.")
    } catch (err) { setError(err.message) }
    setBusy(false)
  }
  const average = list.length ? (list.reduce((a, r) => a + r.rating, 0) / list.length).toFixed(1) : null

  return <section id="izohlar">
    <h2>Mijozlar fikri</h2>
    {average && <p className="lead average"><span className="stars">★</span> {average} / 5 · {list.length} ta izoh</p>}
    <div className="reviews">
      <div className="review-list">
        {!list.length && <p className="lead">Hozircha izoh yo'q. Birinchi bo'lib fikr qoldiring!</p>}
        {list.slice(0, all ? undefined : 6).map(r => <article className="card" key={r.id}>
          <div className="stars" aria-label={r.rating + ' / 5'}>{stars(r.rating)}</div>
          <p>{r.comment}</p>
          <small>{r.name} · {r.date}</small>
        </article>)}
        {list.length > 6 && !all && <button className="btn ghost" onClick={() => setAll(true)}>Hammasini ko'rish</button>}
      </div>
      <form className="card" onSubmit={send}>
        <h3>Fikr qoldiring</h3>
        <div className="rate">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={n + ' yulduz'} aria-pressed={f.rating === n} className={n <= f.rating ? 'on' : ''} onClick={() => setF({ ...f, rating: n })}>★</button>)}</div>
        <label>Ismingiz<input required maxLength="40" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label>Izoh<textarea required rows="4" maxLength="500" value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} /></label>
        {error && <p className="error">{error}</p>}
        {msg && <p className="good" role="status">{msg}</p>}
        <button className="btn" disabled={busy}>Yuborish</button>
      </form>
    </div>
  </section>
}
