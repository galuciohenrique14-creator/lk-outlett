import { lazy, Suspense } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import type { Line, ProductSize, StoreProduct } from './store'
import { brl, departmentLink, departments, describeSize, lineKey, normalize, productSizes, sizeText } from './store'
import { Empty, ProductImage } from './ui'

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
  if (!product) return <main className="page-width inner-page">{loading ? <p role="status">Carregando produto...</p> : <Empty title="Produto indisponível" detail="Veja os modelos disponíveis na coleção." />}</main>
  const name = normalize(product.name)
  const tint = palette.find(tone => tone.words.test(name))?.color ?? '#b7b391'
  const addSelected = (size: ProductSize) => add({ id: product.id, size, quantity: 1 })
  const department = departments.find(item => item.kind === product.kind) ?? departments[1]

  return <main className="page-width inner-page sneaker-page">
    <nav className="breadcrumb" aria-label="Localização"><Link to={departmentLink(department.slug)}>{department.label}</Link><span>/</span><span>{product.name}</span></nav>
    <Suspense fallback={<p role="status">Carregando produto...</p>}>
      <SneakerProductHero name={product.name} category={product.category} description={product.description} images={product.images}
        sizes={productSizes(product).map(label => ({ label }))} sizeTitle={product.kind === 'clothing' ? 'Tamanho' : 'Numeração (BR)'} price={product.price} oldPrice={product.old_price}
        inStock={product.in_stock} tint={tint} favorites={favorite} modalities={product.modalities}
        related={related.map(model => ({ id: model.id, name: model.name, image: model.images[0] }))}
        onLikeChange={toggle} onAddToCart={addSelected} onOpenCart={openCart} onBuyNow={size => {
          if (!addSelected(size)) return false
          void navigate('/carrinho')
          return true
        }}/>
    </Suspense>
  </main>
}
type RowsProps = { products: StoreProduct[]; lines: Line[]; update: (line: Line, quantity: number) => void; changeSize?: (line: Line, size: ProductSize) => void }

export function CartRows({ products, lines, update, changeSize }: RowsProps) {
  return <div className="cart-lines">{lines.map(line => {
    const product = products.find(p => p.id === line.id)
    const sizes = product ? productSizes(product) : []
    const selected = sizes.indexOf(line.size)
    const available = Boolean(product?.in_stock) && selected >= 0
    const sizeTitle = product?.kind === 'clothing' ? 'Tamanho' : 'Numeração'
    return <article className="cart-line" key={lineKey(line)}>
      <div className="mini-photo"><ProductImage path={product?.images[0]} name={product?.name ?? 'Produto indisponível'} /></div>
      <div className="cart-item">
        <strong>{product?.name ?? 'Produto indisponível'}</strong>
        {changeSize && product && sizes.length ? <label className="inline-size">{sizeTitle} <select aria-label={sizeTitle + ' de ' + product.name} value={selected}
          onChange={e => changeSize(line, sizes[Number(e.target.value)])}>
          {selected < 0 && <option value={-1} disabled>{sizeText(line.size)} (indisponível)</option>}
          {sizes.map((size, index) => <option key={size} value={index}>{sizeText(size)}</option>)}
        </select></label> : <span>{describeSize(line.size)}</span>}
        {!product || !available ? <span className="error">{product?.in_stock && changeSize ? 'Escolha um tamanho disponível ou remova o item.' : 'Remova o item indisponível.'}</span> : <span>{brl(product.price)} por unidade</span>}
        <div className="quantity"><button type="button" aria-label="Diminuir quantidade" onClick={() => update(line, line.quantity - 1)}><Minus size={15}/></button><span>{line.quantity}</span><button type="button" aria-label="Aumentar quantidade" disabled={!available || line.quantity >= 20} onClick={() => update(line, line.quantity + 1)}><Plus size={15}/></button></div>
      </div>
      <div className="cart-line-total">{product && <strong>{brl(product.price * line.quantity)}</strong>}<button type="button" className="text-button" aria-label={'Remover ' + (product?.name ?? 'produto')} onClick={() => update(line, 0)}>Remover</button></div>
    </article>
  })}</div>
}



