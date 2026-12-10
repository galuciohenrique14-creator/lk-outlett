import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { instagramHandle, instagramProfile, useShop } from './shop'
import { FAQ } from './shop-pages'
import type { StorefrontBrand } from './shop'
import './storefront-content.css'

function BrandMark({ brand }: { brand: StorefrontBrand }) {
  const [failed, setFailed] = useState('')
  return <Link className="brand-mark" to={'/?marca=' + brand.id + '#colecao'} aria-label={'Ver produtos ' + brand.name}>
    {brand.image && failed !== brand.image
      ? <img src={brand.image} alt={brand.name} loading="lazy" decoding="async" onError={() => setFailed(brand.image)}/>
      : <span>{brand.name}</span>}
  </Link>
}

function BrandRail({ brands, title }: { brands: StorefrontBrand[]; title: string }) {
  const rail = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ previous: false, next: false })

  function updateArrows() {
    const row = rail.current
    if (!row) return
    const previous = row.scrollLeft > 2
    const next = row.scrollLeft + row.clientWidth < row.scrollWidth - 2
    setEdges(current => current.previous === previous && current.next === next ? current : { previous, next })
  }

  useEffect(() => {
    const node = rail.current
    if (!node) return
    updateArrows()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateArrows)
      return () => window.removeEventListener('resize', updateArrows)
    }
    const changes = new ResizeObserver(updateArrows)
    changes.observe(node)
    return () => changes.disconnect()
  }, [brands.length])

  function step(direction: -1 | 1) {
    const row = rail.current
    if (!row) return
    const max = row.scrollWidth - row.clientWidth
    const trackCenter = row.getBoundingClientRect().left + row.clientWidth / 2
    const offsets = [0, max, ...Array.from(row.children, item => {
      const bounds = item.getBoundingClientRect()
      return Math.min(max, Math.max(0, row.scrollLeft + bounds.left + bounds.width / 2 - trackCenter))
    })].sort((a, b) => direction * (a - b))
    const next = offsets.find(offset => (offset - row.scrollLeft) * direction > 2)
    if (next !== undefined) row.scrollTo({ left: next })
  }

  const canScroll = edges.previous || edges.next
  return <section className="brand-band" id="marcas" aria-labelledby="brand-band-title" tabIndex={-1}>
    <div className="page-width brand-band-inner">
      <h2 id="brand-band-title" data-reveal="fade">{title || 'Marcas'}</h2>
      <div className="brand-band-row">
        <button type="button" className="brand-step" aria-label="Marcas anteriores" onClick={() => step(-1)}
          hidden={!canScroll} disabled={!edges.previous}><ChevronLeft size={20} aria-hidden="true"/></button>
        <ul ref={rail} className="brand-track" onScroll={updateArrows}>
          {brands.map(brand => <li key={brand.id}><BrandMark brand={brand}/></li>)}
        </ul>
        <button type="button" className="brand-step" aria-label="Próximas marcas" onClick={() => step(1)}
          hidden={!canScroll} disabled={!edges.next}><ChevronRight size={20} aria-hidden="true"/></button>
      </div>
    </div>
  </section>
}

export function StorefrontContent({ whatsappReady }: { whatsappReady: boolean }) {
  const shop = useShop()
  const brands = shop.storefrontBrands.filter(brand => brand.visible)
  const profile = instagramProfile(shop.footerInstagram)
  return <>
    {shop.showBrands && brands.length > 0 && <BrandRail brands={brands} title={shop.brandSectionTitle}/>}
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
