import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Box, ChevronLeft, ChevronRight, CircleCheck, Heart, Pause, Play, Ruler, Search, SlidersHorizontal, X } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { brl, clothingLineLink, clothingLineOf, clothingLines, departmentLink, departments, normalize, productPath, sizeText } from './store'
import { matchesProduct, QuickViewButton } from '@/components/ui/store-search'
import type { StoreProduct } from './store'
import { ProductImage } from './ui'
import { brandName, shopDefaults, useShop } from './shop'
import type { ShopSettings } from './shop'
import { InteractiveHoverLinks } from '@/components/ui/interactive-hover-links'

type Props = { products: StoreProduct[]; favorites: string[]; toggle: (id: string) => void; openQuick: (id: string) => void; loading: boolean }

type Cover = 'main' | 'clothing' | 'christmas'

function Hero({ showHighlights = false, cover = 'main', loopCopy = false }: { showHighlights?: boolean; cover?: Cover; loopCopy?: boolean }) {
  const shop = useShop()
  const { search } = useLocation()
  const Heading = loopCopy ? 'div' : cover === 'main' ? 'h1' : 'h2'
  const titleId = loopCopy ? undefined : cover === 'main' ? 'hero-title' : 'hero-title-' + cover
  const mainImage = cover === 'main' && !loopCopy
  const legacyPhoto = shop.heroImage === '/media/hero-sneaker.webp'
  const content = {
    main: {
      left: shop.heroTopLeft, right: shop.heroTopRight, title: shop.heroTitle, emphasis: shop.heroEmphasis,
      description: shop.heroDescription, image: legacyPhoto ? shopDefaults.heroImage : shop.heroImage,
      alt: legacyPhoto ? shopDefaults.heroAlt : shop.heroAlt.trim() || shopDefaults.heroAlt,
      button: shop.heroButton, destination: departmentLink('roupas'),
    },
    clothing: {
      left: 'Coleção de roupas', right: shop.heroTopRight, title: 'Vista seu', emphasis: 'estilo.',
      description: 'Polos caneladas para o dia a dia.', image: shop.clothingHeroImage, alt: 'Camisa polo canelada',
      button: 'Ver roupas', destination: departmentLink('roupas'),
    },
    christmas: {
      left: 'Natal LK OUTLET', right: 'Fim de ano', title: shop.christmasHeroTitle, emphasis: shop.christmasHeroEmphasis,
      description: shop.christmasHeroDescription, image: shop.christmasHeroImage, alt: 'Camisa polo da vitrine de Natal',
      button: 'Ver roupas', destination: departmentLink('roupas'),
    },
  }[cover]
  return <section className="hero" data-cover={cover} aria-labelledby={titleId} data-reveal-group>
    <div className="hero-grain" aria-hidden="true" /><div className="hero-field" aria-hidden="true"/>
    <div className="hero-top" data-reveal="fade">
      <span>{content.left && <><i />{content.left}</>}</span>
      {shop.logo && <img className="hero-emblem" data-round={shop.logo === shopDefaults.logo} src={shop.logo} alt="" />}
      <span>{content.right}</span>
    </div>
    <div className="hero-wordmark" aria-hidden="true" data-reveal="rise" style={{ scale: Math.min(1, 10 / Math.max(1, shop.heroWordmark.length)) + ' 1' }}>{shop.heroWordmark}</div>
    {content.image && <img className="hero-shoe" data-reveal="from-right" src={content.image} alt={content.alt}
      fetchPriority={mainImage ? 'high' : 'low'} decoding={mainImage ? undefined : 'async'} />}
    <div className="hero-copy" data-reveal="rise">
      <Heading className="hero-heading" id={titleId}>{content.title}{content.emphasis && <><br/><em>{content.emphasis}</em></>}</Heading>
      {content.description && <p>{content.description}</p>}
      <div className="hero-actions"><span data-magnetic><Link className="button primary hero-cta" to={content.destination}>{content.button}{cover === 'main' && <ArrowRight size={18} aria-hidden="true"/>}</Link></span>
        {showHighlights && <Link className="hero-feature-link" to={{ search, hash: '#destaques' }}>{shop.collectionTitle || 'Veja de perto'}</Link>}
      </div>
    </div>
  </section>
}

function collectionProducts(products: StoreProduct[], shop: ShopSettings) {
  if (!shop.showCollection) return []
  return [...new Set(shop.collectionIds)].flatMap(id => {
    const product = products.find(item => item.id === id && item.kind === 'clothing' && item.images[0])
    return product ? [product] : []
  })
}

function slideTo(track: HTMLDivElement | null, position: number, behavior: ScrollBehavior = 'auto') {
  if (track) track.scrollTo({ left: track.clientWidth * position, behavior })
}

export function Campaign({ products, motionEnabled }: { products: StoreProduct[]; motionEnabled: boolean }) {
  const shop = useShop()
  const { search } = useLocation()
  const track = useRef<HTMLDivElement>(null)
  const activeIndex = useRef(0)
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [touching, setTouching] = useState(false)
  const highlight = collectionProducts(products, shop)[0]
  const name = brandName(shop)
  const slides = [{ id: 'cover', label: 'Capa', render: (loopCopy?: boolean) => <Hero showHighlights={Boolean(highlight)} loopCopy={loopCopy}/> }]
  if (shop.showClothingHero) slides.push({ id: 'clothing', label: 'Roupas', render: loopCopy => <Hero cover="clothing" loopCopy={loopCopy}/> })
  if (shop.showChristmasHero) slides.push({ id: 'christmas', label: 'Natal', render: loopCopy => <Hero cover="christmas" loopCopy={loopCopy}/> })

  if (shop.logo) slides.push({ id: 'brand', label: name, render: () =>
    <div className="hero campaign-brand">
      <div className="page-width campaign-layout" data-reveal-group>
        <img className="campaign-logo" data-reveal="from-left" data-round={shop.logo === shopDefaults.logo} src={shop.logo} alt="" />
        <div className="campaign-copy" data-reveal="rise">
          <h2>{name}</h2>
          {shop.footerText && <p>{shop.footerText}</p>}
          <Link className="button primary hero-cta" to={{ search, hash: '#colecao' }}>{shop.heroButton}<ArrowRight size={18} aria-hidden="true"/></Link>
        </div>
      </div>
    </div>,
  })

  if (highlight) slides.push({ id: 'highlight', label: shop.collectionTitle || 'Veja de perto', render: () =>
    <div className="hero campaign-highlight">
      <div className="page-width campaign-layout" data-reveal-group>
        <div className="campaign-product" data-reveal="from-left"><ProductImage path={highlight.images[0]} name={highlight.name}/></div>
        <div className="campaign-copy" data-reveal="rise">
          <p className="eyebrow"><i/>{shop.collectionTitle || 'Veja de perto'}</p>
          <h2>{highlight.name}</h2>
          <Link className="button primary hero-cta" to={productPath(highlight)}>Ver produto<ArrowRight size={18} aria-hidden="true"/></Link>
        </div>
      </div>
    </div>,
  })

  const last = slides.length - 1
  const looping = last > 0
  const current = Math.min(active, last)
  const slideOrder = slides.map(slide => slide.id).join(' ')

  useLayoutEffect(() => {
    const node = track.current
    if (!node || !looping) {
      activeIndex.current = 0
      setActive(0)
      slideTo(node, 0, 'instant')
      return
    }
    // Positions zero and last + 2 are copies used only for the wrap transition.
    activeIndex.current = Math.min(activeIndex.current, last)
    setActive(activeIndex.current)
    slideTo(node, activeIndex.current + 1, 'instant')
    if (!('ResizeObserver' in window)) return
    let width = node.clientWidth
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return
      width = node.clientWidth
      slideTo(node, activeIndex.current + 1, 'instant')
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [last, looping, slideOrder])

  useEffect(() => {
    const node = track.current
    if (!node || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.4), { threshold: 0.4 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const rotating = looping && visible && playing && motionEnabled && !hovered && !focused && !touching
  useEffect(() => {
    if (!rotating) return
    const cycle = window.setInterval(() => {
      if (document.hidden) return
      slideTo(track.current, activeIndex.current + 2)
    }, 2000)
    return () => window.clearInterval(cycle)
  }, [rotating])

  function updateSlide(node: HTMLDivElement) {
    if (!looping || node.clientWidth === 0) return
    const left = node.scrollLeft
    const position = Math.max(0, Math.min(last + 2, Math.round(left / node.clientWidth)))
    const index = (position + last) % slides.length
    activeIndex.current = index
    setActive(index)
    if (left <= 1 || left >= node.scrollWidth - node.clientWidth - 1) {
      slideTo(node, index + 1, 'instant')
    }
  }

  return <section className="campaign" aria-label="Destaques da loja" aria-roledescription={looping ? 'carrossel' : undefined}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
    onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
    <div ref={track} className="campaign-track" tabIndex={looping ? 0 : undefined}
      aria-label={looping ? 'Banners, use as setas para navegar' : undefined}
      onPointerDown={event => { if (event.pointerType === 'touch') setTouching(true) }}
      onPointerUp={() => setTouching(false)}
      onPointerCancel={() => setTouching(false)}
      onKeyDown={event => {
        if (!looping || event.target !== event.currentTarget || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        slideTo(track.current, current + (event.key === 'ArrowRight' ? 2 : 0))
      }}
      onScroll={event => updateSlide(event.currentTarget)}>
      {looping && <div className="campaign-slide" aria-hidden="true" inert>{slides[last].render(true)}</div>}
      {slides.map((slide, index) => <div key={slide.id} className="campaign-slide" role="group"
        aria-label={slide.label + ' · ' + (index + 1) + ' de ' + slides.length} aria-hidden={index !== current || undefined} inert={index !== current}>
        {slide.render()}
      </div>)}
      {looping && <div className="campaign-slide" aria-hidden="true" inert>{slides[0].render(true)}</div>}
    </div>
    {looping && <div className="campaign-controls" aria-label="Controles do carrossel">
      {motionEnabled && <button type="button" onClick={() => setPlaying(value => !value)}
        aria-label={playing ? 'Pausar carrossel' : 'Reproduzir carrossel'}>{playing ? <Pause size={16}/> : <Play size={16}/>}</button>}
      <button type="button" aria-label="Banner anterior" onClick={() => slideTo(track.current, current)}><ChevronLeft size={20}/></button>
      {slides.map((slide, index) => <button type="button" className="campaign-dot" key={slide.id} aria-label={'Mostrar banner ' + slide.label}
        aria-pressed={index === current} onClick={() => slideTo(track.current, index + 1)}><span/></button>)}
      <button type="button" aria-label="Próximo banner" onClick={() => slideTo(track.current, current + 2)}><ChevronRight size={20}/></button>
      <span className="sr-only" aria-live={rotating ? 'off' : 'polite'}>{slides[current].label}, banner {current + 1} de {slides.length}</span>
    </div>}
  </section>
}

export function ServiceStrip() {
  const { benefits } = useShop()
  const icons = [<Box size={19} strokeWidth={1.6}/>, <Ruler size={19} strokeWidth={1.6}/>, <CircleCheck size={19} strokeWidth={1.6}/>]
  if (!benefits.some(Boolean)) return null
  return <div className="service-strip" aria-label="Informações da coleção" data-reveal-group>
    {benefits.map((text, index) => text && <span key={index} data-reveal="fade">{icons[index]}{text}</span>)}
  </div>
}

const categoryPhotos = {
  camisas: { path: '/media/catalogo/polo-canelada-gola-aberta.jpg', alt: 'Camisas polo caneladas em tons neutros' },
  calcas: { path: '/media/categorias/calcas.webp', alt: 'Calças jeans azuis dobradas' },
  bermudas: { path: '/media/catalogo/referencias/bermuda-casual-bege.webp', alt: 'Bermuda bege em uma composição de verão' },
}

export function ClothingCategories({ products, loading }: { products: StoreProduct[]; loading: boolean }) {
  const clothes = products.filter(product => product.kind === 'clothing')
  return <section className="page-width clothing-categories" aria-labelledby="clothing-categories-title" data-reveal-group>
    <h2 id="clothing-categories-title" data-reveal="rise">Escolha sua categoria<span>.</span></h2>
    <div className="clothing-category-grid">{clothingLines.map(({ slug, label }) => {
      const items = clothes.filter(product => clothingLineOf(product) === slug)
      const sample = items.find(product => product.in_stock && product.images[0]) ?? items.find(product => product.images[0])
      const photo = sample ? { path: sample.images[0], alt: sample.name } : categoryPhotos[slug]
      return <Link className="clothing-category" data-line={slug} to={clothingLineLink(slug)} key={slug} data-reveal="scale">
        <div className="clothing-category-media"><img src={photo.path} alt={photo.alt} loading="lazy" decoding="async"/></div>
        <div className="clothing-category-copy">
          <div><h3>{label}</h3>{!loading && !items.length && <small>Sem peças publicadas</small>}</div>
          <span aria-hidden="true"><ArrowRight size={21}/></span>
        </div>
      </Link>
    })}</div>
  </section>
}

export function ProductCard({ product, favorite, toggle, openQuick }: { product: StoreProduct; favorite: boolean; toggle: () => void; openQuick?: () => void }) {
  const { showFavorites, showQuickView, storefrontBrands } = useShop()
  const brand = storefrontBrands.find(item => item.id === product.brand_id && item.visible)
  const link = productPath(product)
  const previousPrice = product.old_price
  return <article className="product-card" data-kind={product.kind} data-available={product.in_stock} data-reveal="scale" data-tilt>
    <div className="product-media">
      <Link to={link} tabIndex={-1} aria-hidden="true"><ProductImage path={product.images[0]} name={product.name} /></Link>
      {!product.in_stock ? <span className="product-label sold-out">Esgotado</span> : product.featured && <span className="product-label">Destaque</span>}
      {showQuickView && openQuick && <QuickViewButton product={product} open={openQuick}/>}
      {showFavorites && <button className={'wish-button' + (favorite ? ' selected' : '')} aria-label={(favorite ? 'Remover dos favoritos: ' : 'Salvar nos favoritos: ') + product.name} aria-pressed={favorite} onClick={toggle}><Heart size={18} strokeWidth={1.7} fill={favorite ? 'currentColor' : 'none'}/></button>}
    </div>
    <div className="product-info">
      <small className="product-category">{[brand?.name, product.modalities.length ? product.modalities.join(' · ') : product.category].filter(Boolean).join(' · ')}</small>
      <h3><Link to={link}>{product.name}</Link></h3>
      <div className="price"><strong>{brl(product.price)}</strong>{previousPrice !== null && previousPrice > product.price && <del>{brl(previousPrice)}</del>}</div>
      {product.kind === 'clothing' && product.clothing_sizes.length > 0 && <ul className="catalog-size-list" aria-label="Tamanhos do modelo">
        {product.clothing_sizes.slice(0, 5).map(size => <li key={size}>{sizeText(size)}</li>)}
        {product.clothing_sizes.length > 5 && <li>+{product.clothing_sizes.length - 5}</li>}
      </ul>}
      <Link to={link} className="product-link">
        <span>{product.in_stock ? (product.kind === 'clothing' ? 'Escolher tamanho' : 'Escolher numeração') : 'Ver produto'}</span>
        <ArrowRight size={17} aria-hidden="true"/>
      </Link>
    </div>
  </article>
}

export function Catalog({ products, favorites, toggle, openQuick, loading, pageHeading = false }: Props & { pageHeading?: boolean }) {
  const shop = useShop()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pathnameDepartment = departments.find(item => '/' + item.slug === location.pathname)
  const selectedDepartment = pathnameDepartment ?? departments.find(item => item.slug === params.get('setor'))
  const Heading = pageHeading ? 'h1' : 'h2'
  const modality = shop.showModalities && selectedDepartment?.kind !== 'clothing' ? params.get('tipo') ?? '' : ''
  const selectedBrand = shop.storefrontBrands.find(brand => brand.visible && brand.id === params.get('marca'))
  const search = shop.showSearch ? params.get('q') ?? '' : ''
  const matchesFilter = (product: StoreProduct) => (!selectedBrand || product.brand_id === selectedBrand.id) &&
    (!search.trim() || matchesProduct(product, search, shop.storefrontBrands.find(brand => brand.visible && brand.id === product.brand_id)?.name))
  let department = selectedDepartment?.kind ?? (modality ? 'footwear' : 'clothing')
  if (!selectedDepartment && !modality && (selectedBrand || search.trim()) &&
      !products.some(p => p.kind === 'clothing' && matchesFilter(p)) &&
      products.some(p => p.kind === 'footwear' && matchesFilter(p))) department = 'footwear'
  const line = department === 'clothing' ? clothingLines.find(item => item.slug === params.get('linha')) : undefined
  const departmentProducts = useMemo(() => products.filter(p => p.kind === department && (!line || clothingLineOf(p) === line.slug)),
    [department, line, products])
  const categories = useMemo(() => [...new Map(
    departmentProducts.filter(p => p.category.trim()).map(p => [normalize(p.category), p.category] as const)
  )].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [departmentProducts])
  const category = params.get('categoria') ?? ''
  const categoryFilter = categories.some(([key]) => key === category) ? category : ''
  const [minimum, setMinimum] = useState('')
  const [maximum, setMaximum] = useState('')
  const [sort, setSort] = useState('featured')
  const [filters, setFilters] = useState(false)
  const [pages, setPages] = useState(1)
  const limit = pages * shop.catalogPageSize

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (!value) next.delete(key)
    else next.set(key, value)
    if (key === 'setor') {
      for (const filter of ['setor', 'tipo', 'categoria', 'linha', 'marca', 'q']) next.delete(filter)
    }
    if (key === 'linha') next.delete('categoria')
    setPages(1)
    const pathname = key === 'setor' ? value ? '/' + value : '/' : location.pathname
    navigate({ pathname, search: next.toString(), hash: key === 'setor' ? '#colecao' : location.hash },
      { replace: pathname === location.pathname, preventScrollReset: true })
  }

  const shown = useMemo(() => {
    const result = departmentProducts.filter(p =>
      (!modality || p.modalities.includes(modality)) &&
      (!categoryFilter || normalize(p.category) === categoryFilter) &&
      (!selectedBrand || p.brand_id === selectedBrand.id) &&
      (!search.trim() || matchesProduct(p, search, shop.storefrontBrands.find(brand => brand.visible && brand.id === p.brand_id)?.name)) &&
      (!shop.showPriceFilter || ((!minimum || p.price >= Number(minimum) * 100) && (!maximum || p.price <= Number(maximum) * 100))))
    if (sort !== 'featured') result.sort((a, b) => sort === 'low' ? a.price - b.price : b.price - a.price)
    return result
  }, [departmentProducts, modality, categoryFilter, search, minimum, maximum, sort, selectedBrand, shop.showPriceFilter, shop.storefrontBrands])

  return <section id="colecao" className="catalog page-width" data-department={department} tabIndex={-1} data-reveal-group>
    <div className="catalog-heading" data-reveal="rise">
      <div>{shop.catalogEyebrow && <p className="eyebrow"><i/>{shop.catalogEyebrow}</p>}<Heading>{line?.label ?? (department === 'footwear' ? 'Calçados' : pathnameDepartment?.label ?? shop.catalogTitle)}<span>.</span></Heading></div>
      <div className="pills" aria-label="Departamento">
        {departments.map(({ slug, label, kind }) => <button key={slug} type="button" aria-pressed={department === kind}
          onClick={() => update('setor', slug)}>{label}</button>)}
      </div>
    </div>
    {department === 'clothing' && <div className="pills catalog-clothing-lines" aria-label="Tipos de roupa" data-reveal="rise">
      <button type="button" aria-pressed={!line} onClick={() => update('linha', '')}>Todas as roupas</button>
      {clothingLines.map(({ slug, label }) => <button type="button" key={slug} aria-pressed={line?.slug === slug}
        onClick={() => update('linha', slug)}>{label}</button>)}
    </div>}
    <div className="catalog-controls" data-reveal="rise">
      {shop.showSearch && <label className="input-icon"><Search size={18}/><input type="search" placeholder={department === 'clothing' ? 'Buscar roupas…' : 'Buscar calçados…'} aria-label="Buscar produtos" value={search} onChange={e => update('q', e.target.value)}/>{search && <button type="button" className="icon-button" onClick={() => update('q', '')} aria-label="Limpar busca"><X size={16}/></button>}</label>}
      {categories.length > 1 && <label className="sort catalog-category"><span>Categoria</span>
        <select aria-label="Filtrar por categoria" value={categoryFilter} onChange={e => update('categoria', e.target.value)}>
          <option value="">Todas</option>{categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>}
      {shop.showModalities && department !== 'clothing' && <label className="sort catalog-modality"><span>Modalidade</span>
        <select aria-label="Filtrar por modalidade" value={modality} onChange={e => update('tipo', e.target.value)}>
          <option value="">Todas</option><option>Futsal</option><option>Society</option>
        </select></label>}
      {shop.showPriceFilter && <button className="filter-button" onClick={() => setFilters(!filters)} aria-expanded={filters}><SlidersHorizontal size={17}/> Preço{(minimum || maximum) && ' •'}</button>}
      <label className="sort"><span>Ordenar</span><select aria-label="Ordenar produtos" value={sort} onChange={e => { setSort(e.target.value); setPages(1) }}><option value="featured">Em destaque</option><option value="low">Menor preço</option><option value="high">Maior preço</option></select></label>
    </div>
    {selectedBrand && <p className="catalog-brand-filter"><button type="button" className="button secondary" onClick={() => update('marca', '')}
      aria-label={'Remover filtro de marca ' + selectedBrand.name}>{selectedBrand.name}<X size={16} aria-hidden="true"/></button></p>}
    {shop.showPriceFilter && filters && <div className="price-filters"><label>Preço mínimo (R$)<input type="number" min="0" step="0.01" value={minimum} onChange={e => { setMinimum(e.target.value); setPages(1) }} /></label><label>Preço máximo (R$)<input type="number" min="0" step="0.01" value={maximum} onChange={e => { setMaximum(e.target.value); setPages(1) }} /></label><button className="text-button" onClick={() => { setMinimum(''); setMaximum('') }}>Limpar preços</button></div>}
    <p className="count" aria-live="polite">{loading ? 'Carregando a coleção...' : shown.length + (shown.length === 1 ? ' produto' : ' produtos')}</p>
    {loading ? <div className="product-grid" aria-hidden="true">{[0, 1, 2, 3].map(index => <div className="card-placeholder" key={index}/>)}</div> : shown.length ? <div className="product-grid" data-reveal-group>{shown.slice(0, limit).map(product => <ProductCard key={product.id} product={product} favorite={favorites.includes(product.id)} toggle={() => toggle(product.id)} openQuick={() => openQuick(product.id)} />)}</div> : <div className="empty">
      <h3>{line && !departmentProducts.length ? 'Ainda não há peças nesta categoria' : 'Nenhum produto encontrado'}</h3>
      <p>{line && !departmentProducts.length ? 'Confira as outras roupas da coleção.' : 'Experimente outro termo ou ajuste os filtros.'}</p>
      <button className="button secondary" onClick={() => {
        setMinimum(''); setMaximum(''); setPages(1)
        navigate({ pathname: location.pathname, search: '', hash: '#colecao' }, { replace: true })
      }}>{line && !departmentProducts.length ? 'Ver todas as roupas' : 'Limpar filtros'}</button>
    </div>}
    {shown.length > limit && <div className="catalog-more"><button className="button secondary" onClick={() => setPages(n => n + 1)}>Ver mais produtos</button></div>}
  </section>
}



export function CollectionLinks({ products }: { products: StoreProduct[] }) {
  const shop = useShop()
  if (!shop.showCollection) return null
  const picks = collectionProducts(products, shop)
  if (!picks.length) return null
  return <InteractiveHoverLinks title={shop.collectionTitle || 'Veja de perto'} links={picks.map(product => ({
    heading: product.name,
    subheading: product.images.length > 1 ? product.images.length + ' fotos · ' + brl(product.price) : brl(product.price),
    imgSrc: product.images[0],
    href: productPath(product),
  }))}/>
}





