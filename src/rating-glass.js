import {h,render} from 'preact'
import {GlassLayer} from './vendor/liquid-glass/glass-layer'
import {getGlassEngine} from './vendor/liquid-glass/engine'
import {current,speed} from './preferences.js'

// The Miuix slider retains sole ownership of values, keyboard and capture.
// Only its thumb is a GlassLayer; it samples the actual answer gradient.
export function ratingGlass(track){
  const thumb=track.querySelector('.m-slider__thumb')
  let active=false
  function sync(){
    const enabled=current.glass!=='off'&&!!speed&&track.getAttribute('aria-disabled')!=='true'
    if(!enabled||!getGlassEngine()){
      if(active)render(null,thumb)
      thumb.removeAttribute('data-glass-host')
      active=false
      return
    }
    active=true
    thumb.setAttribute('data-glass-host','')
    render(h(GlassLayer,{
      surface:current.glass==='ultra'?'clear':'hybrid',
      trigger:'.m-slider',backdrop:'.rail',live:true,pull:false
    }),thumb)
  }
  const measure=()=>{if(active)thumb.dispatchEvent(new Event('glass-measure'))}
  const moved=new MutationObserver(measure)
  moved.observe(thumb,{attributes:true,attributeFilter:['style']})
  window.addEventListener('ny-preferences',sync)
  sync()
  return ()=>{
    moved.disconnect()
    window.removeEventListener('ny-preferences',sync)
    if(active)render(null,thumb)
  }
}
