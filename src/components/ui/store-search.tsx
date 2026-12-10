import { useEffect, useRef, useState } from 'react'
import { Eye, Search, ShoppingBag } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { brl, catalogLink, departmentLabel, normalize, productColors, productPath, productSizes, sizeText } from '@/store'
import type { ProductSize, StoreProduct } from '@/store'
import { Modal, ProductImage } from '@/ui'
import { useShop } from '@/shop'

export function matchesProduct(product: StoreProduct, query: string, brand?: string) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean)
  const text = normalize([product.name, departmentLabel(product.kind), product.category, product.description, brand, ...product.tags, ...product.modalities].join(' '))
  return words.every(word => text.includes(word))
}

export function StoreSearch({ products, close }: { products: StoreProduct[]; close: () => void }) {
  const { storefrontBrands } = useShop()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const filtered = query.trim() ? products.filter(item => matchesProduct(item, query, storefrontBrands.find(brand => brand.visible && brand.id === item.brand_id)?.name))
    : products.filter(item => item.kind === 'clothing')
  const results = filtered.slice(0, 6)
  const catalog = query.trim() ? '/?q=' + encodeURIComponent(query.trim()) + '#colecao' : catalogLink

  useEffect(() => { input.current?.focus() }, [])

  return <Modal title="Buscar na loja" close={close} className="search-dialog">
    <form className="shop-search-form" onSubmit={event => { event.preventDefault(); close(); navigate(catalog) }}>
      <label className="input-icon"><Search size={20}/><input ref={input} type="search" value={query}
        onChange={event => setQuery(event.target.value)} autoComplete="off" aria-label="Buscar no catálogo"
        placeholder="Nome, categoria ou marca" /></label>
      <button className="button primary" type="submit">Buscar</button>
    </form>
    <div className="shop-search-results">
      <p className="shop-search-count" aria-live="polite">{query.trim() ? filtered.length + (filtered.length === 1 ? ' resultado' : ' resultados') : 'Produtos em destaque'}</p>
      {results.length > 0 ? <ul>{results.map(product => <li key={product.id}>
        <Link to={productPath(product)} onClick={close}>
          <ProductImage path={product.images[0]} name=""/><span>{product.name}</span><strong>{brl(product.price)}</strong>
        </Link>
      </li>)}</ul> : <p className="shop-search-none">Nenhum produto encontrado. Tente outro termo.</p>}
    </div>
  </Modal>
}

export function QuickViewButton({ product, open }: { product: StoreProduct; open: () => void }) {
  return <button type="button" className="card-quick-button" aria-label={'Ver rapidamente ' + product.name} onClick={open}><Eye size={17}/><span>Visualizar</span></button>
}

export function QuickView({ product, close, add, openCart }: {
  product: StoreProduct; close: () => void; add: (size: ProductSize, color?: string) => boolean; openCart: () => void;
}) {
  const [size, setSize] = useState<ProductSize>()
  const [selectedColor, setColor] = useState<string>()
  const colors = productColors(product)
  const color = colors.find(option => option === selectedColor)
  const [notice, setNotice] = useState('')
  return <Modal title="Visualização rápida" close={close} className="quick-dialog">
    <div className="quick-grid">
      <div className="quick-media"><ProductImage path={product.images[0]} name={product.name} lazy={false}/></div>
      <div className="quick-info">
        <p className="eyebrow"><i/>{product.category}</p>
        <h2>{product.name}</h2>
        <div className="price"><strong>{brl(product.price)}</strong>{product.old_price && <del>{brl(product.old_price)}</del>}</div>
        {product.in_stock ? <fieldset className="sneaker-sizes quick-sizes">
          <legend>{product.kind === 'clothing' ? 'Tamanho' : 'Numeração (BR)'}</legend>
          <div>{productSizes(product).map(option => <button type="button" key={option} aria-label={'Tamanho ' + sizeText(option)}
            aria-pressed={option === size} onClick={() => { setSize(option); setNotice('') }}>{sizeText(option)}</button>)}</div>
        </fieldset> : <p className="inline-note">Produto esgotado.</p>}
        {product.in_stock && colors.length > 0 && <fieldset className="sneaker-sizes quick-sizes">
          <legend>Cor</legend>
          <div>{colors.map(option => <button key={option} type="button" aria-pressed={option === color}
            onClick={() => { setColor(option); setNotice('') }}>{option}</button>)}</div>
        </fieldset>}
        <button className="button primary full" disabled={!size || !product.in_stock || (colors.length > 0 && !color)} onClick={() => {
          if (!size) return
          if (add(size, color)) { close(); openCart() }
          else setNotice('Confira a quantidade na sua sacola.')
        }}><ShoppingBag size={18}/> Adicionar à sacola</button>
        {notice && <p className="error" role="status">{notice}</p>}
        <Link to={productPath(product)} className="text-button" onClick={close}>Ver produto e galeria</Link>
      </div>
    </div>
  </Modal>
}

