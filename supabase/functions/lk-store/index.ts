import { Buffer } from 'node:buffer'
import { createHash, timingSafeEqual } from 'node:crypto'

const operations = new Set(['lk_storefront', 'lk_quote', 'lk_checkout'])
const maxBody = 32_768
const project = Deno.env.get('SUPABASE_URL')
const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
const secret = keys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const expected = Deno.env.get('LK_STORE_EDGE_TOKEN_HASH') ?? '__LK_STORE_EDGE_TOKEN_HASH__'

Deno.serve(async request => {
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 })
  const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
  if (!token || !/^[a-f0-9]{64}$/.test(expected) ||
      !timingSafeEqual(Buffer.from(expected, 'hex'), createHash('sha256').update(token).digest())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!project || !secret) return Response.json({ error: 'Unavailable' }, { status: 503 })
  if (Number(request.headers.get('content-length')) > maxBody) return Response.json({ error: 'Invalid body' }, { status: 413 })

  let body
  try {
    const text = await request.text()
    if (new TextEncoder().encode(text).byteLength > maxBody) return Response.json({ error: 'Invalid body' }, { status: 413 })
    body = JSON.parse(text)
  } catch {
    return Response.json({ error: 'Invalid body' }, { status: 400 })
  }
  if (!operations.has(body?.action) || !body.args || typeof body.args !== 'object' || Array.isArray(body.args)) {
    return Response.json({ error: 'Invalid operation' }, { status: 400 })
  }
  const headers: Record<string, string> = { apikey: secret, 'Content-Type': 'application/json' }
  if (secret.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secret
  try {
    const response = await fetch(new URL('/rest/v1/rpc/' + body.action, project), {
      method: 'POST', headers, body: JSON.stringify(body.args), redirect: 'error', signal: AbortSignal.timeout(9_000),
    })
    return new Response(response.body, {
      status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  } catch {
    return Response.json({ error: 'Unavailable' }, { status: 502 })
  }
})
