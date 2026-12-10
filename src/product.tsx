import { lazy, Suspense } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { Line, ProductSize, StoreProduct } from './store'
import { brl, departmentLink, departments, describeSize, lineAvailable, lineKey, normalize, productColors, productPath, productSizes, sizeText } from './store'
import { ProductImage } from './ui'
import { Breadcrumbs, NotFound } from './shop-pages'

const SneakerProductHero = lazy(() => import('@/components/ui/sneaker-product-hero'))

const palette = [
  { color: '#c4d44a', words: /lima|verde|amarela/ },
  { color: '#d07760', words: /coral|laranja|vermelha|rosa/ },
  { color: '#7486b5', words: /azul|turquesa|lilas|lavanda/ },
  { color: '#a69272', words: /dourada|bronze|nude|preta/ },
]

export function ProductDetail({ product, related, favorite, toggle, add, openCart, loading }: {
  product?: StoreProduct; related: StoreProduct[]; favorite: boolean; toggle: () => void;
  add: (line: Line) => boolean; openCart: () => void; loading: boolean;
}) {
  const navigate = useNavigate()
  if (!product) return loading ? <main className="page-width inner-page"><p role="status">Carregando produto...</p></main> : <NotFound product/>
  const name = normalize(product.name)
  const tint = palette.find(tone => tone.words.test(name))?.color ?? '#b7b391'
  const addSelected = (size: ProductSize, color?: string) => add({ id: product.id, size, color, quantity: 1 })
  const department = departments.find(item => item.kind === product.kind) ?? departments[1]

  return <main className="page-width inner-page sneaker-page">
    <Breadcrumbs items={[{ label: department.label, to: departmentLink(department.slug) }, { label: product.name }]}/>
    <Suspense fallback={<p role="status">Carregando produto...</p>}>
      <SneakerProductHero name={product.name} canonicalPath={productPath(product)} category={product.category} description={product.description} images={product.images}
        sizes={productSizes(product).map(label => ({ label }))} sizeTitle={product.kind === 'clothing' ? 'Tamanho' : 'Numeração (BR)'}
        colors={productColors(product)} price={product.price} oldPrice={product.old_price}
        inStock={product.in_stock} tint={tint} favorites={favorite} modalities={product.modalities}
        related={related.map(model => ({ id: model.id, name: model.name, image: model.images[0] }))}
        onLikeChange={toggle} onAddToCart={addSelected} onOpenCart={openCart} onBuyNow={(size, color) => {
          if (!addSelected(size, color)) return false
          void navigate('/carrinho')
          return true
        }}/>
    </Suspense>
  </main>
}
type RowsProps = { products: StoreProduct[]; lines: Line[]; update: (line: Line, quantity: number) => void; changeVariant?: (line: Line, variant: Pick<Line, 'size' | 'color'>) => void }

export function CartRows({ products, lines, update, changeVariant }: RowsProps) {
  return <div className="cart-lines">{lines.map(line => {
    const product = products.find(p => p.id === line.id)
    const sizes = product ? productSizes(product) : []
    const colors = product ? productColors(product) : []
    const selected = sizes.indexOf(line.size)
    const color = line.color ?? ''
    const available = product && lineAvailable(product, line)
    const sizeTitle = product?.kind === 'clothing' ? 'Tamanho' : 'Numeração'
    return <article className="cart-line" key={lineKey(line)}>
      <div className="mini-photo"><ProductImage path={product?.images[0]} name={product?.name ?? 'Produto indisponível'} /></div>
      <div className="cart-item">
        <strong>{product?.name ?? 'Produto indisponível'}</strong>
        {changeVariant && product && sizes.length ? <label className="inline-size">{sizeTitle} <select aria-label={sizeTitle + ' de ' + product.name} value={selected}
          onChange={e => changeVariant(line, { size: sizes[Number(e.target.value)], color: line.color })}>
          {selected < 0 && <option value={-1} disabled>{sizeText(line.size)} (indisponível)</option>}
          {sizes.map((size, index) => <option key={size} value={index}>{sizeText(size)}</option>)}
        </select></label> : <span>{describeSize(line.size)}</span>}
        {changeVariant && product && (colors.length > 0 || color) ? <label className="inline-size">Cor <select aria-label={'Cor de ' + product.name} value={color}
          onChange={e => changeVariant(line, { size: line.size, color: e.target.value || undefined })}>
          {!colors.includes(color) && <option value={color} disabled>{color ? color + ' (indisponível)' : 'Escolha uma cor'}</option>}
          {colors.map(option => <option key={option} value={option}>{option}</option>)}
          {!colors.length && <option value="">Sem opção de cor</option>}
        </select></label> : color && <span>Cor {color}</span>}
        {!product || !available ? <span className="error">{product?.in_stock ? 'Confira o tamanho e a cor na sacola.' : 'Remova o item indisponível.'}</span> : <span>{brl(product.price)} por unidade</span>}
        <div className="quantity"><button type="button" aria-label="Diminuir quantidade" onClick={() => update(line, line.quantity - 1)}><Minus size={15}/></button><span>{line.quantity}</span><button type="button" aria-label="Aumentar quantidade" disabled={!available || line.quantity >= 20} onClick={() => update(line, line.quantity + 1)}><Plus size={15}/></button></div>
      </div>
      <div className="cart-line-total">{product && <strong>{brl(product.price * line.quantity)}</strong>}<button type="button" className="text-button" aria-label={'Remover ' + (product?.name ?? 'produto')} onClick={() => update(line, 0)}>Remover</button></div>
    </article>
  })}</div>
}



