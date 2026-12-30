// Adapted from bilalgursen/liquid-glass glass-tab-bar.tsx, 64e8148 (MIT).
// Vue owns the tab list, pointer capture and selection. The original GlassLayer,
// GlassTabBar motion, paint passes and shader run against that same DOM.
import { h, render } from 'preact'
import { createPortal } from 'preact/compat'
import { drawAround, drawDom } from './vendor/liquid-glass/dom-snapshot'
import { getGlassEngine, rgbCss, settled, surfaceColorOf, type GlassView, type Rgb } from './vendor/liquid-glass/engine'
import { GlassLayer, stretchGlass } from './vendor/liquid-glass/glass-layer'
import { paintOptions } from './vendor/liquid-glass/glass-lens'
import { faceOf } from './vendor/liquid-glass/glass-surface'
import { TAB_BAR, createTabBarMotion, type TabBarFrame, type TabBarSize } from './vendor/liquid-glass/glass-tab-bar-motion'
import { fallbackLens } from './fallback-lens'

/** The kit's own glass, as Button Group wears it. A press lights the bar as it lights a button, only less (FLASH, of the engine's GLOW); the soft white light under it (LIGHT) is the lens's: lit from the bar, half the row would go white. */
const OPTICS = { pointerLight: false }
/** This much of a button's light under a press: the bar is long, and at the whole of it the row turns grey on a dark page. */
const FLASH = 0.25
/** The lens is shaded as Tabs' lens is when it is open (GlassLens): this share of the shader's first lens. */
const SHADE = (80 * 1.35) / 120

const PILL_OVER = 4
/** The bar's canvas keeps room for this much stretch. */
const STRETCH = 0.18
/** The page is pictured this far round the lens's canvas (px): what a pulled bar comes over. */
const ROOM = 40
/** The lens's canvas past the bar: at its sides, above it, and below it for its shadow (px). */
const PAD = { x: 32, top: 20, bottom: 44 }
/** From here on the lens covers what is under it, and the tabs read as unchosen around it. */
const COVERS = 0.25

export function mountTabBar(host: HTMLElement, pill: HTMLElement, canvas: HTMLCanvasElement,
  size: TabBarSize, selected: number, ultra: boolean, duration: number) {
  const ctx = canvas.getContext('2d')!
  // A scrollable strip has no fixed background in its own coordinate system.
  const overflow = host.hasAttribute('data-overflow')
  let engine = overflow ? null : getGlassEngine()
  const lensGlass = ultra ? 'liquid' : 'frosted'
  const region = host.parentElement!
  const motion = createTabBarMotion(size, Math.max(0, selected))
  const radius = parseFloat(getComputedStyle(pill).borderTopLeftRadius)
  let now: TabBarFrame | null = null
  let stopDriving: (() => void) | null = null
  let fallback: ReturnType<typeof fallbackLens> | undefined
  let sampledLeft = -1
  function software(f: TabBarFrame) {
    fallback ??= fallbackLens(host, canvas, ctx, ultra)
    if (labels.stale || sampledLeft !== host.scrollLeft) {
      sampledLeft = host.scrollLeft
      takeLabels()
    }
    fallback.paint(f, pillHeight(f), labels.canvas)
  }

  // What the lens shows: the page behind the bar and the tabs, each pictured once a press.
  const page = { canvas: document.createElement('canvas'), stale: true }
  /** (`shown`: they have been handed to the engine since they were taken.) */
  const labels = { canvas: document.createElement('canvas'), stale: true, shown: false }
  let surface: Rgb = [1, 1, 1]
  let pillColor = ''
  const dprNow = () => Math.min(window.devicePixelRatio || 1, 2)
  const fit = (c: HTMLCanvasElement, w: number, h: number) => {
    const dpr = dprNow()
    c.width = Math.max(1, Math.round(w * dpr))
    c.height = Math.max(1, Math.round(h * dpr))
    const x = c.getContext('2d')!
    x.setTransform(dpr, 0, 0, dpr, 0, 0)
    return x
  }
  /** Where the bar rests in the window, its pull left out. */
  const restAt = () => {
    const r = host.getBoundingClientRect()
    return { left: r.left + r.width / 2 - (now?.bar.x ?? 0) - size.w / 2, top: r.top + r.height / 2 - (now?.bar.y ?? 0) - size.h / 2 }
  }
  const takePage = () => {
    page.stale = false
    const s = engine!.resolveColor(surfaceColorOf(host.parentElement))
    surface = [s[0], s[1], s[2]]
    const x = PAD.x + ROOM
    const y = PAD.bottom + ROOM
    const at = restAt()
    const pc = fit(page.canvas, size.w + 2 * x, size.h + 2 * y)
    pc.fillStyle = rgbCss(surface)
    pc.fillRect(0, 0, size.w + 2 * x, size.h + 2 * y)
    drawDom(pc, region, {
      origin: { left: at.left - x, top: at.top - y },
      region: { left: at.left - x, top: at.top - y, right: at.left + size.w + x, bottom: at.top + size.h + y },
      skip: (el) => el === host || el.hasAttribute('data-glass-skip'),
      onStale: () => {
        page.stale = true
        again()
      },
    })
  }
  const takeLabels = () => {
    labels.stale = labels.shown = false
    const st = getComputedStyle(pill)
    const accent = st.color
    pillColor = st.backgroundColor
    const lc = fit(labels.canvas, host.offsetWidth, size.h)
    // The tabs are read as they are laid out, not as the bar is stretched on this frame.
    const { translate, scale } = host.style
    host.style.translate = host.style.scale = ''
    paintOptions(engine ? lc : null, engine ? null : lc, host, accent, () => accent, () => {
      labels.stale = true
      again()
    })
    host.style.translate = translate
    host.style.scale = scale
  }
  const again = () => {
    view.repaint = true
    engine?.wake()
  }

  const clearPill = () => {
    for (const name of ['left', 'right', 'top', 'bottom', 'width', 'height', 'opacity']) pill.style.removeProperty(name)
  }
  const stop = () => {
    stopDriving?.()
    stopDriving = null
    now = null
    clearPill()
    host.style.translate = host.style.scale = ''
    delete host.dataset.glassMoving
    canvas.style.opacity = '0'
    canvas.style.visibility = 'hidden'
    if (overflow) canvas.style.left = '0'
    stretchGlass(host, 1, 1, STRETCH)
    view.dirty = true
    engine?.wake()
  }
  /** One frame of the motion, before any glass is measured or drawn. */
  const step = (dt: number) => {
    const f = motion.step(dt / duration)
    if (!f.moving) {
      stop()
      return false
    }
    now = f
    const { bar, lens, up } = f
    host.style.translate = `${bar.x.toFixed(3)}px ${bar.y.toFixed(3)}px`
    host.style.scale = `${bar.sx.toFixed(5)} ${bar.sy.toFixed(5)}`
    stretchGlass(host, bar.sx, bar.sy, STRETCH)
    const h = pillHeight(f)
    pill.style.left = `${(lens.x - lens.w / 2).toFixed(2)}px`
    pill.style.right = 'auto'
    pill.style.top = `${((size.h - h) / 2).toFixed(2)}px`
    pill.style.bottom = 'auto'
    pill.style.width = `${lens.w.toFixed(2)}px`
    pill.style.height = `${h.toFixed(2)}px`
    pill.style.opacity = engine ? (1 - up).toFixed(3) : '1'
    canvas.style.visibility = 'visible'
    canvas.style.opacity = Math.min(1, up / COVERS).toFixed(3)
    if (up >= COVERS) host.dataset.glassMoving = ''
    else delete host.dataset.glassMoving
    return true
  }
  const pillHeight = (f: TabBarFrame) => (size.h - 2 * PILL_OVER + f.lens.grow) * f.lens.sy
  const run = () => {
    if (engine) {
      stopDriving ??= engine.drive(step)
      engine.wake()
    } else if (!stopDriving) {
      let frame = 0, last = 0
      const tick = (t: number) => {
        if (!step(last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60)) return
        last = t
        if (now && now.up > 0.002) software(now)
        frame = requestAnimationFrame(tick)
      }
      stopDriving = () => cancelAnimationFrame(frame)
      frame = requestAnimationFrame(tick)
    }
  }

  const view: GlassView = {
    canvas,
    ctx,
    dirty: false,
    visible: true,
    step: (_, still) => {
      if (still && now) {
        motion.release(false)
        motion.rest(motion.selected)
        stop()
      }
      return !!now
    },
    lens: () => {
      const f = now
      if (!f || f.up < 0.002) return null
      const { bar, lens, up } = f
      const h = pillHeight(f)
      // Shaded as GlassLens is when open: designed for a lens 120 units tall over an option of 80.
      const unit = (size.h - 2 * PILL_OVER) / 80
      const width = size.w + 2 * PAD.x
      const height = size.h + PAD.top + PAD.bottom
      const at = restAt()
      return {
        left: -PAD.x,
        top: -PAD.top,
        width,
        height,
        unit,
        cx: PAD.x + lens.x,
        cy: PAD.top + size.h / 2,
        hx: lens.w / 2,
        hy: h / 2,
        radius: Math.min(999, radius + lens.grow / 2),
        bodyX: 0,
        face: lensGlass === 'frosted' ? faceOf(lensGlass, lens.w, h, host.dataset.glassTone === 'dark') : undefined,
        bevel: 62 * SHADE,
        shadow: 0.12,
        shadowSoftness: 34 * SHADE,
        shadowOffset: 22 * SHADE,
        cursorLight: true,
        pointerLight: true,
        strength: Math.max(up, 1e-4),
        color: surface,
        surface,
        edgeClear: 0,
        refraction: {
          paint: (back, front, kept) => {
            if (page.stale) takePage()
            if (labels.stale) takeLabels()
            back.translate(PAD.x, PAD.top)
            const { w, h: tall } = size
            // The page and the bar's glass are not stretched with the host: undone here, as on the bar's own canvas.
            back.save()
            back.translate(w / 2, tall / 2)
            back.scale(1 / bar.sx, 1 / bar.sy)
            back.translate(-w / 2, -tall / 2)
            back.drawImage(page.canvas, -bar.x - PAD.x - ROOM, -bar.y - PAD.bottom - ROOM, w + 2 * (PAD.x + ROOM), tall + 2 * (PAD.bottom + ROOM))
            const glass = host.querySelector<HTMLCanvasElement>(':scope > canvas:not(.ny-lens)')
            if (glass && glass !== canvas && glass.width > 1) back.drawImage(settled(glass), parseFloat(glass.style.left), parseFloat(glass.style.top), parseFloat(glass.style.width), parseFloat(glass.style.height))
            back.restore()
            if (up < 1) {
              back.globalAlpha = 1 - up
              back.fillStyle = pillColor
              back.beginPath()
              back.roundRect(lens.x - lens.w / 2, (tall - h) / 2, lens.w, h, Math.min(lens.w, h) / 2)
              back.fill()
              back.globalAlpha = 1
            }
            // The labels are bent by themselves: the lens magnifies them, and not the bar. They
            // stay where they are while it moves: painted once a press, and not once a frame.
            if (kept && labels.shown) return 'back'
            labels.shown = true
            front.translate(PAD.x, PAD.top)
            front.drawImage(labels.canvas, 0, 0, w, tall)
          },
          refract: 0,
          magnify: 0,
          dispersion: 0,
          tab: { lift: Math.max(up, 1e-4), size: f.size, zoom: 1 + TAB_BAR.magnify * f.size, dark: host.dataset.glassTone === 'dark' },
          blurCenter: 0,
          blurEdge: 0,
          frost: 0,
        },
        // What the lens's rim mirrors: the page around the bar.
        reflection: {
          height: size.h,
          paint: (around, reach) => {
            drawAround(around, region, { left: at.left - PAD.x, top: at.top - PAD.top, width, height }, reach, {
              skip: (el) => el === canvas || el.hasAttribute('data-glass-skip'),
              onStale: again,
            })
          },
        },
        screenX: at.left + bar.x + size.w / 2 + (lens.x - size.w / 2) * bar.sx,
        screenY: at.top + bar.y + size.h / 2,
      }
    },
    lost: () => {
      stop()
      engine?.remove(view)
      engine = null
      if (motion.held) run()
    },
  }

  // Portal only the upstream surface. Vue retains its real buttons, focus,
  // ARIA, event handlers and form ownership. Do not sample the outer school DOM.
  const portal = engine && document.createElement('div')
  if (portal && engine) {
    region.setAttribute('data-ny-backdrop', '')
    host.setAttribute('data-glass-host', '')
    render(createPortal(h(GlassLayer, {
      surface: ultra ? 'hybrid' : 'frosted', backdrop: '[data-ny-backdrop]',
      floating: true, swell: false, pull: false, flash: FLASH,
      slack: { x: ROOM, y: ROOM, fixedWidth: true }, optics: OPTICS,
    }), host), portal)
    engine.add(view)
    engine.prepare(lensGlass === 'frosted' ? ['face', 'tab', 'lit'] : ['tab', 'lit'])
    stretchGlass(host, 1, 1, STRETCH)
  }

  return {
    press(x: number, y: number) {
      if (!motion.press({x, y})) return
      labels.stale = page.stale = true
      run()
    },
    move(x: number, y: number) {
      motion.move({x, y})
    },
    release(choose: boolean) {
      const i = motion.release(choose)
      if (now) run()
      return i
    },
    select(i: number) {
      if (i < 0 || motion.held || i === motion.selected) return
      labels.stale = true
      motion.select(i)
      run()
    },
    dispose() {
      stop()
      engine?.remove(view)
      if (portal) render(null, portal)
      host.removeAttribute('data-glass-host')
      fallback?.dispose()
      canvas.width = canvas.height = 0
      canvas.style.width = canvas.style.height = '0'
    },
  }
}
