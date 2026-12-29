import {h} from 'vue'
import {current,speed} from './preferences.js'
import {blockClick} from './pan.js'

// A single pressed lens per shadow tree. Encode inward normals in R/G only
// along the rounded lip: the middle must leave the small CJK labels readable.
const lenses=new WeakMap()
function refract(el,width,height){
  const root=el.getRootNode()
  let lens=lenses.get(root)
  if(!lens){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('aria-hidden','true')
    svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none'
    svg.innerHTML='<filter id="ny-lip" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feImage preserveAspectRatio="none" result="normals"/><feDisplacementMap in="SourceGraphic" in2="normals" xChannelSelector="R" yChannelSelector="G" scale="13"/></filter>'
    root.append(svg)
    lens={map:svg.querySelector('feImage')}
    lenses.set(root,lens)
  }
  const w=Math.round(width),h=Math.round(height)
  if(lens.w===w&&lens.h===h)return
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const pixels=ctx.createImageData(w,h),r=Math.min(w,h)/2
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=Math.max(0,x+.5-w+r)+Math.min(0,x+.5-r)
    const dy=Math.max(0,y+.5-h+r)+Math.min(0,y+.5-r)
    const distance=Math.hypot(dx,dy)
    const bend=distance?Math.pow(Math.max(0,1-(r-distance)/Math.min(9,r)),2)/distance:0
    pixels.data[k++]=128-112*dx*bend
    pixels.data[k++]=128-112*dy*bend
    pixels.data[k++]=0
    pixels.data[k++]=255
  }
  ctx.putImageData(pixels,0,0)
  lens.map.setAttribute('width',w)
  lens.map.setAttribute('height',h)
  lens.map.setAttribute('href',canvas.toDataURL())
  lens.w=w;lens.h=h
}

const mounted=new WeakMap()
const itemButton=item=>item.matches('button')?item:item.querySelector('button')
function mount({el}){
  let items=[],stops=[],selected,press,layoutFrame,railWidth
  const toggle=el.classList.contains('ny-toggle')
  const pocket=el.classList.contains('ny-pocket')
  const set=(name,value)=>el.style.setProperty('--'+name,value)
  const position=(x,width)=>{set('at',x+'px');set('thumb',width+'px')}
  function reveal(i){
    const stop=stops[i]
    if(!stop)return
    const left=stop.x-4,right=stop.x+stop.width+4-el.clientWidth
    if(left<el.scrollLeft)el.scrollLeft=left
    else if(right>el.scrollLeft)el.scrollLeft=right
  }
  function layout(resized=false){
    if(press)return
    const enabled=!pocket||getComputedStyle(el).display==='flex'
    if(!items.length||!enabled||!el.clientWidth){el.removeAttribute('data-ready');return}
    let active=toggle?Number(el.getAttribute('aria-checked')==='true'):items.findIndex(item=>itemButton(item).getAttribute('aria-pressed')==='true')
    const fallback=active<0
    if(fallback)active=items.findIndex(item=>item.classList.contains('today'))
    el.toggleAttribute('data-today',fallback)
    el.toggleAttribute('data-highlight',active>=0)
    const changed=selected!==items[active]
    if(!resized&&!changed&&el.hasAttribute('data-ready'))return
    stops=items.map(item=>({x:item.offsetLeft,width:item.offsetWidth}))
    const last=stops.at(-1)
    // Transforms on the lens temporarily expand scrollWidth; measure the
    // buttons instead so an edge press never changes the next gesture.
    el.toggleAttribute('data-overflow',!toggle&&last.x+last.width+4>el.clientWidth+1)
    selected=items[active]
    if(!el.hasAttribute('data-ready')||el.clientWidth!==railWidth){
      railWidth=el.clientWidth
      el.toggleAttribute('data-ready',true)
      el.removeAttribute('data-placed')
      cancelAnimationFrame(layoutFrame)
      layoutFrame=requestAnimationFrame(()=>el.toggleAttribute('data-placed',true))
    }
    // A search can leave every category unselected while the school is
    // still populating the rail. Gestures and keys still need its new stops.
    if(selected){
      const {x,width}=stops[active]
      position(x,width)
      if(changed||resized)reveal(active)
    }
  }
  const observer=new ResizeObserver(()=>layout(true))
  function update(){
    const next=Array.from(el.querySelectorAll(':scope > button,:scope > .work-tab,:scope > .ny-stop,:scope > .opened > button'))
    const changed=items.length!==next.length||items.some((item,i)=>next[i]!==item)
    if(changed){
      if(press)finish()
      observer.disconnect()
      observer.observe(el)
      items=next
      for(const item of items)observer.observe(item)
    }
    layout(changed)
  }
  function choose(i,keyboard=false){
    if(toggle){if(selected!==items[i])el.click();return}
    const btn=itemButton(items[i])
    if(keyboard){btn.focus({preventScroll:true});reveal(i)}
    if(btn.getAttribute('aria-pressed')!=='true')btn.click()
  }
  function key(e){
    if(e.altKey||e.ctrlKey||e.metaKey||press||!el.hasAttribute('data-ready'))return
    if(toggle&&(e.key==='Enter'||e.key===' ')){
      e.preventDefault();e.stopPropagation()
      if(!e.repeat)el.click()
      return
    }
    const i=toggle?items.indexOf(selected):items.findIndex(item=>itemButton(item)===e.target)
    if(i<0)return
    const next={Home:0,End:items.length-1,ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(items.length-1,i+1)}[e.key]
    if(next==null)return
    e.preventDefault();e.stopPropagation();choose(next,true)
  }
  function down(e){
    if(e.button!==0||!e.isPrimary||press||el.disabled||!el.hasAttribute('data-ready'))return
    const i=toggle?items.indexOf(selected):items.findIndex(item=>itemButton(item).contains(e.target))
    // A long strip has two gestures: drag its selected thumb, or pan anywhere else.
    if(i<0||(items[i]!==selected&&el.hasAttribute('data-overflow')))return
    const ctrl=new AbortController(),opts={capture:true,signal:ctrl.signal}
    const x=e.clientX
    press={id:e.pointerId,start:x,y:e.clientY,last:x,time:e.timeStamp,i,ctrl,velocity:0,scroll:el.scrollLeft}
    if(current.glass!=='off'){
      if(current.glass==='ultra')refract(el,stops[i].width,items[i].offsetHeight)
      el.dataset.lift=current.glass
    }
    window.addEventListener('pointermove',move,{...opts,passive:false})
    window.addEventListener('pointerup',up,opts)
    window.addEventListener('pointercancel',cancel,opts)
    window.addEventListener('lostpointercapture',cancel,opts)
    window.addEventListener('blur',blur,{signal:ctrl.signal})
    window.addEventListener('keydown',escape,opts)
  }
  function follow(e){
    const {start,i,scroll}=press
    const center=stops[i].x+stops[i].width/2+e.clientX-start+el.scrollLeft-scroll
    let next=0
    for(let k=1;k<stops.length;k++){
      if(center<(stops[k-1].x+stops[k-1].width+stops[k].x)/2)break
      next=k
    }
    return {center,next}
  }
  function move(e){
    if(e.pointerId!==press.id)return
    if(!press.drag){
      const dx=Math.abs(e.clientX-press.start),dy=Math.abs(e.clientY-press.y)
      if(Math.max(dx,dy)<5)return
      if(dx<dy){finish();return}
      press.drag=true
      el.toggleAttribute('data-highlight',true)
      el.toggleAttribute('data-sliding',true)
      if(el.hasPointerCapture(e.pointerId)||e.isTrusted)el.setPointerCapture(e.pointerId)
    }
    e.preventDefault()
    const {center,next}=follow(e),width=stops[next].width
    const x=center-width/2,left=stops[0].x,last=stops.at(-1),right=last.x+last.width-width
    const clamped=Math.max(left,Math.min(right,x))
    const lift=!!el.dataset.lift
    position(clamped+(lift?9*Math.tanh((x-clamped)/35):0),width)
    if(lift){
      const v=(e.clientX-press.last)/Math.max(8,e.timeStamp-press.time)
      press.velocity=.5*press.velocity+.5*v
      const stretch=speed?Math.min(Math.abs(press.velocity)*.065,.19):0
      set('stretch',1.06+stretch);set('rise',1.12-stretch*.6)
      set('shine',Math.max(15,Math.min(85,50+15*press.velocity))+'%')
      press.last=e.clientX;press.time=e.timeStamp
    }
    if(press.over!==items[next]){
      press.over?.removeAttribute('data-over')
      press.over=items[next];press.over.setAttribute('data-over','')
    }
  }
  function up(e){
    if(e.pointerId!==press.id)return
    const next=press.drag?follow(e).next:-1
    finish(false)
    if(next>=0)choose(next)
  }
  function escape(e){
    if(e.key!=='Escape')return
    e.preventDefault();e.stopImmediatePropagation();finish()
  }
  function blur(){finish()}
  function cancel(e){
    // Transferring implicit touch capture from a child is not a cancellation.
    if(e.pointerId===press.id&&(e.type==='pointercancel'||e.composedPath()[0]===el))finish()
  }
  function finish(cancelled=true){
    if(!press)return
    if(press.drag||cancelled)blockClick(press.id)
    press.ctrl.abort()
    if(el.hasPointerCapture(press.id))el.releasePointerCapture(press.id)
    press.over?.removeAttribute('data-over')
    press=null
    delete el.dataset.lift;el.removeAttribute('data-sliding')
    for(const name of ['stretch','rise','shine'])el.style.removeProperty('--'+name)
    layout(true)
  }
  function dispose(){
    finish();observer.disconnect();cancelAnimationFrame(layoutFrame)
    el.removeEventListener('pointerdown',down);el.removeEventListener('keydown',key)
    mounted.delete(el)
  }
  mounted.set(el,{update,dispose})
  el.addEventListener('pointerdown',down);el.addEventListener('keydown',key)
  update()
}

const lifecycle={onVnodeMounted:mount,onVnodeUpdated:({el})=>mounted.get(el)?.update(),onVnodeBeforeUnmount:({el})=>mounted.get(el)?.dispose()}
export function rail(className,label,children){
  const nav=className==='ny-pocket'
  return h(nav?'nav':'div',{...lifecycle,key:'ny-rail-'+className,class:'ny-rail '+className,role:nav?undefined:'group','aria-label':label},children)
}
export function toggle(name,on,disabled,change){
  return h('button',{...lifecycle,type:'button',class:'ny-toggle',role:'switch',disabled,'aria-label':name,'aria-checked':on,'aria-disabled':disabled,onClick:()=>change(!on)},[h('span',{class:'ny-stop'}),h('span',{class:'ny-stop'})])
}
