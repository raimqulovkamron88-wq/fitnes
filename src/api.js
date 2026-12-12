export async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: sessionStorage.token || '' },
    body: body && JSON.stringify(body)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || "Server bilan aloqa yo'q"), { status: res.status })
  return data
}
export const som = n => Number(n || 0).toLocaleString('ru-RU') + " so'm"
