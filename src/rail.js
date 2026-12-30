import {h} from 'vue'
import {current,speed} from './preferences.js'
import {blockClick} from './pan.js'
import {LIGHT} from './vendor/liquid-glass/engine'
import {mountTabBar} from './glass-tab-bar'
import {mountSwitch} from './glass-switch.js'

const mounted=new WeakMap()
const {rise,fade}=LIGHT
function syncLight(){
  LIGHT.on=!!speed&&current.glass!=='off'
  LIGHT.rise=rise*(speed||1)
  LIGHT.fade=fade*(speed||1)
}

function mount({el,native}){
  const itemButton=native?.button??(item=>item)
  const selection=native?.selection??(items=>items.findIndex(item=>item.getAttribute('aria-pressed')==='true'))
  const locked=item=>{
    if(!native)return false
    const control=itemButton(item)
    return !control?.checkVisibility({visibilityProperty:true})||item.matches('.disabled,[aria-disabled=true]')||
      control.matches(':disabled,[aria-disabled=true],.disabled,:has(input:disabled)')
  }
  const isSwitch=el.classList.contains('ny-toggle')
  const control=isSwitch?mountSwitch(el):null
  const pocket=el.classList.contains('ny-pocket')
  const pill=el.querySelector('[data-glass-highlight]'),canvas=el.querySelector('.ny-lens')
  let items=[],stops=[],selected,press,glass,layoutFrame,railWidth,railHeight
  const position=(x,width)=>{
    el.style.setProperty('--at',x+'px')
    el.style.setProperty('--thumb',width+'px')
  }
  function reveal(i){
    const stop=stops[i]
    if(!stop||!el.hasAttribute('data-overflow'))return
    const left=stop.x-4,right=stop.x+stop.width+4-el.clientWidth
    if(left<el.scrollLeft)el.scrollLeft=left
    else if(right>el.scrollLeft)el.scrollLeft=right
  }
  function detach(){
    glass?.dispose()
    glass=null
  }
  function layout(resized=false){
    if(press||isSwitch)return
    const width=el.clientWidth,height=el.clientHeight
    if(!items.length||!width||!height||pocket&&getComputedStyle(el).display!=='flex'){
      detach()
      el.removeAttribute('data-ready')
      return
    }
    let active=selection(items)
    if(native)items.forEach((item,i)=>item.toggleAttribute('data-ny-chosen',i===active))
    const fallback=active<0
    if(fallback)active=items.findIndex(item=>item.classList.contains('today'))
    el.toggleAttribute('data-today',fallback)
    el.toggleAttribute('data-highlight',active>=0)
    const changed=selected!==items[active]
    const first=!el.hasAttribute('data-ready')
    if(!first&&!resized&&!changed)return
    const measured=items.map(item=>({x:item.offsetLeft,width:item.offsetWidth}))
    const reflow=first||railWidth!==width||railHeight!==height||stops.length!==measured.length||
      measured.some(({x,width},i)=>stops[i].x!==x||stops[i].width!==width)
    stops=measured
    selected=items[active]
    // The upstream canvas extends beyond the track. Only actual option widths
    // decide whether it needs to scroll, never its shadow or its stretched size.
    const last=stops.at(-1),end=last.x+last.width+4
    el.toggleAttribute('data-overflow',end>width+1)
    if(reflow){
      detach()
      railWidth=width;railHeight=height
      el.toggleAttribute('data-ready',true)
      el.removeAttribute('data-placed')
      cancelAnimationFrame(layoutFrame)
      layoutFrame=requestAnimationFrame(()=>el.toggleAttribute('data-placed',true))
    }
    if(selected){
      const {x,width}=stops[active]
      position(x,width)
      if(changed||resized)reveal(active)
    }
    if(!glass&&current.glass!=='off'&&speed){
      const slots=stops.map(({x,width})=>({x:x+width/2,w:width}))
      glass=mountTabBar(el,pill,canvas,{w:Math.max(width,end),h:height,slots},active,speed)
    }else if(changed)glass?.select(active)
  }
  const observer=isSwitch?null:new ResizeObserver(()=>layout(true))
  function update(){
    if(isSwitch){control.update();return}
    const next=native?.items??Array.from(el.querySelectorAll(':scope > button'))
    const changed=items.length!==next.length||items.some((item,i)=>next[i]!==item)
    if(changed){
      if(press)finish(undefined,false)
      observer.disconnect()
      observer.observe(el)
      items=next
      for(const item of items)observer.observe(item)
    }
    layout(changed)
  }
  function preferences(){
    syncLight()
    if(isSwitch)return
    if(press)finish()
    detach()
    el.dataset.material=current.glass
    layout(true)
  }
  function choose(i,keyboard=false){
    if(isSwitch){if((el.getAttribute('aria-checked')==='true')!==Boolean(i))el.click();return}
    if(locked(items[i]))return
    // Firefox can drop the label's forwarded activation after a mouse drag.
    const btn=itemButton(items[i])
    const target=btn.querySelector('input[type=radio]')||btn
    if(keyboard){
      target.focus({preventScroll:true});reveal(i)
    }
    if(selection(items)!==i)target.click()
  }
  function key(e){
    if(e.altKey||e.ctrlKey||e.metaKey||press||!isSwitch&&!el.hasAttribute('data-ready'))return
    if(isSwitch&&(e.key==='Enter'||e.key===' ')){
      e.preventDefault();e.stopPropagation()
      if(!e.repeat)el.click()
      return
    }
    const i=isSwitch?Number(el.getAttribute('aria-checked')==='true'):items.findIndex(item=>itemButton(item).contains(e.target))
    if(i<0)return
    const last=isSwitch?1:items.length-1
    let next={Home:0,End:last,ArrowLeft:i-1,ArrowRight:i+1}[e.key]
    if(next==null)return
    if(!isSwitch){
      const step=e.key==='Home'||e.key==='ArrowRight'?1:-1
      while(next>=0&&next<=last&&locked(items[next]))next+=step
    }
    if(next<0||next>last)return
    e.preventDefault();e.stopPropagation();choose(next,true)
  }
  function down(e){
    if(e.button!==0||!e.isPrimary||press||el.disabled||!isSwitch&&!el.hasAttribute('data-ready'))return
    const i=isSwitch?0:items.findIndex(item=>itemButton(item).contains(e.target))
    // On long strips, starting outside the selection pans the list instead.
    if(i<0||!isSwitch&&locked(items[i])||items[i]!==selected&&el.hasAttribute('data-overflow'))return
    const ctrl=new AbortController(),opts={capture:true,signal:ctrl.signal}
    const {left,top}=el.getBoundingClientRect()
    const x=isSwitch?e.clientX-left:stops[i].x+stops[i].width/2
    press={i,id:e.pointerId,start:e.clientX,y:e.clientY,ctrl,x,top,left,scroll:el.scrollLeft}
    if(isSwitch)control.press(x)
    else glass?.press(x,e.clientY-top)
    window.addEventListener('pointermove',move,{...opts,passive:false})
    window.addEventListener('pointerup',up,opts)
    window.addEventListener('pointercancel',cancel,opts)
    window.addEventListener('lostpointercapture',cancel,opts)
    window.addEventListener('blur',blur,{signal:ctrl.signal})
    window.addEventListener('keydown',escape,opts)
  }
  function follow(e){
    const center=press.x+e.clientX-press.start+el.scrollLeft-press.scroll
    let next=0
    while(next+1<stops.length&&center>=(stops[next].x+stops[next].width+stops[next+1].x)/2)next++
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
    if(isSwitch){control.move(e.clientX-press.left);return}
    const {center,next}=follow(e)
    if(glass){glass.move(center,e.clientY-press.top);return}
    const width=stops[next].width,last=stops.at(-1)
    position(Math.max(stops[0].x,Math.min(last.x+last.width-width,center-width/2)),width)
    if(press.over!==items[next]){
      press.over?.removeAttribute('data-over')
      press.over=items[next];press.over.setAttribute('data-over','')
    }
  }
  function up(e){
    if(e.pointerId!==press.id)return
    const next=finish(e)
    if(next!=null)choose(next)
  }
  function escape(e){
    if(e.key!=='Escape')return
    e.preventDefault();e.stopImmediatePropagation();finish()
  }
  function blur(){finish()}
  function cancel(e){
    if(e.pointerId===press.id&&(e.type==='pointercancel'||e.composedPath()[0]===el))finish()
  }
  function finish(e,relayout=true){
    if(!press)return
    const commit=!!(press.drag&&e)
    let next
    if(isSwitch)next=control.release(!commit,e&&e.clientX-press.left)
    else{
      if(commit){
        const {center,next:i}=follow(e)
        glass?.move(center,e.clientY-press.top)
        next=i
      }
      // A tap still gets its native click. Keep moving to the pressed option
      // during the gap between pointerup and Bootstrap/Vue selecting it.
      const tap=e&&!press.drag&&itemButton(items[press.i]).contains(e.composedPath()[0])
      glass?.release(commit?!locked(items[next]):!!tap)
    }
    if(press.drag||!e)blockClick(press.id)
    press.ctrl.abort()
    if(el.hasPointerCapture(press.id))el.releasePointerCapture(press.id)
    press.over?.removeAttribute('data-over')
    press=null
    el.removeAttribute('data-sliding')
    if(relayout)layout(true)
    return next
  }
  function dispose(){
    finish(undefined,false);detach();control?.dispose();observer?.disconnect();cancelAnimationFrame(layoutFrame)
    window.removeEventListener('ny-preferences',preferences)
    el.removeEventListener('pointerdown',down);el.removeEventListener('keydown',key)
    mounted.delete(el)
  }
  mounted.set(el,{update,dispose})
  syncLight()
  if(!isSwitch)el.dataset.material=current.glass
  window.addEventListener('ny-preferences',preferences)
  el.addEventListener('pointerdown',down);el.addEventListener('keydown',key)
  update()
}

// Decorate native lists in place. No second copy of a school tab or click handler.
export function mountNativeRail(el,native){
  const pill=document.createElement('span'),canvas=document.createElement('canvas')
  pill.setAttribute('data-glass-highlight','')
  canvas.className='ny-lens'
  canvas.width=canvas.height=0
  for(const node of [pill,canvas])node.setAttribute('aria-hidden','true')
  el.append(pill,canvas)
  el.setAttribute('data-ny-native','')
  mount({el,native})
  const handle=mounted.get(el)
  // A dropped frame can finish the spring before the page's debounced refresh.
  // Commit the school's actual selection before paint, including delegated clicks.
  const selectionObserver=new MutationObserver(native.refresh)
  selectionObserver.observe(el,{subtree:true,childList:true,attributeFilter:['class','aria-selected','aria-pressed','aria-current','checked']})
  el.addEventListener('change',native.refresh)
  return {
    intact:()=>pill.parentNode===el&&canvas.parentNode===el,
    update(items){native.items=items;handle.update()},
    dispose(){
      selectionObserver.disconnect()
      el.removeEventListener('change',native.refresh)
      handle.dispose()
      pill.remove();canvas.remove()
      for(const attr of ['ny-native','material','highlight','today','overflow','ready','placed'])el.removeAttribute('data-'+attr)
      el.style.removeProperty('--thumb');el.style.removeProperty('--at')
      for(const item of native.items)item.removeAttribute('data-ny-chosen')
    }
  }
}

const lifecycle={onVnodeMounted:mount,onVnodeUpdated:({el})=>mounted.get(el)?.update(),onVnodeBeforeUnmount:({el})=>mounted.get(el)?.dispose()}
export function rail(className,label,children){
  const nav=className==='ny-pocket'
  return h(nav?'nav':'div',{...lifecycle,key:'ny-rail-'+className,class:'ny-rail '+className,role:nav?undefined:'group','aria-label':label},[
    h('span',{key:'thumb','data-glass-highlight':'','aria-hidden':'true'}),
    ...children,
    h('canvas',{key:'lens',class:'ny-lens','aria-hidden':'true',width:0,height:0})
  ])
}
export function toggle(name,on,disabled,change){
  return h('button',{...lifecycle,type:'button',class:'ny-toggle',role:'switch',disabled,'aria-label':name,'aria-checked':on,'aria-disabled':disabled,onClick:()=>change(!on)})
}
