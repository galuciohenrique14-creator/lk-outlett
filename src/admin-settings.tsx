import { useState } from 'react'
import { Upload } from 'lucide-react'
import { Link } from 'react-router'
import { uploadStoreImage, validMedia } from './admin-media'
import { accents, instagramHandle, isInstagramHandle } from './shop'
import type { ShopConfig, ShopSettings, StorefrontBrand } from './shop'
import { payments } from './store'
import type { Product } from './store'
import { analyticsIdPattern, validShopLink } from './shop-pages-data'
import type { ShopLink } from './shop-pages-data'

type TextKey = { [K in keyof ShopSettings]: ShopSettings[K] extends string ? K : never }[keyof ShopSettings]
type FlagKey = { [K in keyof ShopSettings]: ShopSettings[K] extends boolean ? K : never }[keyof ShopSettings]
type TextEntry = [key: TextKey, label: string, length: number]

const brandFields: TextEntry[] = [
  ['brandFirst', 'Marca (primeira parte)', 20],
  ['brandLast', 'Marca (segunda parte)', 24],
  ['footerText', 'Texto do rodapé', 180],
  ['footerHours', 'Horário de atendimento público', 100],
  ['footerStoreHeading', 'Título dos links do rodapé', 40],
  ['footerContactHeading', 'Título do atendimento', 40],
  ['footerPaymentHeading', 'Título das formas de pagamento', 40],
  ['footerTopLabel', 'Texto para voltar ao topo', 40],
  ['siteSubtitle', 'Subtítulo na aba do navegador', 70],
]

const heroFields: TextEntry[] = [
  ['heroTopLeft', 'Texto no topo à esquerda', 42],
  ['heroTopRight', 'Texto no topo à direita', 42],
  ['heroWordmark', 'Nome grande atrás da imagem', 22],
  ['heroTitle', 'Título da capa', 36],
  ['heroEmphasis', 'Linha em destaque', 36],
  ['heroAlt', 'Descrição acessível da imagem', 160],
  ['heroButton', 'Texto do botão da capa', 35],
]

const catalogFields: TextEntry[] = [
  ['catalogEyebrow', 'Texto acima do catálogo', 40],
  ['catalogTitle', 'Título do catálogo', 55],
  ['collectionTitle', 'Título dos links de destaque', 55],
  ['favoritesTitle', 'Título da página de favoritos', 45],
  ['navStoreLabel', 'Texto do menu da loja', 22],
  ['navCategoriesLabel', 'Texto do menu de categorias', 22],
]

const navigationFlags: [FlagKey, string][] = [
  ['showSearch', 'Mostrar busca de produtos'],
  ['showQuickView', 'Mostrar visualização rápida no catálogo'],
  ['showModalities', 'Mostrar navegação e filtros de modalidade'],
  ['showPriceFilter', 'Mostrar filtro de preço'],
  ['showFavorites', 'Mostrar favoritos na loja'],
  ['showRelated', 'Mostrar outros modelos na página de produto'],
  ['showShare', 'Mostrar botão Compartilhar'],
]

function MediaField({ label, path, change, reportUpload }: {
  label: string; path: string; change: (path: string) => void; reportUpload: (pending: boolean) => void;
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const uploaded = path.startsWith('data:image/')

  async function upload(file: File) {
    setError('')
    setPending(true)
    reportUpload(true)
    try { change(await uploadStoreImage(file)) }
    catch (reason) { setError((reason as Error).message) }
    finally { setPending(false); reportUpload(false) }
  }

  return <div className="admin-media-field wide">
    <label>{label}<input value={uploaded ? '' : path} placeholder={uploaded ? 'Arquivo enviado' : 'Caminho da loja ou link HTTPS'}
      onChange={event => change(event.target.value)} autoComplete="off"/></label>
    <div className="admin-media-row">
      {path && validMedia(path) && <img src={path} alt="" loading="lazy"/>}
      <label className="upload"><Upload size={17}/>{pending ? 'Enviando...' : 'Escolher imagem'}
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void upload(file)
        }}/></label>
      {path && <button className="text-button" type="button" disabled={pending} onClick={() => change('')}>Remover imagem</button>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </div>
}

export function AdminSettings({ config, area, products, busy, save }: {
  config: ShopConfig; area: 'Vitrine' | 'Compras'; products: Product[]; busy: boolean; save: (config: ShopConfig) => void;
}) {
  const [draft, setDraft] = useState(config.settings)
  const [whatsapp, setWhatsapp] = useState(config.whatsapp)
  const [uploads, setUploads] = useState(0)
  const [error, setError] = useState('')
  const reportUpload = (pending: boolean) => setUploads(count => count + (pending ? 1 : -1))

  function change<K extends keyof ShopSettings>(key: K, value: ShopSettings[K]) {
    setDraft(current => ({ ...current, [key]: value }))
  }

  function field([key, label, length]: TextEntry) {
    return <label key={key}>{label}<input value={draft[key]} maxLength={length} onChange={event => change(key, event.target.value)}/></label>
  }

  function flag(key: FlagKey, label: string) {
    return <label key={key} className="admin-setting-check"><input type="checkbox" checked={draft[key]} onChange={event => change(key, event.target.checked)}/>{label}</label>
  }

  function updateBrand(id: string, fields: Partial<StorefrontBrand>) {
    setDraft(current => ({ ...current, storefrontBrands: current.storefrontBrands.map(brand => brand.id === id ? { ...brand, ...fields } : brand) }))
  }

  function moveBrand(index: number, step: -1 | 1) {
    const next = [...draft.storefrontBrands]
    const moved = next.splice(index, 1)[0]
    next.splice(index + step, 0, moved)
    change('storefrontBrands', next)
  }

  function editLink(index: number, patch: Partial<ShopLink>) {
    change('shortLinks', draft.shortLinks.map((link, position) => position === index ? { ...link, ...patch } : link))
  }

  function apply() {
    const digits = whatsapp.replace(/\D/g, '')
    const contact = digits.length === 10 || digits.length === 11 ? '55' + digits : digits
    if (!draft.brandFirst.trim() || !draft.catalogTitle.trim() || !draft.cartTitle.trim() || !draft.favoritesTitle.trim()) {
      setError('Preencha a marca, o título do catálogo, o título da sacola e o título dos favoritos.')
      return
    }
    if (draft.showHero && (!draft.heroTitle.trim() || !draft.heroButton.trim())) {
      setError('Preencha o título e o texto do botão da capa.')
      return
    }
    if (draft.showHero && draft.showChristmasHero && !draft.christmasHeroTitle.trim()) {
      setError('Preencha o título da capa de Natal.')
      return
    }
    if ([draft.heroImage, draft.clothingHeroImage, draft.christmasHeroImage, draft.logo].some(path => path && !validMedia(path))) {
      setError('Use um caminho da loja, um link HTTPS ou envie um arquivo de imagem.')
      return
    }
    if (!draft.payments.length || (contact && !/^55\d{10,11}$/.test(contact))) {
      setError('Selecione uma forma de pagamento e, se preencher o WhatsApp, inclua DDD e número.')
      return
    }
    const instagram = instagramHandle(draft.footerInstagram)
    if (instagram && !isInstagramHandle(instagram)) {
      setError('Informe apenas o usuário do Instagram, por exemplo @lkoutlet.')
      return
    }
    if (draft.storefrontBrands.some(brand => !brand.name.trim() || (brand.image && !validMedia(brand.image)))) {
      setError('Preencha o nome de cada marca e confira os caminhos das imagens.')
      return
    }
    if (draft.faq.some(({ question, answer }) => !question.trim() || !answer.trim())) {
      setError('Preencha as cinco perguntas e respostas.')
      return
    }
    const analyticsId = draft.analyticsId.trim().toUpperCase()
    if (analyticsId && !analyticsIdPattern.test(analyticsId)) {
      setError('Informe um ID válido do Google Analytics 4, começando com G-.')
      return
    }
    if (draft.shortLinks.some(link => !validShopLink(link)) || new Set(draft.shortLinks.map(link => link.slug)).size !== draft.shortLinks.length) {
      setError('Confira os links personalizados. Use endereços internos da loja e atalhos únicos com letras minúsculas, números ou hífen.')
      return
    }
    setError('')
    save({ revision: config.revision, settings: { ...draft, footerInstagram: instagram, analyticsId }, whatsapp: contact })
  }

  return <form className="admin-settings" onSubmit={event => { event.preventDefault(); apply() }}>
    {area === 'Vitrine' ? <>
      <fieldset className="panel admin-settings-group">
        <legend>Marca e rodapé</legend>
        {flag('showFooter', 'Mostrar rodapé')}
        <div className="form-grid">{brandFields.map(field)}
          <label className="wide">Endereço comercial público<textarea rows={2} maxLength={220} value={draft.footerLocation}
            onChange={event => change('footerLocation', event.target.value)}/></label>
          <label>Cor de destaque<select value={draft.accent} onChange={event => change('accent', event.target.value)}>
            {accents.map(accent => <option value={accent.value} key={accent.value}>{accent.label}</option>)}
          </select></label>
          <label>Tema padrão da loja<select value={draft.defaultTheme} onChange={event => change('defaultTheme', event.target.value === 'dark' ? 'dark' : 'light')}>
            <option value="light">Claro</option><option value="dark">Escuro</option>
          </select></label>
          <MediaField label="Logo da loja" path={draft.logo} change={value => change('logo', value)} reportUpload={reportUpload}/>
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Marcas do catálogo</legend>
        {flag('showBrands', 'Mostrar faixa de marcas')}
        <div className="form-grid">{field(['brandSectionTitle', 'Título da faixa de marcas', 48])}</div>
        <div className="brand-editor">{draft.storefrontBrands.map((brand, index) => <fieldset key={brand.id} className="brand-editor-row">
          <legend>{brand.name.trim() || 'Nova marca'}</legend>
          <div className="form-grid">
            <label>Nome da marca<input value={brand.name} maxLength={48} required onChange={event => updateBrand(brand.id, { name: event.target.value })}/></label>
            <label className="admin-setting-check"><input type="checkbox" checked={brand.visible}
              onChange={event => updateBrand(brand.id, { visible: event.target.checked })}/> Exibir na faixa</label>
            <MediaField label="Logo da marca" path={brand.image} change={image => updateBrand(brand.id, { image })} reportUpload={reportUpload}/>
          </div>
          <div className="brand-editor-actions">
            <button type="button" className="text-button" disabled={index === 0} onClick={() => moveBrand(index, -1)}>Subir</button>
            <button type="button" className="text-button" disabled={index + 1 === draft.storefrontBrands.length} onClick={() => moveBrand(index, 1)}>Descer</button>
            <button type="button" className="text-button" disabled={uploads > 0}
              onClick={() => change('storefrontBrands', draft.storefrontBrands.filter(item => item.id !== brand.id))}>Remover marca</button>
          </div>
        </fieldset>)}</div>
        <button type="button" className="button secondary" disabled={draft.storefrontBrands.length >= 20}
          onClick={() => change('storefrontBrands', [...draft.storefrontBrands, { id: crypto.randomUUID(), name: '', image: '', visible: true }])}>Adicionar marca</button>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Instagram</legend>
        {flag('showInstagram', 'Mostrar convite para seguir no Instagram')}
        <div className="form-grid">
          {field(['footerInstagram', 'Usuário do Instagram comercial', 31])}
          {field(['instagramText', 'Texto da seção do Instagram', 160])}
          {field(['instagramButton', 'Texto do botão do Instagram', 36])}
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Capa da página inicial</legend>
        {flag('showHero', 'Mostrar carrossel na vitrine')}
        <div className="form-grid">
          {heroFields.map(field)}
          <label className="wide">Descrição da capa<textarea rows={2} value={draft.heroDescription} maxLength={180}
            onChange={event => change('heroDescription', event.target.value)}/></label>
          <MediaField label="Imagem principal da capa" path={draft.heroImage} change={value => change('heroImage', value)} reportUpload={reportUpload}/>
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Capas de roupas e Natal</legend>
        {flag('showClothingHero', 'Mostrar capa extra de roupas')}
        {flag('showChristmasHero', 'Mostrar capa de Natal')}
        <div className="form-grid">
          {field(['christmasHeroTitle', 'Título de Natal', 36])}
          {field(['christmasHeroEmphasis', 'Linha em destaque no Natal', 36])}
          {field(['christmasHeroDescription', 'Descrição de Natal', 140])}
          <MediaField label="Imagem da capa de roupas" path={draft.clothingHeroImage} change={value => change('clothingHeroImage', value)} reportUpload={reportUpload}/>
          <MediaField label="Imagem da capa de Natal" path={draft.christmasHeroImage} change={value => change('christmasHeroImage', value)} reportUpload={reportUpload}/>
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Cases e perguntas frequentes</legend>
        {flag('showCases', 'Mostrar cases na página inicial')}
        <div className="form-grid">
          {field(['caseTitle', 'Título dos cases', 65])}
          {field(['faqTitle', 'Título da seção de perguntas', 65])}
          {draft.faq.map(({ question, answer }, index) => <div key={index} className="wide form-grid">
            <label>Pergunta {index + 1}<input value={question} maxLength={120} onChange={event =>
              change('faq', draft.faq.map((item, i) => i === index ? { ...item, question: event.target.value } : item))}/></label>
            <label>Resposta {index + 1}<textarea value={answer} rows={2} maxLength={380} onChange={event =>
              change('faq', draft.faq.map((item, i) => i === index ? { ...item, answer: event.target.value } : item))}/></label>
          </div>)}
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Links personalizados</legend>
        <p>Use um atalho como /l/camisas para levar a uma página da própria loja.</p>
        {draft.shortLinks.map((link, index) => <div key={index} className="form-grid shop-admin-link">
          <label>Nome do link<input value={link.label} maxLength={52} onChange={event => editLink(index, { label: event.target.value })}/></label>
          <label>Atalho após /l/<input value={link.slug} maxLength={48} placeholder="camisas" onChange={event => editLink(index, { slug: event.target.value })}/></label>
          <label>Página de destino<input value={link.destination} maxLength={240} placeholder="/roupas#colecao" onChange={event => editLink(index, { destination: event.target.value })}/></label>
          <button type="button" className="text-button" onClick={() => change('shortLinks', draft.shortLinks.filter((_, i) => i !== index))}>Remover link</button>
        </div>)}
        <button type="button" className="button secondary" disabled={draft.shortLinks.length >= 8} onClick={() => change('shortLinks', [...draft.shortLinks, { label: '', slug: '', destination: '' }])}>Adicionar link</button>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Google Analytics</legend>
        <div className="form-grid">{field(['analyticsId', 'ID de medição GA4 (opcional)', 22])}</div>
        <p>Com o ID configurado, a loja pede autorização antes de iniciar a medição.</p>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Faixa de benefícios</legend>
        {flag('showBenefits', 'Mostrar faixa abaixo da capa')}
        <div className="form-grid">
          {draft.benefits.map((benefit, i) => <label key={i}>Benefício {i + 1}
            <input value={benefit} maxLength={55} onChange={event => change('benefits', draft.benefits.map((text, index) => i === index ? event.target.value : text))}/>
          </label>)}
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Catálogo e navegação</legend>
        <div className="form-grid">
          {catalogFields.map(field)}
          <label>Produtos por carregamento<input type="number" min="4" max="48" required value={Number.isNaN(draft.catalogPageSize) ? '' : draft.catalogPageSize}
            onChange={event => change('catalogPageSize', event.target.valueAsNumber)}/></label>
        </div>
        <div className="admin-settings-flags">{navigationFlags.map(([key, label]) => flag(key, label))}</div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Modelos em “{draft.collectionTitle || 'Veja de perto'}”</legend>
        {flag('showCollection', 'Mostrar seção de links animados')}
        <div className="form-grid">{[0, 1, 2].map(index => <label key={index}>Produto {index + 1}
          <select value={draft.collectionIds[index] ?? ''} onChange={event => change('collectionIds', [0, 1, 2].map(i => i === index ? event.target.value : draft.collectionIds[i] ?? ''))}>
            <option value="">Não exibir</option>
            {products.filter(product => product.kind === 'clothing').map(product => <option value={product.id} key={product.id}
              disabled={draft.collectionIds.some((id, i) => i !== index && id === product.id)}>
              {product.name}{product.active && product.images.length ? '' : ' (indisponível na vitrine)'}
            </option>)}
          </select>
        </label>)}</div>
      </fieldset>
    </> : <>
      <fieldset className="panel admin-settings-group">
        <legend>Sacola e entrega</legend>
        {flag('acceptOrders', 'Aceitar novos pedidos')}
        <div className="form-grid">
          {field(['cartTitle', 'Título da sacola', 45])}
          {field(['deliveryNote', 'Aviso de entrega e pagamento', 180])}
          <label className="wide">Aviso quando os pedidos estiverem pausados<textarea value={draft.pausedText} rows={2} maxLength={180}
            onChange={event => change('pausedText', event.target.value)}/></label>
        </div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>Formas de pagamento</legend>
        <div className="admin-settings-flags">{payments.map(payment => <label key={payment} className="admin-setting-check">
          <input type="checkbox" checked={draft.payments.includes(payment)}
            onChange={event => change('payments', event.target.checked ? [...draft.payments, payment] : draft.payments.filter(item => item !== payment))}/>{payment}
        </label>)}</div>
      </fieldset>
      <fieldset className="panel admin-settings-group">
        <legend>WhatsApp da loja</legend>
        {flag('whatsappEnabled', 'Abrir o WhatsApp ao finalizar o pedido')}
        <div className="form-grid"><label>Número comercial com DDD<input type="tel" autoComplete="off" value={whatsapp}
          maxLength={24} placeholder="DDD e número" onChange={event => setWhatsapp(event.target.value)}/></label></div>
      </fieldset>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="admin-settings-actions"><button className="button primary" disabled={busy || uploads > 0}>
      {busy ? 'Salvando...' : area === 'Vitrine' ? 'Salvar vitrine' : 'Salvar configurações de compra'}
    </button><Link className="button secondary" to={area === 'Vitrine' ? '/' : '/carrinho'}>Ver {area === 'Vitrine' ? 'vitrine' : 'sacola'}</Link></div>
  </form>
}

