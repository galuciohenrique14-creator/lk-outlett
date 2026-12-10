import { useEffect, useRef, useState } from 'react'
import { Link, matchPath, useLocation } from 'react-router'
import { analyticsIdPattern } from './shop-pages-data'
import { Modal } from './ui'

const preferenceKey = 'lk-outlet:analytics-consent:v1'
type Choice = 'allow' | 'deny'

function readPreference(): Choice | null {
  try {
    const value = localStorage.getItem(preferenceKey)
    return value === 'allow' || value === 'deny' ? value : null
  } catch { return null }
}

function clearAnalyticsCookies() {
  document.cookie.split(';').map(cookie => cookie.split('=')[0].trim())
    .filter(name => /^_ga(?:_[A-Z0-9]+)?$/i.test(name)).forEach(name => {
      document.cookie = name + '=; Path=/; Max-Age=0'
      document.cookie = name + '=; Path=/; Max-Age=0; Domain=' + location.hostname
      if (location.hostname.startsWith('www.')) document.cookie = name + '=; Path=/; Max-Age=0; Domain=' + location.hostname.slice(4)
    })
}

const measuredPages: Record<string, string> = {
  '/': 'Vitrine', '/colecao': 'Catálogo', '/roupas': 'Roupas', '/calcados': 'Calçados',
  '/cases': 'Cases', '/faq': 'Perguntas frequentes', '/privacidade': 'Política de Privacidade', '/produto': 'Produto',
}

function Measurement({ id, path }: { id: string; path: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!ready) return
    frame.current?.contentWindow?.postMessage({ type: 'lk-page-view', path, title: measuredPages[path] }, window.location.origin)
  }, [path, ready])
  return <iframe ref={frame} hidden title="Medição opcional da loja" referrerPolicy="no-referrer"
    sandbox="allow-scripts allow-same-origin" src={'/medicao.html?id=' + id} onLoad={() => setReady(true)}/>
}

export function Analytics({ id, preferences, close }: { id: string; preferences: boolean; close: () => void }) {
  const { pathname } = useLocation()
  const [choice, setChoice] = useState(readPreference)
  const configured = analyticsIdPattern.test(id)
  const path = matchPath('/produto/:id/:slug?', pathname) ? '/produto' : pathname.replace(/\/$/, '') || '/'
  const publicPage = Object.hasOwn(measuredPages, path)
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) setChoice(readPreference())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function save(next: Choice) {
    try { localStorage.setItem(preferenceKey, next) } catch { /* preferências valem durante esta visita */ }
    setChoice(next)
    if (next === 'deny') clearAnalyticsCookies()
    close()
  }

  return <>
    {configured && publicPage && choice === 'allow' && <Measurement key={id} id={id} path={path}/>}
    {configured && publicPage && !choice && !preferences && <aside className="shop-cookie-notice" aria-label="Preferências de cookies">
      <div><strong>Cookies opcionais</strong><p>Com sua permissão, usamos o Google Analytics para entender a navegação na loja. <Link to="/privacidade">Política de Privacidade</Link></p></div>
      <div className="shop-cookie-actions"><button type="button" className="button secondary" onClick={() => save('deny')}>Recusar</button>
        <button type="button" className="button secondary" onClick={() => save('allow')}>Aceitar Analytics</button></div>
    </aside>}
    {preferences && <Modal title="Preferências de cookies" close={close} className="shop-cookie-dialog">
      <p>As preferências essenciais mantêm a sacola, os favoritos e a aparência da loja.</p>
      <p>{configured ? 'Você pode autorizar ou recusar a medição de páginas públicas. O Google Analytics usa identificadores de cookies quando autorizado.' : 'A medição do Google Analytics está desativada nesta loja.'}</p>
      {configured && <p aria-live="polite">Medição opcional {choice === 'allow' ? 'autorizada' : 'desativada'}.</p>}
      <div className="shop-cookie-actions">
        <button type="button" className="button secondary" onClick={configured ? () => save('deny') : close}>{configured ? 'Recusar Analytics' : 'Fechar'}</button>
        {configured && <button type="button" className="button secondary" onClick={() => save('allow')}>Aceitar Analytics</button>}
      </div>
    </Modal>}
  </>
}
