import { useEffect } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronRight, MessageCircle, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { brandName, instagramProfile, useShop } from './shop'
import { brl, catalogLink, departmentLink, orderNumber, productPath, storePhoneLink } from './store'
import type { Receipt, StoreProduct } from './store'
import { ProductImage } from './ui'

type Crumb = { label: string; to?: string }

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return <nav className="breadcrumb shop-breadcrumb" aria-label="Caminho de navegação"><ol>
    {[{ label: 'Início', to: '/' }, ...items].map((item, index) =>
      <li key={index}>{index > 0 && <ChevronRight size={13} aria-hidden="true"/>}
        {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
      </li>)}
  </ol></nav>
}

export function NotFound({ product = false }: { product?: boolean }) {
  return <main className="page-width inner-page new-shop-page">
    <Breadcrumbs items={[{ label: product ? 'Produto indisponível' : 'Página não encontrada' }]}/>
    <div className="shop-status-card">
      <p className="shop-status-code" aria-hidden="true">404</p>
      <h1>{product ? 'Produto indisponível' : 'Página não encontrada'}</h1>
      <p>{product ? 'Esse produto pode ter saído da vitrine. Confira os modelos disponíveis.' : 'Este endereço pode ter mudado. Escolha uma coleção para continuar.'}</p>
      <div className="shop-page-actions"><Link to={catalogLink} className="button primary">Explorar catálogo <ArrowRight size={17}/></Link>
        <Link to="/faq" className="button secondary">Tirar dúvidas</Link></div>
    </div>
  </main>
}

const occasions = [
  { title: 'Para o dia a dia', description: 'Polos e camisetas para combinar com suas peças favoritas.', label: 'Explorar roupas', to: departmentLink('roupas'), matches: (product: StoreProduct) => product.kind === 'clothing' },
  { title: 'Para jogar na quadra', description: 'Chuteiras de futsal para quem joga em piso de quadra.', label: 'Ver chuteiras de futsal', to: '/calcados?tipo=Futsal#colecao', matches: (product: StoreProduct) => product.modalities.includes('Futsal') },
  { title: 'Para o society', description: 'Modelos para quem joga no gramado sintético.', label: 'Ver chuteiras society', to: '/calcados?tipo=Society#colecao', matches: (product: StoreProduct) => product.modalities.includes('Society') },
  { title: 'Para o próximo jogo', description: 'Confira os modelos de chuteira e encontre a sua numeração.', label: 'Explorar calçados', to: departmentLink('calcados'), matches: (product: StoreProduct) => product.kind === 'footwear' },
  { title: 'Para presentear', description: 'Encontre uma peça que combine com o estilo de quem vai receber.', label: 'Ver o catálogo', to: '/colecao', matches: (product: StoreProduct) => product.featured },
]

export function Cases({ products, standalone = false }: { products: StoreProduct[]; standalone?: boolean }) {
  const shop = useShop()
  const Heading = standalone ? 'h1' : 'h2'
  const CardHeading = standalone ? 'h2' : 'h3'
  const cards: (typeof occasions[number] & { product: StoreProduct })[] = []
  for (const entry of occasions) {
    if (cards.length === 3) break
    const product = products.find(item => item.in_stock && item.images[0] && entry.matches(item)
      && !cards.some(card => card.product.id === item.id))
    if (product) cards.push({ ...entry, product })
  }
  if (!standalone && (!cards.length || !shop.showCases)) return null
  return <section id="cases" className={'shop-editorial page-width' + (standalone ? ' shop-editorial-standalone' : '')}
    tabIndex={-1} aria-labelledby="cases-heading">
    {standalone && <Breadcrumbs items={[{ label: 'Cases' }]}/>}
    <div className="shop-editorial-heading" data-reveal="rise">
      <Heading id="cases-heading">{shop.caseTitle || 'Escolhas para cada ocasião'}</Heading>
      <p>Veja exemplos de como escolher peças do catálogo pelo seu estilo ou tipo de jogo.</p>
    </div>
    {cards.length ? <div className="shop-case-grid" data-reveal-group>{cards.map(({ title, description, label, to, product }) =>
      <article className="shop-case" key={title} data-reveal="rise">
        <Link className="shop-case-image" to={productPath(product)} aria-label={'Ver ' + product.name}>
          <ProductImage path={product.images[0]} name={product.name}/>
        </Link>
        <div className="shop-case-copy"><CardHeading>{title}</CardHeading><p>{description}</p>
          <Link className="text-button" to={to}>{label}<ArrowRight size={16} aria-hidden="true"/></Link>
        </div>
      </article>)}</div> : <Link className="button primary" to={catalogLink}>Explorar catálogo</Link>}
  </section>
}

export function FAQ({ standalone = false, whatsappReady }: { standalone?: boolean; whatsappReady: boolean }) {
  const shop = useShop()
  const Heading = standalone ? 'h1' : 'h2'
  return <section id="faq" className={'shop-editorial page-width' + (standalone ? ' shop-editorial-standalone' : '')}
    tabIndex={-1} aria-labelledby="faq-heading">
    {standalone && <Breadcrumbs items={[{ label: 'Perguntas frequentes' }]}/>}
    <div className="shop-editorial-heading" data-reveal="rise"><Heading id="faq-heading">{shop.faqTitle || 'Perguntas frequentes'}</Heading></div>
    <div className="shop-faq" data-reveal="rise">{shop.faq.map(({ question, answer }, index) =>
      <details key={index} name="perguntas-frequentes">
        <summary>{question}<ChevronDown size={20} aria-hidden="true"/></summary>
        <p>{answer}</p>
      </details>)}</div>
    {whatsappReady && <a className="button secondary shop-help" href="/api/store?contact=whatsapp" target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true"/> Falar com a loja</a>}
  </section>
}

export function Privacy({ whatsappReady, openPreferences }: { whatsappReady: boolean; openPreferences: () => void }) {
  const shop = useShop()
  const instagram = instagramProfile(shop.footerInstagram)
  return <main className="page-width inner-page new-shop-page privacy-page">
    <Breadcrumbs items={[{ label: 'Política de Privacidade' }]}/>
    <div className="shop-editorial-heading"><h1>Política de Privacidade</h1><p>Como a {brandName(shop)} usa os dados da loja e do pedido.</p></div>
    <div className="shop-policy">
      <section><h2>Dados do pedido</h2><p>O checkout solicita nome, telefone, endereço, itens escolhidos e preferência de pagamento para registrar seu pedido e combinar a entrega. A loja recebe esses dados quando você registra o pedido. Se você continuar pelo WhatsApp, a mensagem pronta inclui nome, endereço, itens, links e forma escolhida. Os dados do cartão não são solicitados neste site.</p></section>
      <section><h2>Como os dados são usados</h2><p>A loja usa os dados para atender, confirmar e acompanhar pedidos, organizar a entrega, tratar solicitações de troca ou devolução e cumprir obrigações legais aplicáveis. O histórico do pedido fica disponível ao atendimento pelo tempo necessário para essas finalidades.</p></section>
      <section><h2>Serviços utilizados</h2><p>A Vercel hospeda o site e o Supabase armazena o catálogo e os pedidos. Ao continuar pelo WhatsApp, a conversa está sujeita também à política do serviço. Informações de entrega podem ser compartilhadas quando necessário para entregar o pedido.</p></section>
      <section><h2>Cookies e preferências</h2><p>O navegador armazena sua sacola, seus favoritos, o tema e suas preferências. Os cookies opcionais do Google Analytics, quando a medição estiver configurada, só são usados com sua autorização. A medição registra a navegação em páginas públicas. Dados dos formulários, links de WhatsApp e informações de pedidos ficam fora da medição.</p>
        <button type="button" className="button secondary" onClick={openPreferences}><ShieldCheck size={17} aria-hidden="true"/> Preferências de cookies</button></section>
      <section><h2>Seus dados e seu atendimento</h2><p>Você pode pedir informações sobre o tratamento, acesso, correção ou exclusão dos seus dados, quando aplicável. Também pode mudar a escolha de cookies a qualquer momento.</p>
        {whatsappReady ? <a className="text-button" href="/api/store?contact=whatsapp" target="_blank" rel="noreferrer">Falar com a loja pelo WhatsApp</a>
          : instagram ? <a className="text-button" href={instagram} target="_blank" rel="noreferrer">Falar com a loja pelo Instagram</a>
          : shop.footerLocation && <address>{shop.footerLocation}</address>}</section>
    </div>
  </main>
}

export type OrderConfirmation = { receipt: Receipt; whatsappLink: string; autoOpen: boolean }

export function Thanks({ order, stopAutoOpen, whatsappReady }: { order: OrderConfirmation | null; stopAutoOpen: () => void; whatsappReady: boolean }) {
  const receipt = order?.receipt
  const whatsapp = order?.whatsappLink || (receipt && whatsappReady ? storePhoneLink(receipt, window.location.origin) : '')
  const autoOpen = order?.autoOpen
  useEffect(() => {
    if (!autoOpen || !whatsapp) return
    const frame = requestAnimationFrame(() => {
      stopAutoOpen()
      window.location.assign(whatsapp)
    })
    return () => cancelAnimationFrame(frame)
  }, [autoOpen, stopAutoOpen, whatsapp])

  return <main className="page-width inner-page new-shop-page">
    <Breadcrumbs items={[{ label: 'Sacola', to: '/carrinho' }, { label: 'Confirmação do pedido' }]}/>
    <div className="shop-status-card checkout-success">
      {receipt ? <>
        <span className="success-check"><Check size={29} aria-hidden="true"/></span>
        <h1>{receipt.demo ? 'Pedido de teste registrado' : 'Obrigado pelo seu pedido!'}</h1>
        <dl className="shop-receipt"><div><dt>Pedido</dt><dd>{orderNumber(receipt.id)}</dd></div>
          <div><dt>Total dos produtos</dt><dd>{brl(receipt.total)}</dd></div>
          {receipt.payment && <div><dt>Pagamento escolhido</dt><dd>{receipt.payment}</dd></div>}
        </dl>
        <p>{whatsapp ? 'Envie a mensagem no WhatsApp. A loja confirma o pedido, a entrega e o pagamento por lá.'
          : receipt.demo ? 'O registro está disponível no painel da prévia.' : 'A loja entrará em contato para confirmar seu pedido.'}</p>
        <div className="shop-page-actions">{whatsapp && <a className="button primary" href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true"/> Abrir WhatsApp</a>}
          <Link to={catalogLink} className={whatsapp ? 'button secondary' : 'button primary'}>Continuar na loja</Link></div>
      </> : <>
        <h1>Confirmação do pedido</h1><p>O resumo aparece aqui quando você registra um pedido neste navegador.</p>
        <div className="shop-page-actions"><Link to={catalogLink} className="button primary">Explorar catálogo</Link>
          <Link to="/carrinho" className="button secondary">Abrir sacola</Link></div>
      </>}
    </div>
  </main>
}

export function ShortLink({ loading }: { loading: boolean }) {
  const { slug } = useParams()
  const shop = useShop()
  if (loading) return <main className="page-width inner-page"><p role="status">Abrindo link...</p></main>
  const target = shop.shortLinks.find(link => link.slug === slug)
  return target ? <Navigate to={target.destination} replace/> : <NotFound/>
}
