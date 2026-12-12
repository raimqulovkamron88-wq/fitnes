import React, { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { api } from './api.js'

const readKey = () => { try { return localStorage.getItem('chatKey') || '' } catch { return '' } }
const storeKey = k => { try { k ? localStorage.setItem('chatKey', k) : localStorage.removeItem('chatKey') } catch {} }

export function Messages({ list, me }) {
  const box = useRef(null)
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [list.length])
  return <div className="messages" ref={box}>
    {list.map((m, i) => <div key={i} className={'msg ' + (m.from === me ? 'mine' : '')}>
      {m.text}
      <time>{new Date(m.at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
    </div>)}
  </div>
}

export default function Chat() {
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState(readKey)
  const [list, setList] = useState([])
  const [seen, setSeen] = useState(0)
  const [f, setF] = useState({ name: '', phone: '', text: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = k => api('/chat/history', 'POST', { key: k }).then(d => setList(d.messages)).catch(e => {
    if (e.status === 404) { storeKey(''); setKey(''); setList([]) }
  })
  useEffect(() => {
    if (!key) return
    const socket = io()
    socket.on('connect', () => { socket.emit('chat:join', key); load(key) }).on('chat', () => load(key))
    return () => socket.close()
  }, [key])

  const replies = list.filter(m => m.from === 'admin').length
  useEffect(() => { if (open) setSeen(replies) }, [open, replies])
  const unread = !open && replies > seen

  const send = async e => {
    e.preventDefault()
    if (!f.text.trim() || busy) return
    setBusy(true); setError('')
    try {
      if (key) { await api('/chat/send', 'POST', { key, text: f.text }); await load(key) }
      else { const d = await api('/chat/start', 'POST', f); storeKey(d.key); setKey(d.key) }
      setF(x => ({ ...x, text: '' }))
    } catch (err) { setError(err.message) }
    setBusy(false)
  }
  const field = name => ({ value: f[name], onChange: e => setF({ ...f, [name]: e.target.value }) })

  return <div className="chat">
    {open && <div className="chat-box" role="dialog" aria-label="Admin bilan suhbat">
      <div className="chat-head"><b>Admin bilan suhbat</b><button aria-label="Yopish" onClick={() => setOpen(false)}>✕</button></div>
      <p className="chat-note">Savolingizni yozing, admin imkon qadar tez javob beradi.</p>
      {key && <Messages list={list} me="user" />}
      <form onSubmit={send}>
        {!key && <>
          <input required maxLength="40" placeholder="Ismingiz" {...field('name')} />
          <input type="tel" maxLength="20" placeholder="Telefon (ixtiyoriy)" {...field('phone')} />
        </>}
        <textarea required rows="2" maxLength="1000" placeholder="Xabaringiz…" {...field('text')} />
        {error && <p className="error">{error}</p>}
        <button className="btn small" disabled={busy}>Yuborish</button>
      </form>
    </div>}
    <button className="chat-toggle" onClick={() => setOpen(!open)}>💬 {unread ? 'Yangi javob!' : 'Adminga yozish'}</button>
  </div>
}
