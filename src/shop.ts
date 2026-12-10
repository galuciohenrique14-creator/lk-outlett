import { createContext, useContext } from 'react'
import { payments, storeRequest, supabase } from './store'
import type { StoreProduct } from './store'
import { analyticsIdPattern, shopQuestions, validShopLink } from './shop-pages-data'
import type { ShopLink } from './shop-pages-data'

export type StorefrontBrand = { id: string; name: string; image: string; visible: boolean }

export const accents = [
  { value: '#007bff', label: 'Azul' },
  { value: '#e5e7eb', label: 'Prata' },
  { value: '#e6fa68', label: 'Lima' },
  { value: '#f1dca2', label: 'Areia' },
  { value: '#abddeb', label: 'Azul claro' },
  { value: '#f1c9db', label: 'Rosa claro' },
  { value: '#f2edde', label: 'Branco quente' },
] as const

export const shopDefaults = {
  brandFirst: 'LK',
  brandLast: 'OUTLET',
  logo: '/media/lk-outlet-logo.jpg',
  accent: '#007bff',
  footerText: 'Estilo que veste sua essência.',
  footerLocation: '',
  footerHours: '',
  footerInstagram: 'lk.outlet_00',
  footerStoreHeading: 'Loja',
  footerContactHeading: 'Atendimento',
  footerPaymentHeading: 'Pagamento',
  footerTopLabel: 'Voltar ao topo',
  navStoreLabel: 'Loja',
  navCategoriesLabel: 'Categorias',
  siteSubtitle: 'Moda casual em Breves',
  defaultTheme: 'light' as 'light' | 'dark',
  showFooter: true,
  showBrands: true,
  brandSectionTitle: 'Marcas',
  storefrontBrands: [
    { id: 'nike', name: 'Nike', image: '/media/marcas/nike.svg', visible: true },
    { id: 'adidas', name: 'Adidas', image: '/media/marcas/adidas.svg', visible: true },
  ] as StorefrontBrand[],
  showInstagram: true,
  instagramText: 'Acompanhe as novidades no Instagram.',
  instagramButton: 'Siga-nos',
  showSearch: true,
  showQuickView: true,
  showFavorites: true,
  showModalities: true,
  showHero: true,
  heroTopLeft: 'Coleção de roupas',
  heroTopRight: 'Coleção LK OUTLET',
  heroWordmark: 'LK OUTLET',
  heroTitle: 'Vista seu',
  heroEmphasis: 'estilo.',
  heroDescription: 'Camisas, calças e bermudas para combinar do seu jeito.',
  heroImage: '/media/catalogo/polo-canelada-botoes.jpg',
  heroAlt: 'Camisas polo caneladas nas cores azul, preto, branco e creme',
  heroButton: 'Ver roupas',
  showClothingHero: false,
  clothingHeroImage: '/media/hero-polo-azul.webp',
  showChristmasHero: true,
  christmasHeroImage: '/media/hero-polo-natal.webp',
  christmasHeroTitle: 'Feliz Natal',
  christmasHeroEmphasis: 'com estilo.',
  christmasHeroDescription: 'Peças para presentear e celebrar.',
  showBenefits: true,
  benefits: ['Moda casual', 'Tamanhos por produto', 'Pedidos pelo WhatsApp'],
  catalogEyebrow: 'A coleção',
  catalogTitle: 'Roupas',
  catalogPageSize: 16,
  showPriceFilter: true,
  showCollection: true,
  collectionTitle: 'Veja de perto',
  collectionIds: ['camiseta-gola-redonda-contrastante', 'polo-canelada-botoes'],
  showRelated: true,
  showShare: true,
  favoritesTitle: 'Lista de desejos',
  cartTitle: 'Sua sacola',
  acceptOrders: true,
  pausedText: 'A loja pausou novos pedidos. Você ainda pode consultar a coleção.',
  deliveryNote: 'Frete e pagamento combinados com a loja.',
  payments: ['Pix', 'Dinheiro na entrega', 'Cartão'],
  whatsappEnabled: true,
  showCases: true,
  caseTitle: 'Escolhas para cada ocasião',
  faqTitle: 'Perguntas frequentes',
  faq: shopQuestions,
  shortLinks: [
    { label: 'Ver camisas', slug: 'camisas', destination: '/roupas?linha=camisas#colecao' },
  ] as ShopLink[],
  analyticsId: '',
}

export type ShopSettings = typeof shopDefaults
export type ShopConfig = { revision: number; settings: ShopSettings; whatsapp: string }
type SettingsRow = { revision: number; content: Partial<ShopSettings> }
type ContactRow = { whatsapp: string | null }

const ShopContext = createContext<ShopSettings>(shopDefaults)
export const ShopProvider = ShopContext.Provider
export const useShop = () => useContext(ShopContext)
export const brandName = (settings: ShopSettings) => [settings.brandFirst, settings.brandLast].filter(Boolean).join(' ')
export const instagramHandle = (value: string) => value.trim().replace(/^@/, '')
export const isInstagramHandle = (value: string) => /^[a-z0-9_](?:[a-z0-9_.]{0,28}[a-z0-9_])?$/i.test(value) && !value.includes('..')
export function instagramProfile(value: string) {
  const handle = instagramHandle(value)
  return isInstagramHandle(handle) ? 'https://www.instagram.com/' + handle + '/' : ''
}

function readBrands(value: unknown): StorefrontBrand[] {
  if (!Array.isArray(value)) return shopDefaults.storefrontBrands
  const safeImage = /^(?:\/(?![/\\])[^\\]*|https:\/\/[^\s]+|data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i
  const used = new Set<string>()
  return value.slice(0, 20).flatMap(item => {
    if (!item || typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,35}$/.test(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 48 ||
        typeof item.image !== 'string' || typeof item.visible !== 'boolean' || used.has(item.id)) return []
    used.add(item.id)
    return [{ id: item.id, name: item.name.trim(), image: safeImage.test(item.image) ? item.image : '', visible: item.visible }]
  })
}

function resolveSettings(row?: Pick<SettingsRow, 'content'> | null): ShopSettings {
  const source = row?.content
  if (!source) return shopDefaults
  const settings = { ...shopDefaults }
  for (const key of Object.keys(shopDefaults) as (keyof ShopSettings)[]) {
    if (key === 'storefrontBrands' || key === 'faq' || key === 'shortLinks') continue
    const value = source[key]
    if (typeof value !== typeof shopDefaults[key]) continue
    if (Array.isArray(shopDefaults[key]) && (!Array.isArray(value) || !value.every(item => typeof item === 'string'))) continue
    Object.assign(settings, { [key]: value })
  }
  settings.catalogPageSize = Number.isInteger(settings.catalogPageSize) && settings.catalogPageSize >= 4 && settings.catalogPageSize <= 48 ? settings.catalogPageSize : shopDefaults.catalogPageSize
  settings.defaultTheme = settings.defaultTheme === 'dark' ? 'dark' : 'light'
  settings.storefrontBrands = readBrands(source.storefrontBrands)
  if (Array.isArray(source.faq) && source.faq.length === shopQuestions.length) {
    settings.faq = shopQuestions.map((fallback, index) => {
      const item = source.faq?.[index]
      return item && typeof item.question === 'string' && item.question.trim() && item.question.length <= 120 &&
        typeof item.answer === 'string' && item.answer.trim() && item.answer.length <= 380 ? item : fallback
    })
  }
  if (Array.isArray(source.shortLinks)) {
    const used = new Set<string>()
    settings.shortLinks = source.shortLinks.slice(0, 8).filter(item => {
      if (!item || !validShopLink(item) || used.has(item.slug)) return false
      used.add(item.slug)
      return true
    })
  }
  if (!analyticsIdPattern.test(settings.analyticsId)) settings.analyticsId = ''
  settings.payments = payments.filter(payment => settings.payments.includes(payment))
  return settings
}

export async function loadStore() {
  const response = await fetch('/api/store', { cache: 'no-store' })
  if (!response.ok) throw new Error('Catálogo indisponível')
  const data: { products: StoreProduct[]; shop: { content: Partial<ShopSettings> }; whatsappReady?: boolean } = await response.json()
  return { products: data.products, settings: resolveSettings(data.shop), whatsappReady: data.whatsappReady === true }
}
export async function loadShopAdmin(): Promise<ShopConfig> {
  if (!supabase) {
    const data = await storeRequest<{ shop: SettingsRow; contact: ContactRow }>({ action: 'demo-admin-shop' })
    return { settings: resolveSettings(data.shop), revision: data.shop.revision, whatsapp: data.contact.whatsapp ?? '' }
  }
  const [shop, contact] = await Promise.all([
    supabase.from('lk_shop_settings').select('revision,content').eq('id', 1).single(),
    supabase.from('lk_shop_contact').select('whatsapp').eq('id', 1).single(),
  ])
  if (shop.error) throw new Error(shop.error.message)
  if (contact.error) throw new Error(contact.error.message)
  return { settings: resolveSettings(shop.data), revision: shop.data.revision, whatsapp: contact.data.whatsapp ?? '' }
}

export async function saveShopAdmin(shop: ShopConfig) {
  if (!supabase) return storeRequest<{ revision: number }>({ action: 'demo-admin-save-shop', shop })
  const { data, error } = await supabase.rpc('lk_save_shop', {
    p_revision: shop.revision, p_content: shop.settings, p_whatsapp: shop.whatsapp,
  })
  if (error) throw new Error(error.message)
  return { revision: data as number }
}


