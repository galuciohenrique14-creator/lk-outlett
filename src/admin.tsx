import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Footprints, LockKeyhole, Plus, Shirt, Trash2, Upload } from 'lucide-react'
import { Link } from 'react-router'
import { AdminSettings } from './admin-settings'
import { uploadStoreImage, validMedia } from './admin-media'
import { loadShopAdmin, saveShopAdmin, shopDefaults } from './shop'
import type { ShopConfig, StorefrontBrand } from './shop'
import { brl, clothingColorPattern, clothingSizePattern, departmentLabel, departments, demoEnabled, describeVariant, lineKey, normalize, orderNumber, storeRequest, supabase } from './store'
import type { Coupon, Order, Product, ProductKind } from './store'
import { Modal, ProductImage } from './ui'

type AdminData = { products: Product[]; coupons: Coupon[]; orders: Order[] }
const areas = ['Visão geral', 'Produtos', 'Vitrine', 'Compras', 'Pedidos', 'Cupons'] as const
type Area = typeof areas[number]
const statuses: Record<string, string[]> = { recebido: ['confirmado', 'cancelado'], confirmado: ['enviado', 'cancelado'], enviado: ['entregue'], entregue: [], cancelado: [] }
const stateLabel: Record<string, string> = { recebido:'Recebido', confirmado:'Confirmado', enviado:'Enviado', entregue:'Entregue', cancelado:'Cancelado' }
const standardShoeSizes = [36,37,38,39,40,41,42,43]
const blankProduct = (kind: ProductKind): Product => ({
  id: 'lk-' + crypto.randomUUID().slice(0, 12), kind, name: '', description: '',
  category: '', brand_id: null, modalities: [], images: [], sizes: kind === 'footwear' ? standardShoeSizes : [],
  clothing_sizes: [], clothing_colors: [], stock: 0, price: null, old_price: null, active: true, featured: false, position: 1000, tags: [],
})

async function getAdminData() {
  if (!supabase) return storeRequest<AdminData>({ action: 'demo-admin-data' })
  const [products, coupons, orders] = await Promise.all([
    supabase.from('lk_products').select('*').is('archived_at', null).order('position').order('id'),
    supabase.from('lk_coupons').select('*').order('code'),
    supabase.from('lk_orders').select('id,created_at,status,customer,payment,items,coupon,subtotal,discount,total').order('created_at', { ascending: false }).limit(100),
  ])
  const error = products.error ?? coupons.error ?? orders.error
  if (error) throw new Error(error.message)
  return { products: products.data ?? [], coupons: coupons.data ?? [], orders: orders.data ?? [] } as AdminData
}

export function Admin({ refreshCatalog }: { refreshCatalog: () => void }) {
  const [session, setSession] = useState<Session | null>()
  const [localOpen, setLocalOpen] = useState(false)
  const [checkingLocal, setCheckingLocal] = useState(demoEnabled)
  const [data, setData] = useState<AdminData>()
  const [shop, setShop] = useState<ShopConfig>()
  const [tab, setTab] = useState<Area>('Visão geral')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState<ProductKind>('clothing')
  const [product, setProduct] = useState<Product>()
  const [productToRemove, setProductToRemove] = useState<Product>()
  const [order, setOrder] = useState<Order>()
  const [coupon, setCoupon] = useState<Coupon>()
  const [passwordEditor, setPasswordEditor] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const allowed = session?.user.app_metadata.lk_admin === true || (demoEnabled && localOpen)
  const listedProducts = tab === 'Produtos' && data ? data.products.filter(p =>
    p.kind === department && normalize(p.name + ' ' + p.category).includes(normalize(search.trim()))) : []
  const departmentName = departmentLabel(department)
  const newProductLabel = department === 'clothing' ? 'Cadastrar roupa' : 'Cadastrar calçado'

  useEffect(() => {
    if (!supabase) return
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!demoEnabled) return
    let present = true
    async function check() {
      try {
        await storeRequest({ action: 'demo-admin-session' })
        if (present) setLocalOpen(true)
      } catch {
        if (present) { setLocalOpen(false); setData(undefined); setShop(undefined) }
      } finally { if (present) setCheckingLocal(false) }
    }
    void check()
    const interval = window.setInterval(() => { if (localOpen) void check() }, 60_000)
    return () => { present = false; clearInterval(interval) }
  }, [localOpen])
  useEffect(() => {
    if (!allowed) return
    let present = true
    getAdminData().then(result => { if (present) setData(result) }).catch(error => { if (present) setNotice(error.message) })
    loadShopAdmin().then(result => { if (present) setShop(result) }).catch(error => { if (present) setNotice(error.message) })
    return () => { present = false }
  }, [allowed])

  async function save(operation: () => Promise<unknown>, close: () => void, message: string) {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      await operation()
      refreshCatalog()
      close()
      setNotice(message)
      try { setData(await getAdminData()) }
      catch { setNotice(message + ' Reabra o painel para recarregar a lista.') }
    } catch (reason) { setNotice((reason as Error).message) }
    finally { setBusy(false) }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (!supabase && !demoEnabled)) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setNotice('')
    try {
      if (!supabase) {
        await storeRequest({ action: 'demo-admin-login', key: String(fields.get('key') ?? '') })
        setLocalOpen(true)
        return
      }
      const { data: auth, error } = await supabase.auth.signInWithPassword({ email: String(fields.get('email')), password: String(fields.get('password')) })
      if (error) throw new Error('Confira seu e-mail e sua senha.')
      if (auth.user.app_metadata.lk_admin !== true) {
        await supabase.auth.signOut()
        throw new Error('Esta conta não tem acesso ao painel.')
      }
    } catch (error) { setNotice((error as Error).message) }
    finally { setBusy(false) }
  }

  const logout = async () => {
    if (supabase) await supabase.auth.signOut()
    else if (demoEnabled) await storeRequest({ action: 'demo-admin-logout' })
    setLocalOpen(false)
    setNotice('')
    setData(undefined)
    setShop(undefined)
  }
  const closeEditor = () => { setNotice(''); setProduct(undefined); setCoupon(undefined); setOrder(undefined) }
  const closeRemoval = () => { setProductToRemove(undefined); setNotice('') }

  async function removeProduct(productId: string) {
    if (!supabase) {
      await storeRequest({ action: 'demo-admin-archive-product', id: productId })
      return
    }
    const result = await supabase.rpc('lk_archive_product', { p_id: productId })
    if (result.error) throw new Error('Não foi possível excluir. Verifique sua sessão e tente novamente.')
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || passwordBusy) return
    const inputs = new FormData(event.currentTarget)
    const password = String(inputs.get('newPassword') ?? '')
    if (password.length < 12 || password !== inputs.get('confirmPassword')) {
      setPasswordNotice('Use pelo menos 12 caracteres e repita a mesma senha.')
      return
    }
    setPasswordBusy(true)
    setPasswordNotice('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setPasswordEditor(false)
      setNotice('Senha atualizada.')
    } catch {
      setPasswordNotice('Não foi possível alterar a senha. Entre novamente no painel e tente outra vez.')
    } finally {
      setPasswordBusy(false)
    }
  }

  if (!allowed) return <main className="page-width inner-page"><section className="panel login">
    <LockKeyhole size={28}/><h1>Painel da loja</h1>
    {demoEnabled ? (checkingLocal ? <p role="status">Verificando a sessão...</p> : <form onSubmit={login} className="form-grid single">
        <label>Código administrativo<input name="key" type="password" autoComplete="current-password" maxLength={128} required/></label>
        <button disabled={busy} className="button primary full">{busy ? 'Entrando...' : 'Entrar no painel local'}</button>
      </form>) :
      supabase ? <form onSubmit={login} className="form-grid single"><label>E-mail<input name="email" type="email" autoComplete="username" required /></label><label>Senha<input name="password" type="password" autoComplete="current-password" required /></label><button disabled={busy} className="button primary full">{busy ? 'Entrando...' : 'Entrar'}</button></form> :
        <p>O painel estará disponível com a conexão do Supabase.</p>}
    {notice && <p role="alert" className="error">{notice}</p>}
  </section></main>

  return <main className="page-width inner-page admin">
    <div className="section-title"><h1>Painel da loja</h1><div className="admin-header-actions"><Link className="button secondary" to="/">Ver loja</Link>
      {supabase && <button className="button secondary" onClick={() => { setPasswordNotice(''); setPasswordEditor(true) }}>Alterar senha</button>}
      <button className="button secondary" onClick={logout}>Sair</button></div></div>
    {passwordEditor && <Modal title="Alterar senha" close={() => setPasswordEditor(false)}>
      <form className="form-grid editor single" onSubmit={changePassword}>
        <label>Nova senha<input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        <label>Repita a nova senha<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        {passwordNotice && <p className="error" role="alert">{passwordNotice}</p>}
        <button className="button primary full" disabled={passwordBusy}>{passwordBusy ? 'Salvando...' : 'Salvar nova senha'}</button>
      </form>
    </Modal>}
    <div className="pills" aria-label="Seções do painel">{areas.map(area => <button key={area} aria-pressed={tab === area} onClick={() => { setTab(area); setNotice('') }}>{area}</button>)}</div>
    {notice && !product && !order && !coupon && !productToRemove && <p role="status" className="inline-note">{notice}</p>}
    {tab === 'Vitrine' || tab === 'Compras' ? (
      shop && data ? <AdminSettings key={tab + ':' + shop.revision} config={shop} products={data.products}
        area={tab} busy={busy} save={draft => save(async () => {
          const result = await saveShopAdmin(draft)
          setShop({ ...draft, revision: result.revision })
        }, () => {}, tab === 'Vitrine' ? 'Vitrine salva.' : 'Configurações de compra salvas.')}/>
        : <p role="status">Carregando configurações...</p>
    ) : !data ? <p role="status">Carregando painel...</p> :
      tab === 'Visão geral' ? <AdminOverview data={data} shop={shop} select={setTab}/> :
      tab === 'Produtos' ? <section className="panel admin-panel" aria-labelledby="admin-department">
        <div className="pills admin-departments" role="group" aria-label="Departamentos do catálogo">
          {departments.map(({ kind, label }) => {
            const Icon = kind === 'clothing' ? Shirt : Footprints
            return <button key={kind} type="button" aria-pressed={department === kind} onClick={() => {
              setDepartment(kind); setSearch(''); setNotice('')
            }}><Icon size={17} aria-hidden="true"/> {label} <span>{data.products.filter(item => item.kind === kind).length}</span></button>
          })}
        </div>
        <div className="section-title admin-product-controls">
          <h2 id="admin-department">{departmentName}</h2>
          <button className="button primary" onClick={() => { setNotice(''); setProduct(blankProduct(department)) }}><Plus size={17}/> {newProductLabel}</button>
        </div>
        <label className="admin-search admin-catalog-search">Buscar em {departmentName.toLocaleLowerCase('pt-BR')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {listedProducts.length ? <div className="admin-scroll"><table><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Status</th><th>Ação</th></tr></thead><tbody>
          {listedProducts.map(p => <tr key={p.id}><td><span className="table-product"><ProductImage path={p.images[0]} name=""/>{p.name}</span></td><td>{p.category}</td><td>{p.price === null ? 'A definir' : brl(p.price)}</td><td>{p.stock}</td><td>{p.active ? 'Publicado' : 'Rascunho'}{p.featured && ' · Destaque'}</td><td><div className="admin-product-actions">
            <button className="text-button" aria-label={'Editar ' + p.name} onClick={() => { setNotice(''); setProduct(p) }}>Editar</button>
            <button className="text-button" aria-label={'Excluir ' + p.name} onClick={() => { setNotice(''); setProductToRemove(p) }}><Trash2 size={15} aria-hidden="true"/> Excluir</button>
          </div></td></tr>)}
        </tbody></table></div> : <p role="status">{search.trim() ? 'Nenhum produto encontrado.' : department === 'clothing' ? 'Nenhuma roupa cadastrada.' : 'Nenhum calçado cadastrado.'}</p>}
      </section> : tab === 'Pedidos' ? <section className="panel admin-panel">
        <h2>Pedidos recentes</h2>
        {!data.orders.length ? <p>Nenhum pedido registrado.</p> : <div className="admin-scroll"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Status</th><th>Ação</th></tr></thead><tbody>
          {data.orders.map(o => <tr key={o.id}><td>{orderNumber(o.id)}</td><td>{o.customer.name}</td><td>{brl(o.total)}</td><td>{stateLabel[o.status]}</td><td><button className="text-button" onClick={() => setOrder(o)}>Detalhes</button></td></tr>)}
        </tbody></table></div>}
      </section> : <section className="panel admin-panel">
        <div className="section-title"><h2>Cupons existentes</h2><button className="button primary" onClick={() => setCoupon({ code: '', discount_percent: 10, expires_at: null, active: true })}><Plus size={17}/> Novo cupom</button></div>
        {!data.coupons.length ? <p>Nenhum cupom cadastrado.</p> : <div className="admin-scroll"><table><thead><tr><th>Código</th><th>Desconto</th><th>Status</th><th>Ação</th></tr></thead><tbody>
          {data.coupons.map(c => <tr key={c.code}><td>{c.code}</td><td>{c.discount_percent}%</td><td>{c.active ? 'Ativo' : 'Desativado'}</td><td><button className="text-button" onClick={() => setCoupon(c)}>Editar</button></td></tr>)}
        </tbody></table></div>}
      </section>}
    {product && <Modal title={product.name || newProductLabel} close={closeEditor}><ProductEdit product={product} brands={shop?.settings.storefrontBrands ?? shopDefaults.storefrontBrands} busy={busy} notice={notice} submit={(item) => save(async () => {
      if (!supabase) return storeRequest({ action: 'demo-admin-product', product: item })
      const products = supabase.from('lk_products')
      const query = product.name ? products.update(item).eq('id', item.id).is('archived_at', null) : products.insert(item)
      const { data: saved, error } = await query.select('id').maybeSingle()
      if (error?.code === '23514') throw new Error('Confira o preço, o estoque, os tamanhos e as cores informados.')
      if (error) throw new Error(error.message)
      if (!saved) throw new Error('O produto saiu da lista. Reabra o painel para atualizá-la.')
    }, () => {
      if (department !== item.kind) { setDepartment(item.kind); setSearch('') }
      closeEditor()
    }, item.active ? 'Produto publicado na vitrine.' : 'Rascunho salvo.')}/></Modal>}
    {productToRemove && <Modal title="Excluir produto" close={closeRemoval}>
      <div className="order-detail">
        <p><strong>{productToRemove.name}</strong> será removido do catálogo e da lista de produtos. Os pedidos existentes ficam disponíveis no histórico.</p>
        {notice && <p className="error" role="alert">{notice}</p>}
        <div className="detail-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={closeRemoval}>Cancelar</button>
          <button type="button" className="button danger" disabled={busy} onClick={() => save(
            () => removeProduct(productToRemove.id), closeRemoval, 'Produto excluído do catálogo.'
          )}>{busy ? 'Excluindo...' : 'Excluir produto'}</button>
        </div>
      </div>
    </Modal>}
    {coupon && <Modal title={coupon.code ? 'Editar cupom' : 'Novo cupom'} close={closeEditor}><CouponEdit coupon={coupon} busy={busy} notice={notice} submit={item => save(async () => {
      if (!supabase) return storeRequest({ action: 'demo-admin-coupon', coupon: item })
      const { error } = await supabase.from('lk_coupons').upsert(item)
      if (error) throw new Error(error.message)
    }, closeEditor, 'Cupom salvo.')}/></Modal>}
    {order && <Modal title={orderNumber(order.id)} close={closeEditor}><div className="order-detail">
      <p>{new Date(order.created_at).toLocaleString('pt-BR')} · <strong>{stateLabel[order.status]}</strong></p>
      <p><strong>{order.customer.name}</strong><br/>{order.customer.phone}<br/>{order.customer.street}, {order.customer.number} · {order.customer.district}<br/>{order.customer.city} {order.customer.cep} {order.customer.complement}</p>
      <ul>{order.items.map(i => <li key={lineKey(i)}>{i.quantity} × {i.name} · {describeVariant(i)} · {brl(i.price * i.quantity)}</li>)}</ul>
      <p>{order.payment} · <strong>{brl(order.total)}</strong></p>
      {notice && <p role="alert" className="error">{notice}</p>}
      <div className="detail-actions">{statuses[order.status].map(status => <button key={status} disabled={busy} className={'button ' + (status === 'cancelado' ? 'secondary' : 'primary')} onClick={() => save(async () => {
        if (!supabase) return storeRequest({ action: 'demo-admin-status', id: order.id, status })
        const { error } = await supabase.from('lk_orders').update({ status }).eq('id', order.id)
        if (error) throw new Error(error.message)
      }, closeEditor, 'Status atualizado.')}>{stateLabel[status]}</button>)}</div>
    </div></Modal>}
  </main>
}

function AdminOverview({ data, shop, select }: { data: AdminData; shop?: ShopConfig; select: (area: Area) => void }) {
  const pending = data.orders.filter(order => order.status === 'recebido').length
  const activeCoupons = data.coupons.filter(coupon => coupon.active && (!coupon.expires_at || Date.parse(coupon.expires_at) > Date.now())).length
  const actions = [
    { area: 'Produtos', count: data.products.filter(product => product.active).length, label: 'produtos publicados', text: 'Preços, tamanhos, fotos, estoque e destaque' },
    { area: 'Pedidos', count: pending, label: pending === 1 ? 'pedido para confirmar' : 'pedidos para confirmar', text: 'Clientes, entrega e status' },
    { area: 'Cupons', count: activeCoupons, label: activeCoupons === 1 ? 'cupom ativo' : 'cupons ativos', text: 'Descontos e vencimento' },
    { area: 'Vitrine', text: 'Marca, capa, seções, catálogo e links' },
    { area: 'Compras', text: 'Sacola, entrega, pagamentos e WhatsApp' },
  ] as const

  return <section className="admin-overview" aria-label="Visão geral da loja">
    {shop && <p className="inline-note" role="status">{shop.settings.acceptOrders ? 'A loja está aceitando pedidos.' : 'Os novos pedidos estão pausados.'}</p>}
    <div className="admin-overview-grid">
      {actions.map(item => <button key={item.area} className="panel admin-overview-card" onClick={() => select(item.area)}>
        <strong>{item.area}</strong>
        {'count' in item && <span>{item.count} {item.label}</span>}
        <small>{item.text}</small>
      </button>)}
    </div>
  </section>
}
function readPrice(text: string) {
  const value = text.replace(/^R\$\s*/i, '').trim()
  if (!value) return null
  const brazilian = /^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$|^\d{1,3}(?:\.\d{3})+$/.test(value)
  const normalized = brazilian ? value.replaceAll('.', '').replace(',', '.') : value
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return NaN
  const cents = Math.round(Number(normalized) * 100)
  return cents >= 1 && cents <= 10_000_000 ? cents : NaN
}

const shownPrice = (cents: number | null) => cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')

function readClothingSizes(value: string) {
  const sizes = normalize(value.trim()).toUpperCase()
  const words = sizes.split(/\s+/)
  const separated = words.every(size => /^(?:P{1,3}|M|G{1,3}|[X2-9]L|XG|G[1-9]|\d{1,3})$/.test(size))
    ? words : sizes.split(/[,/;\n]+/)
  return [...new Set(separated.map(size => size.trim().replace(/\s+/g, ' ')).filter(Boolean))]
}

function ProductEdit({ product, brands, submit, busy, notice }: { product: Product; brands: StorefrontBrand[]; submit: (p: Product) => void; busy: boolean; notice: string }) {
  const [kind, setKind] = useState<ProductKind>(product.kind ?? 'footwear')
  const clothing = kind === 'clothing'
  const [shoeSizes, setShoeSizes] = useState((product.sizes.length ? product.sizes : standardShoeSizes).join(', '))
  const [clothingSizes, setClothingSizes] = useState(product.clothing_sizes?.map(size => size === 'UNICO' ? 'Único' : size).join(', ') ?? '')
  const [category, setCategory] = useState(product.category)
  const [modalities, setModalities] = useState(product.modalities)
  const [images, setImages] = useState(product.images.join('\n'))
  const [published, setPublished] = useState(product.active)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  async function upload(file: File) {
    setUploading(true)
    setError('')
    try {
      const path = await uploadStoreImage(file)
      setImages(previous => [previous.trim(), path].filter(Boolean).join('\n'))
    } catch (reason) { setError((reason as Error).message || 'Falha ao carregar foto.') }
    finally { setUploading(false) }
  }

  const gallery = images.split('\n').map(path => path.trim()).filter(Boolean)

  function movePhoto(index: number, direction: -1 | 1) {
    const next = index + direction
    const reordered = [...gallery]
    ;[reordered[index], reordered[next]] = [reordered[next], reordered[index]]
    setImages(reordered.join('\n'))
  }
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const sizes = clothing ? [] : [...new Set(shoeSizes.trim().split(/[ ,]+/).map(Number))]
    const clothing_sizes = clothing ? readClothingSizes(clothingSizes) : []
    const colors = clothing ? value('clothing_colors').split(',').map(color => color.normalize('NFC').trim().replace(/\s+/g, ' ')).filter(Boolean) : []
    const clothing_colors = [...new Map(colors.map(color => [color.toLocaleLowerCase('pt-BR'), color])).values()]
    const price = readPrice(value('price'))
    const active = form.has('active')
    const old = readPrice(value('old_price'))
    const photos = gallery
    if (clothing && ((active && !clothing_sizes.length) || clothing_sizes.length > 20 || clothing_sizes.some(size => !clothingSizePattern.test(size)))) {
      setError('Informe até 20 tamanhos separados por vírgula, como P, M, GG, 42 ou Único.'); return
    }
    if (clothing_colors.length > 20 || clothing_colors.some(color => !clothingColorPattern.test(color))) {
      setError('Informe até 20 cores separadas por vírgula, com até 32 caracteres por cor.'); return
    }
    if (!clothing && (!sizes.length || sizes.some(n => !Number.isInteger(n) || n < 33 || n > 48))) { setError('Informe numerações de 33 a 48 separadas por vírgula.'); return }
    if (!value('category') || value('name').length < 2) { setError('Preencha o nome e a categoria.'); return }
    if (Number.isNaN(price) || Number.isNaN(old)) { setError('Informe um preço entre R$ 0,01 e R$ 100.000,00. Exemplo 89,90.'); return }
    if (active && price === null) { setError('Informe o preço de venda para publicar o produto.'); return }
    if (old !== null && (price === null || old <= price)) { setError('Informe o preço de venda e um preço anterior maior.'); return }
    if (photos.some(path => !validMedia(path))) { setError('Use arquivos de imagem ou links HTTPS.'); return }
    setError('')
    submit({ ...product, kind, name: value('name'), description: value('description'), category: value('category'), brand_id: value('brand_id') || null, price, old_price: old, sizes, clothing_sizes, clothing_colors,
      stock: Number(value('stock')), position: Number(value('position')), images: photos, modalities: clothing ? [] : modalities, active, featured: form.has('featured'),
      tags: value('tags').split(',').map(tag => tag.trim()).filter(Boolean) })
  }
  return <form className="form-grid editor" onSubmit={apply}>
    <label>Departamento<select name="kind" value={kind} onChange={event => {
      setKind(event.target.value as ProductKind)
      if (category === product.category) setCategory(event.target.value === product.kind ? product.category : '')
      setError('')
    }}>{departments.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}</select></label>
    <label>Nome<input name="name" defaultValue={product.name} required minLength={2} maxLength={120}/></label>
    <label>Categoria<input name="category" value={category} onChange={event => setCategory(event.target.value)} list={clothing ? 'lk-clothing-categories' : undefined}
      placeholder={clothing ? 'Ex. Camisetas, Bermudas, Calças' : 'Ex. Chuteiras, Tênis'} required maxLength={60}/></label>
    {clothing && <datalist id="lk-clothing-categories">{['Camisas', 'Camisetas', 'Polos', 'Calças', 'Bermudas'].map(item =>
      <option key={item} value={item}/>)}</datalist>}
    <label>Marca<select name="brand_id" defaultValue={product.brand_id ?? ''}>
      <option value="">Sem marca cadastrada</option>
      {product.brand_id && !brands.some(brand => brand.id === product.brand_id) && <option value={product.brand_id}>Marca removida da vitrine</option>}
      {brands.map(brand => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
    </select></label>
    <label>Preço (R$)<input name="price" inputMode="decimal" maxLength={18} defaultValue={shownPrice(product.price)} placeholder="89,90" required={published}/></label>
    <label>Preço anterior (R$)<input name="old_price" inputMode="decimal" maxLength={18} defaultValue={shownPrice(product.old_price)}/></label>
    <label>Estoque<input name="stock" type="number" min="0" max="100000" defaultValue={product.stock} required/></label>
    <label>Ordem na vitrine<input name="position" type="number" min="0" max="100000" defaultValue={product.position} required/></label>
    {clothing ? <label>Tamanhos (separados por vírgula)<input name="clothing_sizes" value={clothingSizes}
      onChange={event => setClothingSizes(event.target.value)} placeholder="PP, P, M, G, GG ou 38, 40, 42" maxLength={280} required={published}/></label>
      : <label>Numerações<input name="sizes" value={shoeSizes} onChange={event => setShoeSizes(event.target.value)} required/></label>}
    {clothing && <div className="admin-color-field">
      <label>Cores disponíveis (opcional)<input name="clothing_colors" defaultValue={product.clothing_colors?.join(', ')}
        placeholder="Preto, Azul-marinho, Off-white" maxLength={680} aria-describedby="product-colors-help"/></label>
      <small id="product-colors-help">Separe as cores por vírgula. O estoque é compartilhado entre as cores.</small>
    </div>}
    <label className="wide">Descrição<textarea name="description" defaultValue={product.description} rows={2} maxLength={1800}/></label>
    <label className="wide">Tags<input name="tags" defaultValue={product.tags.join(', ')} placeholder={clothing ? 'algodão, branca' : 'futsal, branca'} maxLength={220}/></label>
    <label className="wide">Fotos (uma URL por linha)<textarea value={images} onChange={e => setImages(e.target.value)} rows={2}/></label>
    <label className="upload wide"><Upload size={17}/>{uploading ? 'Preparando foto...' : 'Adicionar arquivo de imagem'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" disabled={uploading} onChange={e => { const file=e.target.files?.[0]; e.target.value = ''; if (file) void upload(file) }}/></label>
    {gallery.length > 0 && <ol className="admin-product-photos wide" aria-label="Ordem das fotos do produto">
      {gallery.map((path, index) => <li key={path + ':' + index}>
        <ProductImage path={validMedia(path) ? path : undefined} name={'Foto ' + (index + 1)}/>
        <span>{index === 0 ? 'Foto principal' : 'Foto ' + (index + 1)}</span>
        <div><button type="button" className="text-button" disabled={index === 0} onClick={() => movePhoto(index, -1)} aria-label={'Subir foto ' + (index + 1)}>Subir</button>
          <button type="button" className="text-button" disabled={index === gallery.length - 1} onClick={() => movePhoto(index, 1)} aria-label={'Descer foto ' + (index + 1)}>Descer</button>
          <button type="button" className="text-button" onClick={() => setImages(gallery.filter((_, i) => i !== index).join('\n'))} aria-label={'Remover foto ' + (index + 1)}>Remover</button></div>
      </li>)}
    </ol>}
    <div className="checks wide">{!clothing && ['Futsal','Society'].map(modality => <label key={modality}><input type="checkbox" checked={modalities.includes(modality)}
      onChange={event => setModalities(current => event.target.checked ? [...current, modality] : current.filter(item => item !== modality))}/>{modality}</label>)}<label><input type="checkbox" name="active" checked={published} onChange={event => setPublished(event.target.checked)}/>Publicado</label><label><input type="checkbox" name="featured" defaultChecked={product.featured}/>Destaque</label></div>
    {(error || notice) && <p className="error wide" role="alert">{error || notice}</p>}
    <button className="button primary wide" disabled={busy || uploading}>{busy ? 'Salvando...' : published ? 'Publicar produto' : 'Salvar rascunho'}</button>
  </form>
}

function CouponEdit({ coupon, submit, busy, notice }: { coupon: Coupon; submit: (c: Coupon) => void; busy: boolean; notice: string }) {
  const initialDate = coupon.expires_at ? new Date(new Date(coupon.expires_at).getTime() - new Date(coupon.expires_at).getTimezoneOffset()*60000).toISOString().slice(0, 16) : ''
  return <form className="form-grid editor" onSubmit={e => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const date = String(form.get('expires') ?? '')
    submit({ code: String(form.get('code')).trim().toUpperCase(), discount_percent: Number(form.get('percent')), active:form.has('active'), expires_at:date ? new Date(date).toISOString() : null })
  }}>
    <label>Código<input name="code" defaultValue={coupon.code} pattern="[A-Za-z0-9_\-]{2,32}" readOnly={Boolean(coupon.code)} required/></label>
    <label>Desconto (%)<input name="percent" type="number" min="1" max="100" defaultValue={coupon.discount_percent} required/></label>
    <label>Vencimento<input name="expires" type="datetime-local" defaultValue={initialDate}/></label>
    <label className="checks"><input name="active" type="checkbox" defaultChecked={coupon.active}/>Ativo</label>
    {notice && <p className="error wide" role="alert">{notice}</p>}
    <button className="button primary wide" disabled={busy}>{busy ? 'Salvando...' : 'Salvar cupom'}</button>
  </form>
}



