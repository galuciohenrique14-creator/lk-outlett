import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

export function useStoreNavigation(catalogLoading: boolean) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const currentKey = useRef(location.key)
  const handled = useRef<typeof location>(null)
  const positions = useRef(new Map<string, number>())
  const { key, pathname, search, hash } = location

  useLayoutEffect(() => {
    const previousMode = history.scrollRestoration
    history.scrollRestoration = 'manual'
    function recordPosition() {
      const entries = positions.current
      if (!entries.has(currentKey.current) && entries.size >= 80) {
        const oldest = entries.keys().next()
        if (!oldest.done) entries.delete(oldest.value)
      }
      entries.set(currentKey.current, window.scrollY)
    }
    window.addEventListener('scroll', recordPosition, { passive: true })
    return () => {
      window.removeEventListener('scroll', recordPosition)
      history.scrollRestoration = previousMode
    }
  }, [])

  useLayoutEffect(() => {
    const previous = handled.current
    if (previous?.key === key) return

    const savedPosition = navigationType === 'POP' ? positions.current.get(key) : undefined
    const catalogRoute = ['/', '/colecao', '/roupas', '/calcados'].includes(pathname)
    if (catalogRoute && catalogLoading && (hash || (savedPosition ?? 0) > 0)) return

    currentKey.current = key
    function markHandled() {
      handled.current = location
      positions.current.set(key, window.scrollY)
    }

    const sameSection = previous?.pathname === pathname && previous.hash === hash
    if (navigationType === 'REPLACE' && sameSection && previous?.search !== search) {
      markHandled()
      return
    }

    if (savedPosition !== undefined) {
      window.scrollTo({ top: savedPosition, behavior: 'instant' })
      markHandled()
      return
    }

    if (!hash) {
      if (!sameSection) window.scrollTo({ top: 0, behavior: 'instant' })
      markHandled()
      return
    }

    const frame = requestAnimationFrame(() => {
      const destination = document.getElementById(hash.slice(1))
      if (navigationType !== 'POP') destination?.focus({ preventScroll: true })
      if (hash === '#top') {
        window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'on' ? 'smooth' : 'instant' })
      } else {
        destination?.scrollIntoView({ block: 'start' })
      }
      markHandled()
    })
    return () => cancelAnimationFrame(frame)
  }, [catalogLoading, hash, key, location, navigationType, pathname, search])
}
