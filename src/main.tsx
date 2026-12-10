import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, Banknote, ChevronDown, Clock, CreditCard, ExternalLink, Heart, MapPin, MessageCircle, Moon, QrCode, Search, ShoppingBag, Sparkles, Sun } from 'lucide-react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { Admin } from './admin'
import { Campaign, Catalog, ClothingCategories, CollectionLinks, ProductCard, ServiceStrip } from './catalog'
import { Checkout } from './checkout'
import { CartRows, ProductDetail } from './product'
import { brl, catalogLink, clothingLineLink, clothingLines, departmentLink, departments, lineAvailable, lineKey, productColors, productSizes, storePhoneLink, supabase } from './store'
import { accents, brandName, instagramProfile, loadStore, shopDefaults, ShopProvider, useShop } from './shop'
import type { CheckoutReceipt, Line, Receipt, StoreProduct } from './store'
import { Empty, Modal, usePersistent } from './ui'
import { useStoreNavigation } from './navigation'
import { useMotionPreference, usePointerEffects, useScrollReveals } from './motion'
import { StorefrontContent } from './storefront-content'
import { Breadcrumbs, Cases, FAQ, NotFound, Privacy, ShortLink, Thanks } from './shop-pages'
import type { OrderConfirmation } from './shop-pages'
import { StoreSEO } from './seo'
import { Analytics } from './analytics'
import './tailwind.css'
import { QuickView, StoreSearch } from '@/components/ui/store-search'
import './styles.css'
import './storefront.css'
import './motion.css'
import './theme.css'
import './shop-pages.css'

function Brand() {
  const shop = useShop()
  const originalLogo = shop.logo === shopDefaults.logo
  return <Link to="/" className="brand" aria-label={brandName(shop) + ', início'}>
    {shop.logo && <img src={shop.logo} alt="" className={originalLogo ? 'brand-image brand-emblem' : 'brand-image'} />}
    {(!shop.logo || originalLogo) && <span className="brand-type"><strong>{shop.brandFirst}</strong>{shop.brandLast && <span>{shop.brandLast}</span>}</span>}
  </Link>
}

function Header({ count, open, openSearch, motion, toggleMotion, dark, toggleTheme }: {
  count: number; open: () => void; openSearch: () => void; motion: boolean; toggleMotion: () => void;
  dark: boolean; toggleTheme: () => void;
}) {
  const location = useLocation()
  const shop = useShop()
  const dropdown = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const params = new URLSearchParams(location.search)
  const currentDepartment = departments.find(item => '/' + item.slug === location.pathname)?.slug ?? params.get('setor')
  const currentCategory = shop.showModalities && currentDepartment !== 'roupas' && params.get('tipo')
  const currentLine = params.get('linha')
  const atHome = location.pathname === '/'

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const menu = dropdown.current
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside, { passive: true })
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  useEffect(() => {
    if (dropdown.current) dropdown.current.open = false
  }, [location.key])

  return <header className="site-header">
    <div className="header-inner page-width">
      <Brand/>
      <nav aria-label="Menu principal" className="main-nav">
        <Link className="nav-item" to={catalogLink} aria-current={atHome && !currentCategory && !currentDepartment ? 'page' : undefined}><span className="nav-label">{shop.navStoreLabel || 'Loja'}</span></Link>
        <details className="nav-dropdown" ref={dropdown} onKeyDown={event => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return
          event.preventDefault()
          event.currentTarget.open = false
          trigger.current?.focus()
        }}>
          <summary className="nav-item" ref={trigger} data-current={Boolean(currentDepartment || currentCategory)}>
            <span className="nav-label">{shop.navCategoriesLabel || 'Categorias'}</span><ChevronDown size={14} aria-hidden="true"/>
          </summary>
          <div className="nav-options">
            <Link to={departmentLink('roupas')} aria-current={currentDepartment === 'roupas' && !currentLine ? 'page' : undefined}>Roupas</Link>
            {clothingLines.map(({ slug, label }) => <Link key={slug} to={clothingLineLink(slug)}
              aria-current={currentDepartment === 'roupas' && currentLine === slug ? 'page' : undefined}>{label}</Link>)}
            <Link to={departmentLink('calcados')} aria-current={!currentCategory && currentDepartment === 'calcados' ? 'page' : undefined}>Calçados</Link>
            {shop.showModalities && ['Futsal', 'Society'].map(category => <Link key={category} to={'/calcados?tipo=' + category + '#colecao'}
              aria-current={currentCategory === category ? 'page' : undefined}>{category}</Link>)}
            <Link to="/cases">Cases</Link>
            <Link to="/faq">Perguntas frequentes</Link>
          </div>
        </details>
        <button type="button" className="nav-item motion-control" onClick={toggleMotion} aria-pressed={motion}
          aria-label={motion ? 'Pausar animações' : 'Ativar animações'}>
          <Sparkles size={15} aria-hidden="true"/> {motion ? 'Animações ativas' : 'Ativar animações'}
        </button>
        <button type="button" className="nav-item theme-toggle" onClick={toggleTheme} aria-pressed={dark}
          aria-label="Modo escuro" title={dark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}>
          {dark ? <Sun size={17} aria-hidden="true"/> : <Moon size={17} aria-hidden="true"/>}
        </button>
      </nav>
      <div className="header-tools">
        {shop.showSearch && <button type="button" className="icon-button store-search-trigger" aria-label="Buscar na loja" onClick={openSearch}>
          <Search size={19} strokeWidth={1.7}/><span>Buscar</span><kbd>Ctrl K</kbd>
        </button>}
        {shop.showFavorites && <Link to="/lista" className="icon-button" aria-label={shop.favoritesTitle}><Heart size={21} strokeWidth={1.7}/></Link>}
        <button className="header-cart" aria-label={'Abrir sacola, ' + count + ' itens'} onClick={open}><ShoppingBag size={19} strokeWidth={1.7}/><span>{count}</span></button>
      </div>
    </div>
  </header>
}

function BackToTop() {
  const [visible, setVisible] = useState(false)
  const { search } = useLocation()
  useEffect(() => {
    let shown = false
    const update = () => {
      const next = window.scrollY > 480
      if (shown === next) return
      shown = next
      setVisible(next)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  return <Link className="back-to-top" to={{ search, hash: '#top' }} aria-label="Voltar ao início da página" hidden={!visible}>
    <ArrowUp size={20} aria-hidden="true"/>
  </Link>
}

function Footer({ whatsappReady, openPreferences }: { whatsappReady: boolean; openPreferences: () => void }) {
  const shop = useShop()
  const instagramUrl = instagramProfile(shop.footerInstagram)
  const hasContact = Boolean(shop.footerLocation.trim() || shop.footerHours.trim() || instagramUrl || whatsappReady)
  const paymentTypes = [
    { label: 'Pix', icon: QrCode, active: shop.payments.includes('Pix') },
    { label: 'Dinheiro', icon: Banknote, active: shop.payments.includes('Dinheiro na entrega') },
    { label: 'Cartão', icon: CreditCard, active: shop.payments.some(payment => payment.startsWith('Cartão')) },
  ].filter(payment => payment.active)
  return <footer className="site-footer" id="contato" tabIndex={-1}><div className="page-width">
    <div className="footer-inner" data-reveal-group>
      <div className="footer-brand" data-reveal="rise"><Brand/>{shop.footerText && <p>{shop.footerText}</p>}</div>
      <nav aria-label="Links da loja" data-reveal="rise">
        <h2>{shop.footerStoreHeading || 'Loja'}</h2>
        <Link to={catalogLink}>Catálogo</Link>
        {departments.map(({ slug, label }) => <Link key={slug} to={departmentLink(slug)}>{label}</Link>)}
        {shop.showBrands && shop.storefrontBrands.some(brand => brand.visible) && <Link to="/#marcas">{shop.brandSectionTitle || 'Marcas'}</Link>}
        {shop.showModalities && <><Link to="/calcados?tipo=Futsal#colecao">Futsal</Link><Link to="/calcados?tipo=Society#colecao">Society</Link></>}
        {shop.showFavorites && <Link to="/lista">Favoritos</Link>}
        <Link to="/cases">Cases</Link><Link to="/faq">Perguntas frequentes</Link>
        {shop.shortLinks.map(link => <Link key={link.slug} to={'/l/' + link.slug}>{link.label}</Link>)}
      </nav>
      {hasContact && <div className="footer-contact" data-reveal="rise">
        <h2>{shop.footerContactHeading || 'Atendimento'}</h2>
        {shop.footerLocation.trim() && <address><MapPin size={17} aria-hidden="true"/><span>{shop.footerLocation}</span></address>}
        {shop.footerHours.trim() && <div><Clock size={17} aria-hidden="true"/><span>{shop.footerHours}</span></div>}
        {whatsappReady && <a href="/api/store?contact=whatsapp" target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden="true"/> WhatsApp</a>}
        {instagramUrl && <a href={instagramUrl} target="_blank" rel="noreferrer"><ExternalLink size={17} aria-hidden="true"/> Instagram</a>}
      </div>}
      {shop.acceptOrders && paymentTypes.length > 0 && <div className="footer-payments" data-reveal="rise">
        <h2>{shop.footerPaymentHeading || 'Pagamento'}</h2>
        <ul>{paymentTypes.map(({ label, icon: Icon }) => <li key={label}><Icon size={16} aria-hidden="true"/> {label}</li>)}</ul>
      </div>}
    </div>
    <div className="footer-base" data-reveal="fade"><span>© {new Date().getFullYear()} {brandName(shop)}</span>
      <Link to="/privacidade">Política de Privacidade</Link>
      <button type="button" className="text-button" onClick={openPreferences}>Preferências de cookies</button>
      <Link to="/admin/login">Admin</Link><a className="text-button" href="#top">{shop.footerTopLabel || 'Voltar ao topo'} <ArrowUp size={14} aria-hidden="true"/></a>
    </div>
  </div></footer>
}
function DetailRoute({ products, favorites, toggle, add, openCart, loading }: { products: StoreProduct[]; favorites: string[]; toggle: (id: string) => void; add: (line: Line) => boolean; openCart: () => void; loading: boolean }) {
  const { id } = useParams()
  const shop = useShop()
  const product = products.find(p => p.id === id)
  const related = shop.showRelated && product ? products.filter(other => other.id !== id && other.kind === product.kind && other.category === product.category && other.in_stock && other.images.length > 0).slice(0, 3) : []
  return <ProductDetail key={id} product={product} related={related} openCart={openCart} favorite={Boolean(id && favorites.includes(id))} toggle={() => id && toggle(id)} add={add} loading={loading} />
}

function WishList({ products, favorites, toggle }: { products: StoreProduct[]; favorites: string[]; toggle: (id: string) => void }) {
  const shop = useShop()
  const selected = shop.showFavorites ? products.filter(p => favorites.includes(p.id)) : []
  return <main className="page-width inner-page"><Breadcrumbs items={[{ label: shop.favoritesTitle }]}/><div className="section-title" data-reveal="fade"><h1>{shop.favoritesTitle}</h1></div>
    {!shop.showFavorites ? <Empty title="Favoritos pausados" detail="Você pode continuar navegando pelo catálogo."/> : selected.length ? <div className="product-grid" data-reveal-group>{selected.map(product => <ProductCard key={product.id} product={product} favorite toggle={() => toggle(product.id)}/>)}</div> : <Empty title="Nenhum favorito por aqui" detail="Toque no coração para guardar os modelos de que você gosta." />}
  </main>
}

const receiptKey = 'lk-outlet:receipt-session:v1'

function previousOrder(): OrderConfirmation | null {
  try {
    const value = sessionStorage.getItem(receiptKey)
    if (!value) return null
    const receipt = JSON.parse(value) as Receipt
    if (typeof receipt.id !== 'string' || !Array.isArray(receipt.items) || typeof receipt.total !== 'number') return null
    return { receipt, whatsappLink: '', autoOpen: false }
  } catch { return null }
}

function App() {
  const navigate = useNavigate()
  const { pathname, hash } = useLocation()
  const motion = useMotionPreference()
  const [chosenTheme, setTheme] = usePersistent<'light' | 'dark' | null>('lk-outlet:theme:v2', null)
  const pointerLayers = useRef<HTMLDivElement>(null)
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [shop, setShop] = useState(shopDefaults)
  const theme = chosenTheme === 'light' || chosenTheme === 'dark' ? chosenTheme : shop.defaultTheme
  const dark = theme === 'dark'
  const [whatsappReady, setWhatsappReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [catalogError, setCatalogError] = useState(false)
  const [cart, setCart] = usePersistent<Line[]>('lk-outlet:sacola:v1', [])
  const [favorites, setFavorites] = usePersistent<string[]>('lk-outlet:favoritos:v1', [])
  const [cartOpen, setCartOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickId, setQuickId] = useState<string>()
  const [order, setOrder] = useState(previousOrder)
  const [cookiePreferences, showCookiePreferences] = useState(false)
  const catalogRequest = useRef(0)
  const localCatalogChannel = useRef<BroadcastChannel>(null)
  useStoreNavigation(loading)
  useScrollReveals(motion.enabled)
  usePointerEffects(motion.enabled, pointerLayers)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    return () => { delete document.documentElement.dataset.theme }
  }, [theme])
  const quickProduct = quickId ? products.find(item => item.id === quickId) : undefined
  const count = cart.reduce((sum, line) => sum + line.quantity, 0)
  const home = pathname === '/'
  const catalogPage = home || pathname === '/colecao' || departments.some(item => pathname === '/' + item.slug)
  const stopAutoOpen = useCallback(() => setOrder(current => current?.autoOpen ? { ...current, autoOpen: false } : current), [])
  const subtotal = cart.reduce((sum, line) => sum + (products.find(p => p.id === line.id)?.price ?? 0) * line.quantity, 0)

  const refreshCatalog = useCallback(() => {
    const attempt = ++catalogRequest.current
    loadStore().then(result => {
      if (attempt !== catalogRequest.current) return
      setProducts(result.products)
      setShop(result.settings)
      setWhatsappReady(result.whatsappReady)
      setCatalogError(false)
    }).catch(() => {
      if (attempt === catalogRequest.current) setCatalogError(true)
    }).finally(() => {
      if (attempt === catalogRequest.current) setLoading(false)
    })
  }, [])

  const catalogChanged = useCallback(() => {
    refreshCatalog()
    localCatalogChannel.current?.postMessage('changed')
  }, [refreshCatalog])

  useEffect(() => {
    refreshCatalog()
    let timer: number | undefined
    function refreshVisible() {
      if (document.hidden || timer !== undefined) return
      timer = window.setTimeout(() => {
        timer = undefined
        refreshCatalog()
      }, 180)
    }
    const channel = supabase?.channel('lk-catalog-v1')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'lk_catalog_revision' }, refreshVisible)
      .subscribe(status => { if (status === 'SUBSCRIBED') refreshVisible() })
    const local = !supabase && 'BroadcastChannel' in window ? new BroadcastChannel('lk-catalog-v1') : null
    localCatalogChannel.current = local
    local?.addEventListener('message', refreshVisible)
    document.addEventListener('visibilitychange', refreshVisible)
    window.addEventListener('focus', refreshVisible)
    const fallback = window.setInterval(refreshVisible, 45_000)
    return () => {
      if (channel) void supabase?.removeChannel(channel)
      local?.close()
      localCatalogChannel.current = null
      document.removeEventListener('visibilitychange', refreshVisible)
      window.removeEventListener('focus', refreshVisible)
      window.clearInterval(fallback)
      window.clearTimeout(timer)
      catalogRequest.current++
    }
  }, [refreshCatalog])
  useEffect(() => {
    const accent = accents.find(option => option.value === shop.accent)?.value ?? shopDefaults.accent
    document.documentElement.style.setProperty('--accent', accent)
    document.documentElement.dataset.accent = accent === shopDefaults.accent ? 'blue' : 'light'
  }, [shop])
  useEffect(() => {
    if (!shop.showSearch) return
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setSearchOpen(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [shop.showSearch])
  function toggle(id: string) {
    setFavorites(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }

  function update(line: Line, quantity: number) {
    const product = products.find(p => p.id === line.id)
    const current = cart.find(item => lineKey(item) === lineKey(line))?.quantity ?? 0
    if (quantity > current) {
      if (!product || !lineAvailable(product, line) || quantity > 20) return false
    }
    setCart(items => {
      const result = items.filter(item => lineKey(item) !== lineKey(line))
      return quantity > 0 ? [...result, { ...line, quantity }].sort((a, b) => lineKey(a).localeCompare(lineKey(b))) : result
    })
    return true
  }

  function add(line: Line) {
    const present = cart.find(item => lineKey(item) === lineKey(line))?.quantity ?? 0
    if (!update(line, present + line.quantity)) return false
    return true
  }

  function changeVariant(line: Line, variant: Pick<Line, 'size' | 'color'>) {
    const product = products.find(p => p.id === line.id)
    if (!product) return
    const next = { ...line, ...variant }
    const previousKey = lineKey(line)
    const nextKey = lineKey(next)
    if (previousKey === nextKey) return
    if (next.size !== line.size && !productSizes(product).includes(next.size)) return
    const colors = productColors(product)
    if (next.color !== line.color && (colors.length ? !colors.includes(next.color ?? '') : Boolean(next.color))) return
    setCart(items => {
      const previous = items.find(item => lineKey(item) === previousKey)
      if (!previous) return items
      const sameVariant = items.find(item => lineKey(item) === nextKey)
      const quantity = previous.quantity + (sameVariant?.quantity ?? 0)
      if (quantity > 20) return items
      return [...items.filter(item => lineKey(item) !== previousKey && lineKey(item) !== nextKey), { ...next, quantity }]
    })
  }

  function orderRegistered({ delivery, ...receipt }: CheckoutReceipt) {
    const whatsappLink = storePhoneLink(receipt, window.location.origin, delivery)
    setOrder({ receipt, whatsappLink, autoOpen: Boolean(whatsappLink) })
    try { sessionStorage.setItem(receiptKey, JSON.stringify(receipt)) } catch { /* o resumo permanece na visita atual */ }
    setCart([])
    void navigate('/obrigado')
  }

  const catalog = (pageHeading: boolean) => <Catalog products={products} favorites={favorites} toggle={toggle}
    openQuick={id => setQuickId(id)} loading={loading} pageHeading={pageHeading}/>

  return <ShopProvider value={shop}>
    <StoreSEO products={products} loading={loading}/>
    <span id="top" tabIndex={-1}/>
    <Header count={count} open={() => setCartOpen(true)} openSearch={() => setSearchOpen(true)} motion={motion.enabled} toggleMotion={motion.toggle}
      dark={dark} toggleTheme={() => setTheme(dark ? 'light' : 'dark')}/>
    <Routes>
      <Route path="/" element={<main>{shop.showHero && <Campaign products={products} motionEnabled={motion.enabled}/>}{shop.showBenefits && <ServiceStrip/>}
        {catalogError && <p className="page-width inline-note" role="status">O catálogo atualizado está temporariamente indisponível.</p>}
        <ClothingCategories products={products} loading={loading}/>{catalog(!shop.showHero)}<CollectionLinks products={products}/>
        <Cases products={products}/><StorefrontContent whatsappReady={whatsappReady} motionEnabled={motion.enabled}/></main>}/>
      {[{ slug: 'colecao', label: 'Catálogo' }, ...departments].map(({ slug, label }) =>
        <Route key={slug} path={'/' + slug} element={<main>
          <div className="page-width shop-catalog-crumb"><Breadcrumbs items={[{ label }]}/></div>
          {catalogError && <p className="page-width inline-note" role="status">O catálogo atualizado está temporariamente indisponível.</p>}
          {catalog(true)}
        </main>}/>)}
      <Route path="/produto/:id/:slug?" element={<DetailRoute products={products} favorites={favorites} toggle={toggle} add={add} openCart={() => setCartOpen(true)} loading={loading}/>}/>
      <Route path="/lista" element={<WishList products={products} favorites={favorites} toggle={toggle}/>}/>
      <Route path="/carrinho" element={<Checkout products={products} lines={cart} update={update} changeVariant={changeVariant}
        clear={() => setCart([])} hasReceipt={Boolean(order)} onRegistered={orderRegistered} whatsappReady={whatsappReady}/>}/>
      <Route path="/obrigado" element={<Thanks order={order} stopAutoOpen={stopAutoOpen} whatsappReady={whatsappReady}/>}/>
      <Route path="/faq" element={<main><FAQ standalone whatsappReady={whatsappReady}/></main>}/>
      <Route path="/cases" element={<main><Cases standalone products={products}/></main>}/>
      <Route path="/privacidade" element={<Privacy whatsappReady={whatsappReady} openPreferences={() => showCookiePreferences(true)}/>}/>
      <Route path="/l/:slug" element={<ShortLink loading={loading}/>}/>
      <Route path="/admin" element={<Admin refreshCatalog={catalogChanged}/>}/>
      <Route path="/admin/login" element={<Admin refreshCatalog={catalogChanged}/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>
    {shop.showFooter && <Footer whatsappReady={whatsappReady} openPreferences={() => showCookiePreferences(true)}/>}
    {catalogPage && (count > 0 || (home && hash !== '#colecao')) && <div className="shop-fixed-cta">
      {count > 0 ? <button type="button" className="button primary full" onClick={() => setCartOpen(true)}><ShoppingBag size={18} aria-hidden="true"/> Ver sacola ({count})</button>
        : <Link className="button primary full" to={departmentLink('roupas')}>Ver roupas <ArrowRight size={18} aria-hidden="true"/></Link>}
    </div>}
    <Analytics id={shop.analyticsId} preferences={cookiePreferences} close={() => showCookiePreferences(false)}/>
    <BackToTop/>
    <div className="pointer-effects" aria-hidden="true" ref={pointerLayers}><span className="pointer-spotlight"/><span className="pointer-ring"/></div>
    {searchOpen && shop.showSearch && <StoreSearch products={products} close={() => setSearchOpen(false)}/>}
    {quickProduct && shop.showQuickView && <QuickView key={quickProduct.id} product={quickProduct} close={() => setQuickId(undefined)}
      add={(size, color) => add({ id: quickProduct.id, size, color, quantity: 1 })} openCart={() => setCartOpen(true)}/>}
    {cartOpen && <Modal title={shop.cartTitle + ' (' + count + ')'} close={() => setCartOpen(false)} drawer>
      {cart.length ? <><CartRows products={products} lines={cart} update={update}/><div className="drawer-bottom"><div><strong>Subtotal</strong><strong>{brl(subtotal)}</strong></div><Link to="/carrinho" onClick={() => setCartOpen(false)} className="button primary full">{shop.acceptOrders ? 'Informar entrega e pagamento' : 'Ver sacola'}</Link></div></> :
        <div className="empty"><ShoppingBag size={28}/><h2>Sua sacola está vazia</h2><button className="button secondary" onClick={() => setCartOpen(false)}>Continuar na loja</button></div>}
    </Modal>}
  </ShopProvider>
}

const appRoot = createRoot(document.getElementById('root')!)
appRoot.render(<BrowserRouter><App/></BrowserRouter>)
import.meta.hot?.dispose(() => appRoot.unmount())





