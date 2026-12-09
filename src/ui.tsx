import { useEffect, useRef, useState } from 'react'
import type { KeyboardEventHandler, ReactNode } from 'react'
import { X } from 'lucide-react'
import { Link } from 'react-router'
import { catalogLink } from './store'

export function usePersistent<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(() => {
    try {
      const value = localStorage.getItem(key)
      return value ? JSON.parse(value) as T : initial
    } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(state)) } catch { /* armazenamento indisponível */ }
  }, [key, state])
  return [state, setState] as const
}

export function Modal({ title, children, close, drawer = false, onKeyDown, className = '' }: { title: string; children: ReactNode; close: () => void; drawer?: boolean; onKeyDown?: KeyboardEventHandler<HTMLDialogElement>; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog className={['dialog', drawer ? 'drawer' : '', className].filter(Boolean).join(' ')} ref={ref} aria-label={title} onKeyDown={onKeyDown} onCancel={e => { e.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog-content">
      <header className="dialog-header"><h2>{title}</h2><button className="icon-button" aria-label="Fechar" onClick={close}><X size={22} /></button></header>
      {children}
    </div>
  </dialog>
}

export function Empty({ title, detail }: {title: string; detail: string}) {
  return <div className="empty" data-reveal="rise"><h2>{title}</h2><p>{detail}</p><Link to={catalogLink} className="button primary">Explorar coleção</Link></div>
}

export function ProductImage({ path, name, lazy = true }: { path?: string; name: string; lazy?: boolean }) {
  const fallback = '/media/favicon.svg'
  return <img src={path || fallback} alt={name} loading={lazy ? 'lazy' : 'eager'} onError={event => {
    if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback
  }} />
}


