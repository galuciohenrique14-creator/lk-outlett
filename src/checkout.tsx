import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Banknote, Check, CreditCard, MessageCircle, QrCode } from 'lucide-react'
import { Link } from 'react-router'
import type { CheckoutReceipt, Customer, Line, ProductSize, StoreProduct, Quote, Receipt } from './store'
import { brl, catalogLink, demoEnabled, orderNumber, productSizes, storePhoneLink, storeRequest } from './store'
import { CartRows } from './product'
import { useShop } from './shop'
import { Empty, usePersistent } from './ui'

const emptyCustomer: Customer = { name: '', phone: '', street: '', number: '', district: '', city: '', cep: '', complement: '' }
const labels: [keyof Customer, string, string, number][] = [
  ['name', 'Nome completo', 'name', 120], ['phone', 'Telefone com DDD', 'tel', 16],
  ['street', 'Rua ou avenida', 'address-line1', 160], ['number', 'Número', 'off', 24],
  ['district', 'Bairro', 'address-level3', 96], ['city', 'Cidade e UF', 'address-level2', 100],
  ['cep', 'CEP (opcional)', 'postal-code', 9], ['complement', 'Complemento (opcional)', 'address-line2', 120],
]

const paymentDisplay: Record<string, { title: string; detail: string; icon: typeof CreditCard }> = {
  Pix: { title: 'Pix', detail: 'Transferência instantânea', icon: QrCode },
  'Dinheiro na entrega': { title: 'Dinheiro', detail: 'Pagamento na entrega', icon: Banknote },
  'Cartão': { title: 'Cartão', detail: 'Pagamento combinado com a loja', icon: CreditCard },
  'Cartão de crédito na entrega': { title: 'Cartão de crédito', detail: 'Pagamento na entrega', icon: CreditCard },
  'Cartão de débito na entrega': { title: 'Cartão de débito', detail: 'Pagamento na entrega', icon: CreditCard },
}

export function Checkout({ products, lines, update, changeSize, clear, whatsappReady }: { products: StoreProduct[]; lines: Line[]; update: (line: Line, quantity: number) => void; changeSize: (line: Line, size: ProductSize) => void; clear: () => void; whatsappReady: boolean }) {
  const shop = useShop()
  const [customer, setCustomer] = useState(emptyCustomer)
  const [chosenPayment, setPayment] = useState('')
  const payment = shop.payments.includes(chosenPayment) ? chosenPayment : shop.payments.length === 1 ? shop.payments[0] : ''
  const [coupon, setCoupon] = useState('')
  const [quote, setQuote] = useState<{ signature: string; code: string; value: Quote }>()
  const [applying, setApplying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [couponMessage, setCouponMessage] = useState('')
  const [receipt, setReceipt] = usePersistent<Receipt | null>('lk-outlet:last-receipt:v1', null)
  const [redirect, setRedirect] = useState('')
  const attempt = useRef<{ signature: string; id: string }>(null)
  const cartSignature = JSON.stringify(lines)
  const currentQuote = quote?.signature === cartSignature ? quote : undefined
  const subtotal = currentQuote?.value.subtotal ?? lines.reduce((sum, line) => sum + (products.find(p => p.id === line.id)?.price ?? 0) * line.quantity, 0)
  const discount = currentQuote?.value.discount ?? 0
  const available = lines.every(line => products.some(p => p.id === line.id && p.in_stock && productSizes(p).includes(line.size)))
  const receiptLink = receipt && whatsappReady ? redirect || storePhoneLink(receipt, window.location.origin) : ''

  useEffect(() => {
    if (!redirect) return
    const frame = requestAnimationFrame(() => window.location.assign(redirect))
    return () => cancelAnimationFrame(frame)
  }, [redirect])

  async function applyCoupon() {
    const code = coupon.toUpperCase().trim()
    if (!code) { setQuote(undefined); setCouponMessage(''); return }
    setApplying(true)
    setCouponMessage('')
    try {
      const value = await storeRequest<Quote>({ action: 'quote', items: lines, coupon: code })
      setQuote({ value, code, signature: cartSignature })
      setCouponMessage('Cupom aplicado.')
    } catch (reason) {
      setQuote(undefined)
      setCouponMessage((reason as Error).message)
    } finally { setApplying(false) }
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !available || !shop.acceptOrders || !payment) return
    setError('')
    setBusy(true)
    const signature = JSON.stringify([lines, currentQuote?.code, customer, payment])
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() }
    try {
      const saved = await storeRequest<CheckoutReceipt>({
        action: 'checkout', items: lines, coupon: currentQuote?.code, customer, payment, requestId: attempt.current.id,
      })
      const { delivery, ...summary } = saved
      setReceipt(summary)
      clear()
      setRedirect(storePhoneLink(summary, window.location.origin, delivery))
      window.scrollTo(0, 0)
    } catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }

  if (!lines.length) return <main className="page-width inner-page">
    {receipt ? <div className="checkout-success" data-reveal="fade">
      <span className="success-check"><Check size={30}/></span><h1>{receipt.demo ? 'Pedido de teste registrado' : 'Pedido registrado'}</h1>
      <p>Pedido <strong>{orderNumber(receipt.id)}</strong> · {brl(receipt.total)}</p>
      {receipt.payment && <p>Forma de pagamento <strong>{receipt.payment}</strong></p>}
      <p>{receiptLink ? 'Envie a mensagem pronta no WhatsApp para confirmar com a loja.' : receipt.demo ? 'Confira o registro no painel administrativo da prévia.' : 'O pagamento e a entrega serão combinados com a loja.'}</p>
      <div className="detail-actions">{receiptLink && <a className="button primary" href={receiptLink} rel="noreferrer"><MessageCircle size={18}/> Abrir WhatsApp</a>}<Link className="button secondary" to={catalogLink}>Continuar na loja</Link></div>
    </div> : <Empty title="Sua sacola está vazia" detail="Escolha um produto e o tamanho para começar." />}
  </main>

  return <main className="page-width inner-page">
    <nav className="breadcrumb" aria-label="Localização"><Link to={catalogLink}>Loja</Link><span>/</span><span>Sacola</span></nav>
    <div className="section-title" data-reveal="fade"><h1>{shop.cartTitle}</h1><button className="text-button" onClick={() => { setReceipt(null); clear() }}>Limpar sacola</button></div>
    {demoEnabled && <p className="inline-note">Prévia local. Use dados fictícios para testar o pedido.</p>}
    {!shop.acceptOrders ? (
      <>
        <p className="inline-note" role="status">{shop.pausedText || 'A loja pausou novos pedidos.'}</p>
        <section className="panel"><h2>Produtos</h2><CartRows products={products} lines={lines} update={update} changeSize={changeSize}/></section>
      </>
    ) : <form className="checkout-grid" onSubmit={checkout} data-reveal-group>
      <div className="checkout-column">
        <section className="panel" data-reveal="fade"><h2>Produtos</h2><CartRows products={products} lines={lines} update={update} changeSize={changeSize}/></section>
        <section className="panel" data-reveal="fade"><h2>Dados de entrega</h2><div className="form-grid">
          {labels.map(([field, label, autocomplete, maxLength]) => <label key={field}>{label}<input value={customer[field]} autoComplete={demoEnabled ? 'off' : autocomplete} inputMode={field === 'phone' || field === 'cep' ? 'numeric' : 'text'} required={field !== 'cep' && field !== 'complement'} maxLength={maxLength} onChange={e => setCustomer(data => ({ ...data, [field]: e.target.value }))}/></label>)}
        </div></section>
      </div>
      <aside className="checkout-column">
        <section className="panel" data-reveal="fade"><h2>Resumo do pedido</h2>
          <label className="coupon-label" htmlFor="shop-coupon">Cupom de desconto</label>
          <div className="coupon-field"><input id="shop-coupon" maxLength={32} value={coupon} onChange={e => { setCoupon(e.target.value); setQuote(undefined); setCouponMessage('') }} placeholder={demoEnabled ? 'LK10' : 'Digite o código'} /><button type="button" className="button secondary" disabled={applying || !coupon.trim()} onClick={applyCoupon}>{applying ? 'Aplicando...' : 'Aplicar'}</button></div>
          {couponMessage && <p className={currentQuote ? 'success-text' : 'error'} role="status">{quote && !currentQuote ? 'A sacola mudou. Aplique o cupom novamente.' : couponMessage}</p>}
          <fieldset className="payment-picker">
            <legend>Forma de pagamento</legend>
            <div className="payment-options">{shop.payments.map(option => {
              const { title, detail, icon: Icon } = paymentDisplay[option] ?? { title: option, detail: '', icon: CreditCard }
              return <label className="payment-option" key={option}>
                <input type="radio" name="payment" value={option} checked={payment === option}
                  aria-label={option} required onChange={() => setPayment(option)}/>
                <span className="payment-icon" aria-hidden="true"><Icon size={21} strokeWidth={1.8}/></span>
                <span className="payment-label"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
                <span className="payment-indicator" aria-hidden="true"><Check size={13} strokeWidth={3}/></span>
              </label>
            })}</div>
          </fieldset>
          <dl className="totals"><div><dt>Subtotal</dt><dd>{brl(subtotal)}</dd></div><div><dt>Desconto</dt><dd>{brl(discount)}</dd></div><div className="grand-total"><dt>Total dos produtos</dt><dd>{brl(subtotal - discount)}</dd></div></dl>
          {shop.deliveryNote && <p className="summary-note">{shop.deliveryNote}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {!available && <p className="error" role="alert">Confira os itens indisponíveis ou ajuste a quantidade.</p>}
          <button className="button primary full" disabled={busy || applying || !available || !shop.payments.length}>
            {whatsappReady && !busy && <MessageCircle size={18} aria-hidden="true"/>}
            {busy ? 'Registrando...' : whatsappReady ? 'Finalizar no WhatsApp' : demoEnabled ? 'Registrar pedido de teste' : 'Registrar pedido'}
          </button>
          {whatsappReady && <p className="summary-note">Seu nome, endereço, forma de pagamento e os links dos produtos vão na mensagem pronta para a loja.</p>}
        </section>
      </aside>
    </form>}
  </main>
}


