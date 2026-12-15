export async function submitIndexNow({ host, key, urlList }) {
  if (!host || !key || !urlList?.length) {
    throw new Error('host, key, and non-empty urlList are required')
  }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host,
      key,
      keyLocation: `https://${host}/${key}.txt`,
      urlList,
    }),
  })
  return { status: res.status, ok: res.ok }
}
