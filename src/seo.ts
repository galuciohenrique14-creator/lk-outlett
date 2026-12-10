import { useLayoutEffect } from 'react'
import { matchPath, useLocation } from 'react-router'
import { brandName, useShop } from './shop'
import { clothingLines, departments, productPath } from './store'
import type { StoreProduct } from './store'

import metadata from './seo-pages.json'

const { siteOrigin, homeDescription } = metadata
const pages: Record<string, { title: string; description: string; private?: boolean }> = metadata.pages

function conciseDescription(value: string) {
  const plain = value.replace(/\s+/g, ' ').trim()
  return plain.length <= 155 ? plain : plain.slice(0, 154).replace(/\s+\S*$/, '') + '…'
}

export function StoreSEO({ products, loading }: { products: StoreProduct[]; loading: boolean }) {
  const shop = useShop()
  const { pathname, search } = useLocation()
  const path = pathname.replace(/\/$/, '') || '/'
  const params = new URLSearchParams(search)
  const legacyDepartment = path === '/' ? departments.find(item => item.slug === params.get('setor')) : undefined
  const section = legacyDepartment ? '/' + legacyDepartment.slug : path
  const match = matchPath('/produto/:id/:slug?', path)
  const product = match && products.find(item => item.id === match.params.id)
  const card = Object.hasOwn(pages, section) ? pages[section] : undefined
  let title = 'Página não encontrada'
  let description = 'Este endereço mudou ou está indisponível. Explore o catálogo da LK OUTLET.'
  let canonical = ''
  if (product) {
    title = products.some(item => item.id !== product.id && item.name === product.name) ? product.name + ' · ' + product.id : product.name
    description = conciseDescription(product.description) || 'Confira fotos, preço e tamanhos de ' + product.name + ' na LK OUTLET.'
    canonical = productPath(product)
  } else if (match) {
    title = loading ? 'Carregando produto' : 'Produto indisponível'
  } else if (card) {
    const line = section === '/roupas' ? clothingLines.find(item => item.slug === params.get('linha')) : undefined
    title = line?.label ?? card.title
    description = card.description
    canonical = card.private ? '' : section
  } else if (path === '/') {
    title = shop.siteSubtitle.trim() || 'Moda casual em Breves'
    description = homeDescription
    canonical = path
  } else if (path.startsWith('/l/')) {
    title = 'Link da loja'
  }

  useLayoutEffect(() => {
    document.title = title + ' | ' + brandName(shop)
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    const robots = document.querySelector('meta[name="robots"]')
    const current = document.querySelector('link[rel="canonical"]')
    if (canonical) {
      robots?.remove()
      const link = current ?? document.createElement('link')
      link.setAttribute('rel', 'canonical')
      link.setAttribute('href', siteOrigin + canonical)
      if (!current) document.head.append(link)
    } else {
      current?.remove()
      const meta = robots ?? document.createElement('meta')
      meta.setAttribute('name', 'robots')
      meta.setAttribute('content', 'noindex, follow')
      if (!robots) document.head.append(meta)
    }
  }, [title, description, canonical, shop.brandFirst, shop.brandLast])
  return null
}
