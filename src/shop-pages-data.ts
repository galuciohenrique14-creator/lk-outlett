export type ShopQuestion = { question: string; answer: string }
export type ShopLink = { label: string; slug: string; destination: string }

export const shopQuestions: ShopQuestion[] = [
  { question: 'Como faço um pedido?', answer: 'Escolha o produto e o tamanho, adicione à sacola e informe seus dados de entrega. Ao finalizar, envie a mensagem pronta no WhatsApp para confirmar com a loja.' },
  { question: 'Quais formas de pagamento a loja aceita?', answer: 'A sacola mostra as formas de pagamento disponíveis para o seu pedido. O pagamento é combinado com a loja.' },
  { question: 'Como escolher o tamanho?', answer: 'Veja os tamanhos ou as numerações disponíveis na página do produto. Se ficar em dúvida, fale com a loja antes de finalizar.' },
  { question: 'Como funciona a entrega?', answer: 'Informe o endereço no pedido. A loja confirma a disponibilidade, o prazo e o valor do frete pelo WhatsApp.' },
  { question: 'Como posso solicitar troca ou acompanhar meu pedido?', answer: 'Fale com a loja pelo WhatsApp e informe o número do pedido. O atendimento orienta sobre o andamento, a troca ou a devolução.' },
]

export const analyticsIdPattern = /^G-[A-Z0-9]{5,20}$/
const linkSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const linkDestinationPattern = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?(?:\?[^#\s]*)?(?:#[a-z0-9-]+)?$/i
const publicPaths = new Set(['/', '/colecao', '/roupas', '/calcados', '/faq', '/cases', '/privacidade', '/lista'])

export function validShopLink(link: Partial<ShopLink>) {
  const { label, slug, destination } = link
  if (typeof label !== 'string' || !label.trim() || label.length > 52 ||
      typeof slug !== 'string' || slug.length > 48 || !linkSlugPattern.test(slug) ||
      typeof destination !== 'string' || destination.length > 240 || !linkDestinationPattern.test(destination)) return false
  const path = destination.split(/[?#]/, 1)[0]
  return publicPaths.has(path) || /^\/produto\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(path)
}
