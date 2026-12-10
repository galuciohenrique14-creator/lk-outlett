import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import gsap from 'gsap'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Heart, Images, Share2, ShoppingBag, Star, ZoomIn, ZoomOut } from 'lucide-react'
import { Link } from 'react-router'
import { brl, describeSize, describeVariant, productPath, sizeText } from '@/store'
import type { ProductSize } from '@/store'
import { brandName, useShop } from '@/shop'
import { Modal, ProductImage } from '@/ui'
import './sneaker-product-hero.css'

type Rating = { average: number; count: number }
export type SneakerSize = { label: ProductSize; price?: number; stock?: number; rating?: Rating }
export type SneakerVariant = { id: string; name: string; image?: string }
export type SneakerProductHeroProps = {
  name: string
  canonicalPath: string
  category: string
  description: string
  images: string[]
  sizes: SneakerSize[]
  colors: string[]
  sizeTitle: string
  price: number
  oldPrice: number | null
  inStock: boolean
  tint: string
  rating?: Rating
  favorites: boolean
  related: SneakerVariant[]
  modalities: string[]
  onLikeChange: () => void
  onAddToCart: (size: ProductSize, color?: string) => boolean
  onOpenCart: () => void
  onBuyNow: (size: ProductSize, color?: string) => boolean
}

function Price({ cents }: { cents: number }) {
  const display = useRef<HTMLElement>(null)
  const current = useRef(cents)
  useLayoutEffect(() => {
    const element = display.current
    const value = { amount: current.current }
    if (!element) return
    if (value.amount === cents || document.documentElement.dataset.motion !== 'on') {
      element.textContent = brl(cents)
      current.current = cents
      return
    }
    const tween = gsap.to(value, {
      amount: cents, duration: 0.4, ease: 'power2.out',
      onUpdate: () => {
        current.current = value.amount
        element.textContent = brl(Math.round(value.amount))
      },
    })
    return () => { tween.kill() }
  }, [cents])
  return <><strong ref={display} aria-hidden="true">{brl(cents)}</strong><span className="sr-only">{brl(cents)}</span></>
}

function ProductStage({ image, name, open }: { image?: string; name: string; open: () => void }) {
  const shop = useShop()
  const tilt = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLSpanElement>(null)
  const lensImage = useRef<HTMLSpanElement>(null)
  const pointerStart = useRef<number>(0)
  const suppressClick = useRef(false)
  const turn = useRef<((x: number, y: number) => void) | null>(null)

  useLayoutEffect(() => {
    const panel = tilt.current
    if (!panel || !image) return
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference) and (pointer: fine)', () => {
      gsap.set(panel, { transformPerspective: 950 })
      const rotateX = gsap.quickTo(panel, 'rotationX', { duration: 0.38, ease: 'power3.out' })
      const rotateY = gsap.quickTo(panel, 'rotationY', { duration: 0.38, ease: 'power3.out' })
      turn.current = (x, y) => { rotateX(y); rotateY(x) }
      return () => { turn.current = null }
    })
    return () => media.revert()
  }, [image])

  function showLens(event: PointerEvent<HTMLButtonElement>) {
    const circle = lens.current
    const background = lensImage.current
    const photo = event.currentTarget.querySelector('img')
    if (!circle || !background || !photo || !photo.naturalWidth || !photo.naturalHeight) return
    const box = photo.getBoundingClientRect()
    const holder = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(box.width / photo.naturalWidth, box.height / photo.naturalHeight)
    const width = photo.naturalWidth * ratio
    const height = photo.naturalHeight * ratio
    const x = event.clientX - box.left - (box.width - width) / 2
    const y = event.clientY - box.top - (box.height - height) / 2
    if (x < 0 || y < 0 || x > width || y > height) {
      circle.hidden = true
      return
    }
    circle.hidden = false
    const center = circle.offsetWidth / 2
    const zoom = 2.2
    circle.style.left = (event.clientX - holder.left) + 'px'
    circle.style.top = (event.clientY - holder.top) + 'px'
    background.style.backgroundSize = width * zoom + 'px ' + height * zoom + 'px'
    background.style.backgroundPosition = center - x * zoom + 'px ' + (center - y * zoom) + 'px'
  }

  function endLens(event: PointerEvent<HTMLButtonElement>) {
    if (pointerStart.current) suppressClick.current = event.timeStamp - pointerStart.current > 180
    pointerStart.current = 0
    if (lens.current) lens.current.hidden = true
  }

  return (
    <div className="sneaker-stage" data-reveal="scale">
      <span className="sneaker-word" aria-hidden="true">{brandName(shop)}</span>
      <div className="sneaker-tilt" ref={tilt}>
        <div className="sneaker-float">
          {image ? (
            <button className="sneaker-photo" type="button" aria-label="Ampliar foto do produto"
              onClick={event => { if (event.detail === 0 || !suppressClick.current) open(); suppressClick.current = false }}
              onPointerDown={event => {
                suppressClick.current = false
                if (event.pointerType === 'touch' || event.button !== 0) return
                pointerStart.current = event.timeStamp
                turn.current?.(0, 0)
                showLens(event)
              }}
              onPointerMove={event => {
                if (pointerStart.current) { showLens(event); return }
                const rotate = turn.current
                if (!rotate || document.documentElement.dataset.motion === 'off' || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return
                const bounds = event.currentTarget.getBoundingClientRect()
                rotate(((event.clientX - bounds.left) / bounds.width - 0.5) * 10, -((event.clientY - bounds.top) / bounds.height - 0.5) * 7)
              }}
              onPointerUp={endLens} onPointerCancel={endLens}
              onPointerLeave={event => { endLens(event); turn.current?.(0, 0) }}>
              <ProductImage path={image} name={name} lazy={false}/>
              <span className="sneaker-sheen" aria-hidden="true"/>
              <span className="sneaker-loupe" ref={lens} hidden aria-hidden="true">
                <span ref={lensImage} style={{ backgroundImage: 'url(' + JSON.stringify(image) + ')' }}/>
              </span>
            </button>
          ) : <div className="sneaker-photo sneaker-no-photo">Foto em breve</div>}
        </div>
      </div>
      {image && <button type="button" className="sneaker-zoom" onClick={open}><ZoomIn size={17}/> Ampliar foto</button>}
    </div>
  )
}

function Gallery({ images, name, initial, close }: { images: string[]; name: string; initial: number; close: () => void }) {
  const [index, setIndex] = useState(initial)
  const [zoom, setZoom] = useState(false)

  function show(next: number) {
    setIndex((next + images.length) % images.length)
    setZoom(false)
  }

  return (
    <Modal title={'Galeria · ' + name} close={close} onKeyDown={event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); show(index - 1) }
      if (event.key === 'ArrowRight') { event.preventDefault(); show(index + 1) }
    }}>
      <div className="sneaker-gallery">
        <div className="sneaker-gallery-frame">
          <button type="button" className="sneaker-gallery-photo" aria-pressed={zoom} aria-label={zoom ? 'Reduzir ampliação' : 'Ampliar imagem'}
            onClick={() => setZoom(!zoom)}
            onPointerMove={event => {
              if (!zoom || event.pointerType === 'touch') return
              const bounds = event.currentTarget.getBoundingClientRect()
              event.currentTarget.style.setProperty('--zoom-origin', ((event.clientX - bounds.left) / bounds.width * 100) + '% ' + ((event.clientY - bounds.top) / bounds.height * 100) + '%')
            }}>
            <ProductImage key={index} path={images[index]} name={name + ' · foto ' + (index + 1)} lazy={false} />
            <span aria-hidden="true">{zoom ? <ZoomOut size={20}/> : <ZoomIn size={20}/>}</span>
          </button>
          {images.length > 1 && <>
            <button type="button" className="sneaker-gallery-prev" aria-label="Foto anterior" onClick={() => show(index - 1)}><ChevronLeft size={23}/></button>
            <button type="button" className="sneaker-gallery-next" aria-label="Próxima foto" onClick={() => show(index + 1)}><ChevronRight size={23}/></button>
          </>}
        </div>
        <div className="sneaker-gallery-footer">
          <span role="status">Foto {index + 1} de {images.length}</span>
          {images.length > 1 && <div className="sneaker-gallery-rail">{images.map((path, i) =>
            <button key={path + i} type="button" aria-label={'Ir para a foto ' + (i + 1)} aria-current={i === index} onClick={() => show(i)}>
              <ProductImage path={path} name=""/>
            </button>)}</div>}
        </div>
      </div>
    </Modal>
  )
}

export default function SneakerProductHero({
  name, canonicalPath, category, description, images, sizes, colors, sizeTitle, price, oldPrice, inStock, tint, rating, favorites, related, modalities,
  onLikeChange, onAddToCart, onOpenCart, onBuyNow,
}: SneakerProductHeroProps) {
  const { acceptOrders, showFavorites, showShare } = useShop()
  const [selectedSize, setSelectedSize] = useState<ProductSize>()
  const [selectedColor, setSelectedColor] = useState<string>()
  const [viewer, setViewer] = useState<number>()
  const [feedback, setFeedback] = useState<'added' | 'unavailable' | 'favorite' | 'removed' | 'shared' | 'share-error'>()
  const timeout = useRef<ReturnType<typeof setTimeout>>(null)
  const sizesField = useRef<HTMLFieldSetElement>(null)
  const colorsField = useRef<HTMLFieldSetElement>(null)
  const option = sizes.find(size => size.label === selectedSize)
  const displayedPrice = option?.price ?? price
  const displayedRating = option?.rating ?? rating
  const available = inStock && sizes.some(size => size.stock !== 0)
  const selectedAvailable = available && option?.stock !== 0
  const color = colors.find(value => value === selectedColor)
  const needsColor = colors.length > 0 && !color
  const readyToBuy = selectedAvailable && Boolean(option) && !needsColor

  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current) }, [])

  function notify(kind: NonNullable<typeof feedback>) {
    if (timeout.current) clearTimeout(timeout.current)
    setFeedback(kind)
    if (kind !== 'added') timeout.current = setTimeout(() => setFeedback(undefined), 3400)
  }

  async function share() {
    const url = new URL(canonicalPath, window.location.origin).href
    try {
      if (navigator.share) await navigator.share({ title: name, url })
      else { await navigator.clipboard.writeText(url); notify('shared') }
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'AbortError') notify('share-error')
    }
  }

  function buyOnMobile() {
    if (option && readyToBuy) {
      if (!onBuyNow(option.label, color)) notify('unavailable')
      return
    }
    const field = option && selectedAvailable ? colorsField.current : sizesField.current
    const first = field?.querySelector<HTMLButtonElement>('button:not([disabled])')
    first?.focus({ preventScroll: true })
    field?.scrollIntoView({ block: 'center' })
  }

  return (
    <section className="sneaker-hero" style={{ '--sneaker-tint': tint } as CSSProperties} aria-labelledby="sneaker-title" data-reveal-group>
      <div className="sneaker-editorial" data-reveal="fade">
        <p className="eyebrow"><i/>{category}</p>
        <h1 id="sneaker-title">{name}</h1>
        <p className="sneaker-description">{description}</p>
        {modalities.length > 0 && <p className="sneaker-modalities">{modalities.join(' · ')}</p>}
        {images.length > 0 && <div className="sneaker-editorial-gallery">
          <div className="sneaker-thumbs" aria-label="Fotos do produto">
            {images.slice(0, 3).map((path, index) => (
              <button key={path + index} type="button" aria-label={'Ver foto ' + (index + 1)} onClick={() => setViewer(index)}>
                <ProductImage path={path} name=""/>
              </button>
            ))}
            {images.length > 3 && <button type="button" className="sneaker-more" aria-label={'Ver todas as ' + images.length + ' fotos'} onClick={() => setViewer(3)}>+{images.length - 3}</button>}
          </div>
          <button type="button" className="text-button" onClick={() => setViewer(0)}><Images size={17}/> {images.length === 1 ? 'Ver foto' : 'Ver galeria'}</button>
        </div>}
        {showShare && <button type="button" className="text-button sneaker-share" onClick={share}>{feedback === 'shared' ? <Check size={17}/> : <Share2 size={17}/>} {feedback === 'shared' ? 'Link copiado' : 'Compartilhar'}</button>}
      </div>
      <ProductStage image={images[0]} name={name} open={() => setViewer(0)}/>
      <aside className="sneaker-buy" aria-label="Comprar produto" data-reveal="rise">
        <div className="sneaker-price" aria-live="polite"><Price cents={displayedPrice}/>{oldPrice !== null && oldPrice > displayedPrice && <del>{brl(oldPrice)}</del>}</div>
        {displayedRating && displayedRating.count > 0 && (
          <p className="sneaker-rating"><Star size={15} aria-hidden="true"/> {displayedRating.average.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de 5 · {displayedRating.count} {displayedRating.count === 1 ? 'avaliação' : 'avaliações'}</p>
        )}
        <fieldset className="sneaker-sizes" ref={sizesField}>
          <legend>{sizeTitle}</legend>
          <div>
            {sizes.map(size => <button key={size.label} type="button" aria-label={'Tamanho ' + sizeText(size.label)}
              aria-pressed={selectedSize === size.label} disabled={!inStock || size.stock === 0}
              onClick={() => { setSelectedSize(size.label); setFeedback(undefined) }}>{sizeText(size.label)}</button>)}
          </div>
        </fieldset>
        {colors.length > 0 && <fieldset className="sneaker-sizes" ref={colorsField}>
          <legend>Cor</legend>
          <div>{colors.map(value => <button key={value} type="button" aria-pressed={color === value}
            disabled={!available} onClick={() => { setSelectedColor(value); setFeedback(undefined) }}>{value}</button>)}</div>
        </fieldset>}
        <p className="sneaker-stock" data-available={selectedAvailable} role="status">
          {available ? (option?.stock === undefined ? 'Disponível' : (option.stock === 0 ? 'Esgotado · ' : 'Disponível · ') + describeSize(option.label)) : 'Esgotado'}
        </p>
        <div className="sneaker-actions">
          {acceptOrders && <button type="button" disabled={!readyToBuy} className="button primary sneaker-buy-now"
            onClick={() => { if (option && readyToBuy && !onBuyNow(option.label, color)) notify('unavailable') }}>
            Comprar agora <ArrowRight size={17} aria-hidden="true"/>
          </button>}
          <button type="button" disabled={!readyToBuy} className={acceptOrders ? 'button secondary' : 'button primary'}
            onClick={() => { if (option && readyToBuy) notify(onAddToCart(option.label, color) ? 'added' : 'unavailable') }}>
            {feedback === 'added' ? <Check size={18}/> : <ShoppingBag size={18}/>}
            {feedback === 'added' ? 'Adicionado à sacola' : 'Adicionar à sacola'}
          </button>
          {showFavorites && <button type="button" className="button secondary sneaker-favorite" aria-label={favorites ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
            aria-pressed={favorites} data-burst={feedback === 'favorite'} onClick={() => { onLikeChange(); notify(favorites ? 'removed' : 'favorite') }}>
            <Heart size={20} fill={favorites ? 'currentColor' : 'none'}/>
            {feedback === 'favorite' && <span className="sneaker-hearts" aria-hidden="true">{[-56, -28, 0, 28, 56].map(angle =>
              <span key={angle} style={{ '--burst-angle': angle + 'deg' } as CSSProperties}><Heart size={12} fill="currentColor"/></span>
            )}</span>}
          </button>}
        </div>
        <div className="sneaker-feedback" role="status">
          {feedback === 'added' && option && <div className="sneaker-toast"><span>{describeVariant({ size: option.label, color })} na sua sacola.</span><button type="button" className="text-button" onClick={onOpenCart}>Ver sacola</button></div>}
          {feedback === 'unavailable' && <p className="error">Confira a quantidade na sua sacola.</p>}
          {feedback === 'favorite' && <p>Salvo nos favoritos.</p>}
          {feedback === 'removed' && <p>Removido dos favoritos.</p>}
          {feedback === 'share-error' && <p>Copie o endereço da página para compartilhar.</p>}
        </div>
        {related.length > 0 && <div className="sneaker-related">
          <p>Outros modelos</p>
          <div>{related.map(model => <Link key={model.id} to={productPath(model)} aria-label={'Ver ' + model.name} title={model.name}>
            <ProductImage path={model.image} name=""/>
          </Link>)}</div>
        </div>}
      </aside>
      {acceptOrders && available && <div className="shop-fixed-cta">
        <button type="button" className="button primary full" onClick={buyOnMobile}><ShoppingBag size={18} aria-hidden="true"/>
          {readyToBuy ? 'Comprar agora' : option && selectedAvailable ? 'Escolher cor' : 'Escolher ' + (sizeTitle === 'Tamanho' ? 'tamanho' : 'numeração')}</button>
      </div>}
      {viewer !== undefined && images[viewer] && <Gallery images={images} name={name} initial={viewer} close={() => setViewer(undefined)}/>}
    </section>
  )
}



