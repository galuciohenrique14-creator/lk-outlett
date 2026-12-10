import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { keyRole } from './keys.mjs'

const payments = ['Pix', 'Dinheiro na entrega', 'Cartão', 'Cartão de crédito na entrega', 'Cartão de débito na entrega']
const storePhone = /^55\d{10,11}$/
const fields = { name: 120, phone: 11, street: 160, number: 24, district: 96, city: 100, cep: 8, complement: 120 }
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const productId = /^[a-z0-9][a-z0-9-]{0,63}$/
const couponPattern = /^[A-Z0-9_-]{2,32}$/
const clothingColorPattern = /^[\p{L}\p{N}](?:[\p{L}\p{N} -]{0,30}[\p{L}\p{N}])?$/u
const quotas = new Map()
let quotaResetAt = 0

class StoreError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(value))
}

async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new StoreError('Pedido muito grande.', 413)
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new StoreError('Envie os dados em JSON.', 415)
  if (req.body !== undefined) {
    if (req.body === null || Array.isArray(req.body) || typeof req.body !== 'object') throw new StoreError('Pedido inválido.')
    if (Buffer.byteLength(JSON.stringify(req.body)) > limit) throw new StoreError('Pedido muito grande.', 413)
    return req.body
  }
  const chunks = []
  let length = 0
  for await (const part of req) {
    length += part.length
    if (length > limit) throw new StoreError('Pedido muito grande.', 413)
    chunks.push(part)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()) }
  catch { throw new StoreError('Pedido inválido.') }
}

function cleanItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 40) throw new StoreError('Confira sua sacola.')
  const lines = items.map(item => {
    const { id, size, color, quantity } = item ?? {}
    const validSize = typeof size === 'string'
      ? /^[A-Z0-9](?:[A-Z0-9 -]{0,10}[A-Z0-9])?$/.test(size) && size === size.trim()
      : Number.isInteger(size) && size >= 33 && size <= 48
    if (typeof id !== 'string' || !productId.test(id) || !validSize
        || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new StoreError('Confira o tamanho e a quantidade.')
    if (color !== undefined && (typeof color !== 'string' || color !== color.trim() || !clothingColorPattern.test(color))) {
      throw new StoreError('Confira a cor do produto.')
    }
    return { id, size, color, quantity }
  })
  if (lines.reduce((sum, item) => sum + item.quantity, 0) > 120) throw new StoreError('Limite de 120 unidades por pedido.')
  return lines
}

function cleanCustomer(customer) {
  const values = {}
  for (const [key, limit] of Object.entries(fields)) {
    const raw = typeof customer?.[key] === 'string' ? customer[key].replace(/[\r\n\t]+/g, ' ').trim() : ''
    const value = key === 'phone' || key === 'cep' ? raw.replace(/\D/g, '') : raw
    const optional = key === 'cep' || key === 'complement'
    if ((!optional && !value) || value.length > limit) throw new StoreError('Confira os dados de entrega.')
    values[key] = value
  }
  if (!/^\d{10,11}$/.test(values.phone) || (values.cep && !/^\d{8}$/.test(values.cep))) {
    throw new StoreError('Confira o telefone com DDD e, se preenchido, o CEP.')
  }
  return values
}

async function databaseCall(env, local, action, args) {
  if (local) {
    if (action === 'lk_storefront') return (await local.query('select public.lk_storefront() as result'))[0].result
    const checkout = action === 'lk_checkout'
    const parameters = checkout
      ? [args.p_request_id, JSON.stringify(args.p_items), args.p_coupon, JSON.stringify(args.p_customer), args.p_payment]
      : [JSON.stringify(args.p_items), args.p_coupon]
    const sql = checkout
      ? 'select public.lk_checkout($1::uuid,$2::jsonb,$3,$4::jsonb,$5) as result'
      : 'select public.lk_quote($1::jsonb,$2) as result'
    return (await local.query(sql, parameters))[0].result
  }

  const project = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const key = env.SUPABASE_SECRET_KEY
  const edgeToken = env.LK_STORE_EDGE_TOKEN
  const direct = key && (key.startsWith('sb_secret_') || keyRole(key) === 'service_role')
  if (!project || (!direct && !edgeToken)) {
    throw new StoreError('A loja está temporariamente indisponível.', 503)
  }
  const target = new URL(project)
  if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) {
    throw new StoreError('A loja está temporariamente indisponível.', 503)
  }
  const headers = { 'Content-Type': 'application/json' }
  if (direct) {
    headers.apikey = key
    if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key
  } else {
    headers.Authorization = 'Bearer ' + edgeToken
  }
  const path = direct ? '/rest/v1/rpc/' + action : '/functions/v1/lk-store'
  const payload = direct ? args : { action, args }
  const response = await fetch(new URL(path, target), {
    method: 'POST', body: JSON.stringify(payload), headers, signal: AbortSignal.timeout(12_000), redirect: 'error',
  })
  const data = await response.json()
  if (!response.ok) {
    if (data.code === 'P0001' && data.message === 'Limite de pedidos atingido. Tente novamente em alguns minutos.') {
      throw new StoreError(data.message, 429)
    }
    if (data.code === 'P0001') throw new StoreError('Não foi possível usar estes dados. Verifique a sacola, o cupom e o pagamento.', 409)
    throw new StoreError('O Supabase não conseguiu concluir a operação.', 502)
  }
  return data
}

const productFields = ['id','name','description','category','modalities','price','old_price','images','sizes','stock','tags','active','featured','position']
const optionalProductFields = ['brand_id','kind','clothing_sizes','clothing_colors']
const shopSQL = 'select revision, content from lk_shop_settings where id = 1'
const contactSQL = 'select whatsapp from lk_shop_contact where id = 1'

async function demoAdmin(local, body) {
  switch (body.action) {
    case 'demo-admin-data': return {
        products: await local.query('select * from lk_products where archived_at is null order by position,id'),
      coupons: await local.query('select * from lk_coupons order by code'),
      orders: await local.query('select id,created_at,status,customer,payment,items,coupon,subtotal,discount,total from lk_orders order by created_at desc limit 100'),
    }
    case 'demo-admin-shop': return {
      shop: (await local.query(shopSQL))[0],
      contact: (await local.query(contactSQL))[0],
    }
    case 'demo-admin-save-shop': {
      const shop = body.shop
      if (!shop || !Number.isInteger(shop.revision) || typeof shop.whatsapp !== 'string') throw new StoreError('Configuração inválida.')
      const [saved] = await local.query('select public.lk_save_shop($1,$2::jsonb,$3) as revision',
        [shop.revision, JSON.stringify(shop.settings), shop.whatsapp])
      return saved
    }
    case 'demo-admin-product': {
      const fields = [...productFields, ...optionalProductFields.filter(field => Object.hasOwn(body.product, field))]
      const values = fields.map(field => body.product[field] ?? null)
      const params = fields.map((_, index) => '$' + (index + 1))
      const assignments = fields.slice(1).map(field => field + '=excluded.' + field)
      const saved = await local.query('insert into lk_products ('+fields.join(',')+') values ('+params.join(',')+') on conflict(id) do update set '+assignments.join(',')+' where lk_products.archived_at is null returning id', values)
      if (!saved.length) throw new StoreError('Este produto já foi excluído.', 409)
      return { ok: true }
    }
    case 'demo-admin-archive-product': {
      if (typeof body.id !== 'string' || !productId.test(body.id)) throw new StoreError('Produto inválido.')
      const [result] = await local.query('select public.lk_archive_product($1) as removed', [body.id])
      return { removed: result.removed }
    }
    case 'demo-admin-coupon':
      await local.query('insert into lk_coupons(code,discount_percent,active,expires_at) values ($1,$2,$3,$4) on conflict(code) do update set discount_percent=excluded.discount_percent,active=excluded.active,expires_at=excluded.expires_at',
        [body.coupon.code, body.coupon.discount_percent, body.coupon.active, body.coupon.expires_at])
      return { ok: true }
    case 'demo-admin-status':
      await local.query('update lk_orders set status=$1 where id=$2::uuid', [body.status,body.id])
      return { ok: true }
    default:
      throw new StoreError('Operação desconhecida.')
  }
}

function requireSameOrigin(req, env, local, requireOrigin = false) {
  const host = req.headers.host ?? ''
  const protocol = env.VERCEL === '1' || req.socket.encrypted ? 'https://' : 'http://'
  const origin = req.headers.origin
  const fetchSite = req.headers['sec-fetch-site']
  if (local && (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(host)
      || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress))) {
    throw new StoreError('Origem não permitida.', 403)
  }
  if (fetchSite === 'cross-site' || (origin && origin !== protocol + host) || (requireOrigin && !origin)) {
    throw new StoreError('Origem não permitida.', 403)
  }
}

function limitOrders(req, res, env, action) {
  const now = Date.now()
  if (now >= quotaResetAt) { quotas.clear(); quotaResetAt = now + 60_000 }
  const address = env.VERCEL === '1' ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress
  const key = typeof address === 'string' && isIP(address) ? address : 'unknown'
  const bucket = quotas.size < 5_000 || quotas.has(action + ':' + key) ? action + ':' + key : action + ':overflow'
  const limit = action === 'quote' ? 50 : 12
  const count = (quotas.get(bucket) ?? 0) + 1
  quotas.set(bucket, count)
  if (count > limit) {
    res.setHeader('Retry-After', String(Math.ceil((quotaResetAt - now) / 1_000)))
    throw new StoreError('Aguarde alguns instantes antes de tentar novamente.', 429)
  }
  return key
}

export async function handleStore(req, res, env, local, localAdmin) {
  try {
    requireSameOrigin(req, env, local)
    if (req.method === 'GET') {
      const { products, shop, whatsapp_number } = await databaseCall(env, local, 'lk_storefront', {})
      const phone = whatsapp_number ?? env.STORE_WHATSAPP ?? ''
      const whatsappReady = shop.content.whatsappEnabled !== false && storePhone.test(phone)
      const query = new URL(req.url, 'http://localhost').searchParams
      if (query.get('contact') === 'whatsapp') {
        if (!whatsappReady) throw new StoreError('WhatsApp indisponível.', 404)
        res.writeHead(302, { Location: 'https://wa.me/' + phone, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
        res.end()
        return
      }
      return send(res, 200, { products, shop, whatsappReady })
    }
    if (req.method !== 'POST') throw new StoreError('Método não permitido.', 405)
    const body = await readBody(req, local ? 12_000_000 : 24_000)
    if (!body || typeof body.action !== 'string') throw new StoreError('Operação inválida.')
    if (body.action.startsWith('demo-admin-')) {
      if (!local || !localAdmin) throw new StoreError('Rota indisponível.', 404)
      requireSameOrigin(req, env, local, true)
      const admin = await localAdmin
      if (!admin) throw new StoreError('O acesso local está temporariamente indisponível.', 503)
      if (body.action === 'demo-admin-login') {
        const status = admin.login(body.key, res)
        if (status !== 200) throw new StoreError(status === 429 ? 'Aguarde um minuto e tente novamente.' : 'Código administrativo inválido.', status)
        return send(res, 200, { ok: true })
      }
      if (body.action === 'demo-admin-logout') {
        admin.logout(req, res)
        return send(res, 200, { ok: true })
      }
      if (!admin.allowed(req)) throw new StoreError('Entre no painel para continuar.', 401)
      if (body.action === 'demo-admin-session') return send(res, 200, { ok: true })
      return send(res, 200, await demoAdmin(local, body))
    }

    if (body.action !== 'quote' && body.action !== 'checkout') throw new StoreError('Operação inválida.')
    const address = limitOrders(req, res, env, body.action)
    const p_items = cleanItems(body.items)
    const p_coupon = typeof body.coupon === 'string' ? body.coupon.trim().toUpperCase() : ''
    if (p_coupon && !couponPattern.test(p_coupon)) throw new StoreError('Cupom inválido.')
    if (body.action === 'quote') return send(res, 200, await databaseCall(env, local, 'lk_quote', { p_items, p_coupon }))
    if (typeof body.requestId !== 'string' || !uuid.test(body.requestId) || !payments.includes(body.payment)) {
      throw new StoreError('Confira os dados do pedido.')
    }

    const customer = { ...cleanCustomer(body.customer), include_delivery: true }
    const signingKey = env.LK_STORE_EDGE_TOKEN || env.SUPABASE_SECRET_KEY
    if (!local && env.VERCEL === '1' && address !== 'unknown' && signingKey) {
      customer.checkout_rate_key = createHmac('sha256', signingKey).update('lk-checkout:' + address).digest('hex')
    }
    const receipt = await databaseCall(env, local, 'lk_checkout', {
      p_request_id: body.requestId, p_items, p_coupon,
      p_customer: customer, p_payment: body.payment,
    })
    const { whatsapp_enabled, whatsapp_number, ...order } = receipt
    const phone = whatsapp_number ?? env.STORE_WHATSAPP ?? ''
    return send(res, 200, { ...order, demo: Boolean(local), phone: whatsapp_enabled !== false && storePhone.test(phone) ? phone : '' })
  } catch (error) {
    if (error instanceof StoreError) return send(res, error.status, { error: error.message })
    if (error?.code === 'P0001' || error?.code === '23514') return send(res, 409, { error: error.code === 'P0001' ? error.message : 'Confira os valores informados.' })
    console.error('LK OUTLET API', error?.code ?? error?.name)
    return send(res, 500, { error: 'Não foi possível concluir. Tente novamente.' })
  }
}

