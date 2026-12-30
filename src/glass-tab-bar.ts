// Adapted from bilalgursen/liquid-glass glass-tab-bar.tsx, 64e8148 (MIT).
// Vue owns the stationary rail. Only its selected pill uses the upstream
// GlassTabBar motion, sampling passes and refractive shader.
import { drawAround } from './vendor/liquid-glass/dom-snapshot'
import { getGlassEngine, rgbCss, surfaceColorOf, type GlassView, type Rgb } from './vendor/liquid-glass/engine'
import { paintOptions } from './vendor/liquid-glass/glass-lens'
import { faceOf } from './vendor/liquid-glass/glass-surface'
import { TAB_BAR, createTabBarMotion, type TabBarFrame, type TabBarSize } from './vendor/liquid-glass/glass-tab-bar-motion'
import { fallbackLens } from './fallback-lens'

/** The lens is shaded as Tabs' lens is when it is open (GlassLens): this share of the shader's first lens. */
const SHADE = (80 * 1.35) / 120

const PILL_OVER = 4
/** The lens's canvas past the bar: at its sides, above it, and below it for its shadow (px). */
const PAD = { x: 32, top: 20, bottom: 44 }
/** From here on the lens covers what is under it, and the tabs read as unchosen around it. */
const COVERS = 0.25

export function mountTabBar(host: HTMLElement, pill: HTMLElement, canvas: HTMLCanvasElement,
  size: TabBarSize, selected: number, duration: number) {
  const ctx = canvas.getContext('2d')!
  // A scrollable strip has no fixed background in its own coordinate system.
  const overflow = host.hasAttribute('data-overflow')
  let engine = overflow ? null : getGlassEngine()
  const dark = getComputedStyle(host).colorScheme === 'dark'
  const track = getComputedStyle(host).backgroundColor
  const region = host.parentElement!
  const motion = createTabBarMotion(size, Math.max(0, selected))
  const radius = parseFloat(getComputedStyle(pill).borderTopLeftRadius)
  let now: TabBarFrame | null = null
  let stopDriving: (() => void) | null = null
  let fallback: ReturnType<typeof fallbackLens> | undefined
  let sampledLeft = -1
  function software(f: TabBarFrame) {
    fallback ??= fallbackLens(host, canvas, ctx)
    if (labels.stale || sampledLeft !== host.scrollLeft) {
      sampledLeft = host.scrollLeft
      takeLabels()
    }
    fallback.paint(f, pillHeight(f), labels.canvas)
  }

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
  const takeLabels = () => {
    labels.stale = labels.shown = false
    const st = getComputedStyle(pill)
    const accent = st.color
    pillColor = st.backgroundColor
    const lc = fit(labels.canvas, host.offsetWidth, size.h)
    paintOptions(engine ? lc : null, engine ? null : lc, host, accent, () => accent, () => {
      labels.stale = true
      again()
    })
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
    // The school may have vetoed activation. The next press must always start
    // from the selection it actually confirmed, not the previous tap target.
    if (!motion.held && selected >= 0 && selected !== motion.selected) motion.rest(selected)
    delete host.dataset.glassMoving
    canvas.style.opacity = '0'
    canvas.style.visibility = 'hidden'
    if (overflow) canvas.style.left = '0'
    view.dirty = true
    engine?.wake()
  }
  // The shared compositor caps its dt at 33 ms. Use elapsed time for the
  // analytical lens springs so a throttled tab cannot replay stale positions.
  let last = 0
  const step = () => {
    const time = performance.now()
    const f = motion.step((time - last) / (1000 * duration))
    last = time
    if (!f.moving) {
      stop()
      return false
    }
    now = f
    const { lens, up } = f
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
    if (!stopDriving) last = performance.now()
    if (engine) {
      stopDriving ??= engine.drive(step)
      engine.wake()
    } else if (!stopDriving) {
      let frame = 0
      const tick = () => {
        if (!step()) return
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
      const { lens, up } = f
      const h = pillHeight(f)
      // Shaded as GlassLens is when open: designed for a lens 120 units tall over an option of 80.
      const unit = (size.h - 2 * PILL_OVER) / 80
      const width = size.w + 2 * PAD.x
      const height = size.h + PAD.top + PAD.bottom
      const at = host.getBoundingClientRect()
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
        face: faceOf('frosted', lens.w, h, dark),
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
            if (labels.stale) takeLabels()
            back.translate(PAD.x, PAD.top)
            const { w, h: tall } = size
            // Paint the fixed, solid rail directly. A captured page would replay
            // stale cells when switching from one day to the whole timetable.
            back.fillStyle = rgbCss(surface)
            back.fillRect(-PAD.x, -PAD.top, width, height)
            back.fillStyle = track
            back.beginPath()
            back.roundRect(0, 0, w, tall, tall / 2)
            back.fill()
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
          tab: { lift: Math.max(up, 1e-4), size: f.size, zoom: 1 + TAB_BAR.magnify * f.size, dark },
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
        screenX: at.left + lens.x,
        screenY: at.top + size.h / 2,
      }
    },
    lost: () => {
      stop()
      engine?.remove(view)
      engine = null
      if (motion.held) run()
    },
  }

  if (engine) {
    const rgb = engine.resolveColor(surfaceColorOf(region))
    surface = [rgb[0], rgb[1], rgb[2]]
    engine.add(view)
    engine.prepare(['face', 'tab', 'lit'])
  }

  // A quick tap can change --at before the first animation frame. Keep the
  // previous pill in place until the first sample, including keyboard jumps.
  function pin() {
    const slot = size.slots[motion.selected]
    if (now || !slot) return
    pill.style.left = slot.x - slot.w / 2 + 'px'
    pill.style.width = slot.w + 'px'
  }
  return {
    press(x: number, y: number) {
      if (!motion.press({x, y})) return
      pin()
      labels.stale = true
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
      selected = i
      if (i < 0 || motion.held || i === motion.selected) return
      pin()
      labels.stale = true
      motion.select(i)
      run()
    },
    dispose() {
      stop()
      engine?.remove(view)
      fallback?.dispose()
      canvas.width = canvas.height = 0
      canvas.style.width = canvas.style.height = '0'
    },
  }
}
