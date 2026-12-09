import { MoveUpRight } from 'lucide-react'
import { LazyMotion, domAnimation, m, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import type { PointerEvent } from 'react'
import { Link } from 'react-router'
import { ProductImage } from '@/ui'

export type InteractiveLink = {
  heading: string
  imgSrc: string
  subheading: string
  href: string
}

const MotionLink = m.create(Link)
const spring = { stiffness: 200, damping: 27 }

export function InteractiveHoverLinks({ links, title }: { links: InteractiveLink[]; title: string }) {
  if (!links.length) return null

  return (
    <LazyMotion features={domAnimation} strict>
      <section id="destaques" className="showcase page-width" aria-labelledby="hover-collection-title" tabIndex={-1}>
        <h2 id="hover-collection-title" data-reveal="rise">{title}<span>.</span></h2>
        <ul className="showcase-grid" data-count={links.length} data-reveal-group>
          {links.map(link => <li key={link.href} data-reveal="scale"><HoverLink {...link} /></li>)}
        </ul>
      </section>
    </LazyMotion>
  )
}

function HoverLink({ heading, subheading, imgSrc, href }: InteractiveLink) {
  const reduced = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const offsetX = useSpring(x, spring)
  const offsetY = useSpring(y, spring)

  function move(event: PointerEvent<HTMLAnchorElement>) {
    if (reduced || event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    x.set(event.clientX - rect.left - rect.width / 2)
    y.set(event.clientY - rect.top - rect.height / 2)
  }

  function reset() {
    x.set(0)
    y.set(0)
  }

  return (
    <MotionLink to={href} className="showcase-card" onPointerMove={move} onPointerLeave={reset}
      initial="resting" whileHover="active" whileFocus="active">
      <m.div className="showcase-photo" aria-hidden="true"
        variants={{ resting: { scale: 1 }, active: { scale: reduced ? 1 : 1.055 } }} transition={spring}>
        <ProductImage path={imgSrc} name=""/>
      </m.div>
      <m.span className="showcase-highlight" aria-hidden="true" style={{ x: offsetX, y: offsetY }}/>
      <div className="showcase-caption">
        <div><strong>{heading}</strong><span>{subheading}</span></div>
        <span className="showcase-arrow" aria-hidden="true"><MoveUpRight size={21}/></span>
      </div>
    </MotionLink>
  )
}
