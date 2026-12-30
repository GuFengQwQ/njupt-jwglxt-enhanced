// Firefox without accelerated WebGL and software-rendered Wine: the same
// TabBar motion drives rdev's shader-mode GlassFilter. Apply the filter to
// actual label pixels, not backdrop-filter:url(), unsupported in Firefox.
import { h, render } from 'preact'
import { GlassFilter, generateShaderDisplacementMap } from './vendor/liquid-glass-react/glass-filter'
import { surfaceColorOf } from './vendor/liquid-glass/engine'
import { TAB_BAR, type TabBarFrame } from './vendor/liquid-glass/glass-tab-bar-motion'

let serial = 0
export function fallbackLens(host: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, ultra: boolean) {
  const defs = document.createElement('span')
  defs.setAttribute('data-glass-skip', '')
  const id = 'ny-optics-' + ++serial
  host.appendChild(defs)
  const background = surfaceColorOf(host.parentElement)
  const track = getComputedStyle(host).backgroundColor
  let map = ''
  function paint(f: TabBarFrame, height: number, labels: HTMLCanvasElement) {
    const { lens } = f
    const width = Math.max(1, lens.w)
    if (!map) {
      map = generateShaderDisplacementMap(Math.round(width), Math.round(height))
      render(h(GlassFilter, {id, mode: 'shader', shaderMapUrl: map,
        displacementScale: ultra ? 70 : 25, aberrationIntensity: 2}), defs)
      canvas.style.filter = 'url(#' + id + ')'
      // Clip after the displacement pass, as in rdev's overflow-hidden shell.
      // A pre-filter canvas border-radius alone leaves square RGB fringes.
      canvas.style.clipPath = 'inset(0 round 999px)'
      host.setAttribute('data-glass-filter', '')
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.ceil(width * dpr)
      canvas.height = Math.ceil(height * dpr)
    }
    const x = lens.x - host.scrollLeft
    const y = host.offsetHeight / 2
    const zoom = 1 + TAB_BAR.magnify * f.size
    const style = canvas.style
    style.left = lens.x - width / 2 + 'px'
    style.top = y - height / 2 + 'px'
    style.width = width + 'px'
    style.height = height + 'px'
    // Limit the sample to this rail, including when the strip is scrolled.
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = track
    ctx.fillRect(0, 0, width, height)
    ctx.translate(width / 2, height / 2)
    ctx.scale(zoom, zoom)
    ctx.drawImage(labels, -x, -y, host.offsetWidth, host.offsetHeight)
  }
  return { paint, dispose() {
    render(null, defs)
    defs.remove()
    canvas.style.removeProperty('filter')
    canvas.style.removeProperty('clip-path')
    host.removeAttribute('data-glass-filter')
  } }
}
