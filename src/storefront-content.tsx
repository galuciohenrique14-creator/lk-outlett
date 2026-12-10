import { useEffect, useRef, useState } from 'react'
import AutoScroll from 'embla-carousel-auto-scroll'
import useEmblaCarousel from 'embla-carousel-react'
import { Camera, ChevronLeft, ChevronRight, ExternalLink, Pause, Play } from 'lucide-react'
import { Link } from 'react-router'
import { instagramHandle, instagramProfile, useShop } from './shop'
import { FAQ } from './shop-pages'
import type { StorefrontBrand } from './shop'
import './storefront-content.css'

function BrandMark({ brand, copy }: { brand: StorefrontBrand; copy: boolean }) {
  const [failed, setFailed] = useState('')
  return <Link className="brand-mark" to={'/?marca=' + brand.id + '#colecao'} aria-label={'Ver produtos ' + brand.name} tabIndex={copy ? -1 : undefined}>
    {brand.image && failed !== brand.image
      ? <img src={brand.image} alt={brand.name} loading="lazy" decoding="async" onError={() => setFailed(brand.image)}/>
      : <span>{brand.name}</span>}
  </Link>
}

function BrandRail({ brands, title, motionEnabled }: { brands: StorefrontBrand[]; title: string; motionEnabled: boolean }) {
  const looping = brands.length > 1
  const track = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [autoScroll] = useState(() => AutoScroll({ speed: 2.6, startDelay: 240, playOnInit: false, stopOnFocusIn: false }))
  const [viewport, carousel] = useEmblaCarousel({ loop: looping, align: 'start', duration: 22, active: looping }, [autoScroll])
  const copies = looping ? Math.ceil(8 / brands.length) : 1

  useEffect(() => {
    const node = track.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  const rotating = looping && motionEnabled && playing && visible && pageVisible && !hovered && !focused && !dragging

  useEffect(() => {
    if (!carousel) return
    const startDrag = () => setDragging(true)
    const endDrag = () => setDragging(false)
    const sync = () => {
      if (rotating) autoScroll.play()
      else autoScroll.stop()
    }
    sync()
    carousel.on('reInit', sync).on('pointerDown', startDrag).on('pointerUp', endDrag)
    return () => {
      carousel.off('reInit', sync).off('pointerDown', startDrag).off('pointerUp', endDrag)
    }
  }, [autoScroll, carousel, rotating])

  function step(direction: -1 | 1) {
    autoScroll.stop()
    if (direction === 1) carousel?.scrollNext(!motionEnabled)
    else carousel?.scrollPrev(!motionEnabled)
    if (rotating) autoScroll.play(650)
  }

  return <section className="brand-band" id="marcas" aria-labelledby="brand-band-title" tabIndex={-1}>
    <div className="page-width brand-band-inner">
      <div className="brand-band-header">
        <h2 id="brand-band-title" data-reveal="fade">{title || 'Marcas'}</h2>
        {looping && motionEnabled && <button type="button" className="brand-play" onClick={() => setPlaying(value => !value)}
          aria-label={playing ? 'Pausar carrossel de marcas' : 'Reproduzir carrossel de marcas'}>
          {playing ? <Pause size={17} aria-hidden="true"/> : <Play size={17} aria-hidden="true"/>}
        </button>}
      </div>
      <div ref={track} className="brand-band-row" data-loop={looping}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onTouchCancel={() => setDragging(false)}
        onFocus={event => setFocused(event.target.matches('.brand-mark:focus-visible'))}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
        {looping && <button type="button" className="brand-step" aria-label="Marcas anteriores" onClick={() => step(-1)}>
          <ChevronLeft size={20} aria-hidden="true"/>
        </button>}
        <div ref={viewport} className="brand-viewport" onDragStart={event => event.preventDefault()}>
          <ul className="brand-track">
            {Array.from({ length: copies }, (_, copy) => brands.map(brand => <li key={brand.id + ':' + copy} aria-hidden={copy > 0 || undefined}>
              <BrandMark brand={brand} copy={copy > 0}/>
            </li>))}
          </ul>
        </div>
        {looping && <button type="button" className="brand-step" aria-label="Próximas marcas" onClick={() => step(1)}>
          <ChevronRight size={20} aria-hidden="true"/>
        </button>}
      </div>
    </div>
  </section>
}

export function StorefrontContent({ whatsappReady, motionEnabled }: { whatsappReady: boolean; motionEnabled: boolean }) {
  const shop = useShop()
  const brands = shop.storefrontBrands.filter(brand => brand.visible)
  const profile = instagramProfile(shop.footerInstagram)
  return <>
    {shop.showBrands && brands.length > 0 && <BrandRail brands={brands} title={shop.brandSectionTitle} motionEnabled={motionEnabled}/>}
    <FAQ whatsappReady={whatsappReady}/>
    {shop.showInstagram && profile && <section className="instagram-band" id="instagram" aria-label="Instagram da loja" tabIndex={-1}>
      <div className="page-width instagram-band-inner" data-reveal="rise">
        <h2><a href={profile} target="_blank" rel="noopener noreferrer"><Camera size={26} aria-hidden="true"/> @{instagramHandle(shop.footerInstagram)}</a></h2>
        {shop.instagramText.trim() && <p>{shop.instagramText}</p>}
        {shop.instagramButton.trim() && <a className="button secondary instagram-button" href={profile} target="_blank" rel="noopener noreferrer">
          {shop.instagramButton}<ExternalLink size={15} aria-hidden="true"/>
        </a>}
      </div>
    </section>}
  </>
}
