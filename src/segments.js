import {h} from 'vue'
import {motion} from './appearance.js'
import {optics} from './optics.js'

// One lens per strip, below the labels. Its coordinates stay local to the
// scrolling strip, even in a dialog, a teleported table or a hidden tab.
const observers=new WeakMap()
function selected(strip){
  return strip.querySelector(':scope > [aria-pressed=true],:scope > .active')||strip.querySelector(':scope > .today')
}
function place(strip){
  const item=selected(strip)
  const state=observers.get(strip)
  if(!item||!item.offsetWidth){
    state.active=null
    strip.removeAttribute('data-ready')
    return
  }
  const {offsetLeft:x,offsetTop:y,offsetWidth:w,offsetHeight:h}=item
  const last=strip.lastElementChild
  const width=strip.clientWidth
  const overflow=last.offsetLeft+last.offsetWidth>width+1
  // Steppers, filters and workspace navigation can select a tab without
  // touching the strip. Don't undo a manual pan on unrelated Vue updates.
  strip.toggleAttribute('data-overflow',overflow)
  const changed=item!==state.active||width!==state.width||x!==state.x||w!==state.w
  if(overflow&&changed&&(x<strip.scrollLeft||x+w>strip.scrollLeft+width)){
    strip.scrollTo({left:x+(w-width)/2,behavior:motion&&state.active?'smooth':'instant'})
  }
  state.active=item
  state.width=width
  state.x=x
  state.w=w
  strip.style.setProperty('--x',x+'px')
  strip.style.setProperty('--y',y+'px')
  strip.style.setProperty('--w',w+'px')
  strip.style.setProperty('--h',h+'px')
  strip.setAttribute('data-ready','')
}
function watch({el}){
  const observer=new ResizeObserver(entries=>{
    if(entries.some(entry=>entry.target===el))el.setAttribute('data-resized','')
    place(el)
  })
  observer.observe(el)
  const prepare=()=>{
    if(document.documentElement.dataset.nyGlass==='ultra')optics(el.getRootNode())
  }
  window.addEventListener('ny-appearance',prepare)
  prepare()
  observers.set(el,{observer,prepare})
  update({el})
}
function update({el}){
  const {observer}=observers.get(el)
  el.removeAttribute('data-resized')
  for(const child of el.children)observer.observe(child)
  place(el)
}
function selectItem(item,focus=false){
  const button=item.matches('button')?item:item.querySelector('button')
  if(focus)button.focus({preventScroll:true})
  if(button.getAttribute('aria-pressed')!=='true')button.click()
  else if(focus)item.scrollIntoView({block:'nearest',inline:'nearest',behavior:motion?'smooth':'instant'})
}
function navigate(event){
  const strip=event.currentTarget
  if(event.altKey||event.metaKey||event.ctrlKey||event.target.matches('.work-tab button:last-child'))return
  const items=strip.children
  const index=Array.prototype.findIndex.call(items,item=>item.contains(event.target))
  const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:items.length-1}[event.key]
  if(typeof next!=='number')return
  event.preventDefault()
  event.stopPropagation()
  if(items[next])selectItem(items[next],true)
}
export function track(cls,label,items){
  return h('div',{key:cls,class:[cls,'ny-track'],role:'group','aria-label':label,onKeydown:navigate,
    onVnodeMounted:watch,onVnodeUpdated:update,onVnodeBeforeUnmount:({el})=>{
      const {observer,prepare}=observers.get(el)
      observer.disconnect()
      window.removeEventListener('ny-appearance',prepare)
      observers.delete(el)
    }},items)
}
export function segments(cls,label,options,value,select){
  return track(cls,label,options.map(([key,content,attrs])=>h('button',{
    key,type:'button','aria-pressed':value===key,onClick:()=>select(key),...attrs
  },content)))
}

export function slide(strip,down){
  const box=strip.getBoundingClientRect()
  const items=Array.from(strip.children,el=>({el,width:el.offsetWidth,center:el.offsetLeft+el.offsetWidth/2}))
  const start=items.find(item=>item.el.contains(down.target))
  const first=items[0],last=items.at(-1)
  const origin=box.left-strip.scrollLeft
  const grab=start?down.x-origin-start.center:0
  let target=start
  strip.removeAttribute('data-resized')
  strip.setAttribute('data-sliding','')
  return {
    move(x){
      const center=Math.max(first.center,Math.min(last.center,x-origin-grab))
      const next=items.reduce((a,b)=>Math.abs(b.center-center)<Math.abs(a.center-center)?b:a)
      if(next!==target){target?.el.removeAttribute('data-preview');target=next}
      target.el.setAttribute('data-preview','')
      strip.style.setProperty('--drag-width',target.width+'px')
      strip.style.setProperty('--drag-x',center-target.width/2+'px')
      strip.style.setProperty('--glint',Math.max(0,Math.min(100,100*(x-box.left)/box.width))+'%')
    },
    end(commit){
      target?.el.removeAttribute('data-preview')
      strip.removeAttribute('data-sliding')
      for(const prop of ['--drag-width','--drag-x','--glint'])strip.style.removeProperty(prop)
      if(commit&&target?.el.isConnected)selectItem(target.el)
    }
  }
}
