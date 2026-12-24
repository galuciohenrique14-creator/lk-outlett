import { useEffect, useLayoutEffect, useState } from 'react'
import { usePersistent } from './ui'

const targetSelector = '[data-reveal]'
const groupSelector = '[data-reveal-group]'
const activeAttribute = 'data-revealing'
const directionAttribute = 'data-reveal-direction'

function watchReveals(root: HTMLElement) {
  const seen = new WeakSet<Element>()
  const active = new Set<HTMLElement>()
  let pointerInput = false
  let scrollY = Math.max(0, window.scrollY)
  let direction: 'up' | 'down' = 'down'

  function updateDirection() {
    const next = Math.max(0, window.scrollY)
    if (next !== scrollY) direction = next < scrollY ? 'up' : 'down'
    scrollY = next
  }

  const observer = new IntersectionObserver(entries => {
    updateDirection()
    const stagger = new Map<Element, number>()
    const order = direction === 'up' ? -1 : 1
    const visible = entries.filter(entry => entry.isIntersecting && !seen.has(entry.target)).sort((a, b) =>
      order * (a.boundingClientRect.top - b.boundingClientRect.top) || a.boundingClientRect.left - b.boundingClientRect.left,
    )

    for (const { target } of visible) {
      if (!(target instanceof HTMLElement) || !root.contains(target) || target.closest('[inert]')) continue
      seen.add(target)

      if (target.matches(':focus-within')) continue
      const group = target.closest(groupSelector)
      const index = group ? stagger.get(group) ?? 0 : 0
      if (group) stagger.set(group, index + 1)
      active.add(target)
      target.setAttribute(directionAttribute, direction)
      target.setAttribute(activeAttribute, String(Math.min(index, 3)))
    }
  }, { rootMargin: '-88px 0px -18px', threshold: 0.01 })

  // Wait until the element is past its own animation distance before rearming it.
  const resetObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting || !(target instanceof HTMLElement)) continue
      finish(target)
      seen.delete(target)
    }
  }, { rootMargin: '64px 0px' })

  function finish(element: HTMLElement) {
    if (!active.delete(element)) return
    element.removeAttribute(activeAttribute)
    element.removeAttribute(directionAttribute)
  }

  function findTargets(node: Node, visit: (element: HTMLElement) => void) {
    if (!(node instanceof HTMLElement)) return
    if (node.matches(targetSelector)) visit(node)
    node.querySelectorAll<HTMLElement>(targetSelector).forEach(visit)
  }

  function observe(element: HTMLElement) {
    if (element.closest('[inert]')) return
    observer.observe(element)
    resetObserver.observe(element)
  }

  function unobserve(element: HTMLElement) {
    observer.unobserve(element)
    resetObserver.unobserve(element)
    finish(element)
  }

  const mutations = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        findTargets(record.target, element => {
          if (element.closest('[inert]')) unobserve(element)
          else observe(element)
        })
        continue
      }
      record.removedNodes.forEach(node => findTargets(node, element => {
        if (!root.contains(element)) unobserve(element)
      }))
      record.addedNodes.forEach(node => findTargets(node, observe))
    }
  })

  function finishKeyboardFocus(event: FocusEvent) {
    if (pointerInput) return
    let target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(targetSelector) : null
    while (target) {
      finish(target)
      target = target.parentElement?.closest<HTMLElement>(targetSelector) ?? null
    }
  }

  function onAnimationEnd(event: AnimationEvent) {
    if (event.target instanceof HTMLElement && event.animationName.startsWith('lk-reveal-')) finish(event.target)
  }

  // Keep controls still following their animation between a mouse/touch press and release.
  const onPointerInput = () => { pointerInput = true }
  const onKeyboardInput = () => { pointerInput = false }
  findTargets(root, observe)
  mutations.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert'] })
  root.addEventListener('focusin', finishKeyboardFocus)
  root.addEventListener('pointerdown', onPointerInput, { capture: true, passive: true })
  root.addEventListener('keydown', onKeyboardInput, true)
  root.addEventListener('animationend', onAnimationEnd)
  root.addEventListener('animationcancel', onAnimationEnd)
  window.addEventListener('scroll', updateDirection, { passive: true })

  return () => {
    observer.disconnect()
    resetObserver.disconnect()
    mutations.disconnect()
    root.removeEventListener('focusin', finishKeyboardFocus)
    root.removeEventListener('pointerdown', onPointerInput, true)
    root.removeEventListener('keydown', onKeyboardInput, true)
    root.removeEventListener('animationend', onAnimationEnd)
    root.removeEventListener('animationcancel', onAnimationEnd)
    window.removeEventListener('scroll', updateDirection)
    active.forEach(finish)
  }
}

export function useMotionPreference() {
  const [allowed, setAllowed] = usePersistent<boolean | null>('lk-outlet:motion:v1', null)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const enabled = allowed ?? !reduced

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.motion = enabled ? 'on' : 'off'
    return () => { delete document.documentElement.dataset.motion }
  }, [enabled])

  return { enabled, toggle: () => setAllowed(!enabled) }
}

export function useScrollReveals(enabled: boolean) {
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (!enabled || !root || !('IntersectionObserver' in window)) return
    return watchReveals(root)
  }, [enabled])
}

export function usePointerEffects(enabled: boolean, layers: { current: HTMLDivElement | null }) {
  useEffect(() => {
    const layer = layers.current
    if (!enabled || !layer) return
    const overlay: HTMLDivElement = layer
    const canHover = matchMedia('(any-hover: hover)')
    let pending = 0
    let pointer: PointerEvent | undefined
    let previousCard: HTMLElement | null = null
    let previousMagnet: HTMLElement | null = null
    let cardBounds: DOMRect | undefined
    let magnetBounds: DOMRect | undefined
    let cursorTarget: HTMLElement | null = null

    function resetMagnet() {
      previousMagnet?.style.removeProperty('--magnet-x')
      previousMagnet?.style.removeProperty('--magnet-y')
      previousMagnet = null
      magnetBounds = undefined
    }

    function resetCard() {
      previousCard?.style.removeProperty('--tilt-x')
      previousCard?.style.removeProperty('--tilt-y')
      previousCard = null
      cardBounds = undefined
    }

    function showCursor(target: HTMLElement | null) {
      if (cursorTarget === target) return
      cursorTarget?.removeAttribute('data-custom-cursor')
      cursorTarget = target
      cursorTarget?.setAttribute('data-custom-cursor', '')
    }

    function clear() {
      cancelAnimationFrame(pending)
      pending = 0
      resetMagnet()
      resetCard()
      showCursor(null)
      overlay.removeAttribute('data-pointer')
    }

    function render() {
      pending = 0
      const event = pointer
      if (!event) return
      const { clientX, clientY } = event
      const under = document.elementFromPoint(clientX, clientY)
      if (!under?.closest('header, main, footer, .back-to-top') || under.closest('dialog, .admin, input, textarea, select')) {
        clear()
        return
      }
      const card = under.closest<HTMLElement>('[data-tilt]:not([data-revealing])')
      const magnet = under.closest<HTMLElement>('[data-magnetic]')
      if (previousCard !== card) resetCard()
      if (previousMagnet !== magnet) resetMagnet()
      if (card) {
        previousCard = card
        cardBounds ??= card.getBoundingClientRect()
      }
      if (magnet) {
        previousMagnet = magnet
        magnetBounds ??= magnet.getBoundingClientRect()
      }

      const action = under.closest<HTMLElement>('a[href], button:not(:disabled), summary')
      showCursor(action)
      overlay.style.transform = 'translate3d(' + clientX + 'px,' + clientY + 'px,0)'
      overlay.dataset.pointer = action ? 'action' : 'surface'

      if (card && cardBounds) {
        const x = (clientX - cardBounds.left) / cardBounds.width - .5
        const y = (clientY - cardBounds.top) / cardBounds.height - .5
        card.style.setProperty('--tilt-x', Math.max(-4, Math.min(4, -y * 8)) + 'deg')
        card.style.setProperty('--tilt-y', Math.max(-5, Math.min(5, x * 10)) + 'deg')
      }
      if (magnet && magnetBounds) {
        const x = clientX - magnetBounds.left - magnetBounds.width / 2
        const y = clientY - magnetBounds.top - magnetBounds.height / 2
        magnet.style.setProperty('--magnet-x', Math.max(-8, Math.min(8, x * .13)) + 'px')
        magnet.style.setProperty('--magnet-y', Math.max(-6, Math.min(6, y * .22)) + 'px')
      }
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !canHover.matches) {
        if (pending || overlay.hasAttribute('data-pointer')) clear()
        return
      }
      pointer = event
      if (!pending) pending = requestAnimationFrame(render)
    }

    document.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', clear)
    document.addEventListener('keydown', clear)
    window.addEventListener('scroll', clear, { capture: true, passive: true })
    window.addEventListener('resize', clear)
    window.addEventListener('blur', clear)
    return () => {
      document.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', clear)
      document.removeEventListener('keydown', clear)
      window.removeEventListener('scroll', clear, true)
      window.removeEventListener('resize', clear)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [enabled, layers])
}
