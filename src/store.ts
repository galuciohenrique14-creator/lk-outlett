import { createClient } from '@supabase/supabase-js'

export const departments = [
  { kind: 'clothing', slug: 'roupas', label: 'Roupas' },
  { kind: 'footwear', slug: 'calcados', label: 'Calçados' },
] as const
export type ProductKind = typeof departments[number]['kind']
export type ProductSize = number | string
export type Product = {
  id: string; name: string; description: string; category: string; kind: ProductKind; modalities: string[]; brand_id: string | null;
  price: number | null; old_price: number | null; images: string[]; sizes: number[]; clothing_sizes: string[]; clothing_colors: string[];
  stock: number; tags: string[]; active: boolean; featured: boolean; position: number;
}
export type StoreProduct = Omit<Product, 'stock' | 'active' | 'position' | 'price'> & { price: number; in_stock: boolean }
export type Line = { id: string; size: ProductSize; color?: string; quantity: number }
export type Customer = { name: string; phone: string; street: string; number: string; district: string; city: string; cep: string; complement: string }
export type QuoteLine = Line & { name: string; price: number; photo: string | null }
export type Quote = { items: QuoteLine[]; subtotal: number; discount: number; total: number }
export type Receipt = Quote & { id: string; demo: boolean; phone: string; payment?: string }
export type Delivery = Omit<Customer, 'phone'>
export type CheckoutReceipt = Receipt & { delivery?: Delivery }
export type Order = Quote & { id: string; created_at: string; status: string; customer: Customer; payment: string; coupon: string | null }
export type Coupon = { code: string; discount_percent: number; active: boolean; expires_at: string | null }

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key, { auth: { persistSession: false, detectSessionInUrl: false } }) : null
export const demoEnabled = import.meta.env.DEV && !url
export const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
export const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
export const payments = ['Pix', 'Dinheiro na entrega', 'Cartão', 'Cartão de crédito na entrega', 'Cartão de débito na entrega']
export const lineKey = (line: Line) => JSON.stringify([line.id, line.size, line.color ?? null])
export const orderNumber = (id: string) => 'LK-' + id.replaceAll('-', '').slice(0, 10).toUpperCase()
export const catalogLink = '/#colecao'
export const departmentLink = (slug: typeof departments[number]['slug']) => '/' + slug + '#colecao'
export const clothingLines = [
  { slug: 'camisas', label: 'Camisas', terms: /\b(?:camisas?|camisetas?|polos?|regatas?|blusas?)\b/ },
  { slug: 'calcas', label: 'Calças', terms: /\b(?:calcas?|jeans|joggers?)\b/ },
  { slug: 'bermudas', label: 'Bermudas', terms: /\b(?:bermudas?|shorts?)\b/ },
] as const
export type ClothingLine = typeof clothingLines[number]['slug']
export function clothingLineOf(product: Pick<Product, 'name' | 'category'>) {
  const match = (value: string) => clothingLines.find(line => line.terms.test(normalize(value)))?.slug
  return match(product.category) ?? match(product.name)
}
export const clothingLineLink = (line: ClothingLine) => '/roupas?linha=' + line + '#colecao'
export function productPath({ id, name }: Pick<Product, 'id' | 'name'>) {
  const slug = normalize(name).replace(/[^a-z0-9]+/g, '-').slice(0, 76).replace(/^-+|-+$/g, '') || 'detalhes'
  return '/produto/' + encodeURIComponent(id) + '/' + slug
}
export const departmentLabel = (kind: ProductKind) => kind === 'clothing' ? 'Roupas' : 'Calçados'
export const productSizes = (product: Pick<Product, 'kind' | 'sizes' | 'clothing_sizes'>): ProductSize[] => product.kind === 'clothing' ? product.clothing_sizes : product.sizes
export const clothingSizePattern = /^[A-Z0-9](?:[A-Z0-9 -]{0,10}[A-Z0-9])?$/
export const clothingColorPattern = /^[\p{L}\p{N}](?:[\p{L}\p{N} -]{0,30}[\p{L}\p{N}])?$/u
export const productColors = (product: StoreProduct) => product.clothing_colors ?? []
export function lineAvailable(product: StoreProduct, line: Line) {
  const colors = productColors(product)
  return product.in_stock && productSizes(product).includes(line.size) &&
    (colors.length ? colors.includes(line.color ?? '') : !line.color)
}
export const sizeText = (size: ProductSize) => size === 'UNICO' ? 'Único' : String(size)
export const describeSize = (size: ProductSize) => (typeof size === 'string' ? 'Tamanho ' : 'Numeração ') + sizeText(size)
export const describeVariant = ({ size, color }: Pick<Line, 'size' | 'color'>) => [describeSize(size), color && 'Cor ' + color].filter(Boolean).join(' · ')
export const storePhoneLink = (receipt: Receipt, origin: string, delivery?: Delivery) => {
  if (!/^55\d{10,11}$/.test(receipt.phone)) return ''
  const items = receipt.items.flatMap(item => [
    item.quantity + '× ' + item.name + ' · ' + describeVariant(item),
    new URL(productPath(item), origin).href,
  ])
  const message = ['Olá! Quero confirmar o pedido ' + orderNumber(receipt.id) + '.', '', ...items, '']
  if (delivery) {
    const cep = delivery.cep ? 'CEP ' + delivery.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2') : ''
    const address = [[delivery.street, delivery.number].filter(Boolean).join(', '), delivery.district, delivery.city, cep, delivery.complement]
    message.push('Cliente: ' + delivery.name, 'Endereço: ' + address.filter(Boolean).join(' · '))
  }
  if (receipt.payment) message.push('Forma de pagamento: ' + receipt.payment)
  message.push('Total dos produtos: ' + brl(receipt.total))
  return 'https://wa.me/' + receipt.phone + '?text=' + encodeURIComponent(message.join('\n'))
}

export async function storeRequest<T>(body: object): Promise<T> {
  const response = await fetch('/api/store', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error ?? 'O serviço da loja está indisponível.')
  return data
}


