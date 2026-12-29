import {slide} from './segments.js'
import {motion} from './appearance.js'

const editable='input,textarea,select,[contenteditable]:not([contenteditable=false])'
const ownsDrag=editable+',.m-slider,.ny-sheet-handle,[data-ny-room-picker] .selectTH,.ui-jqgrid-resize,.ui-resizable-handle,.ui-draggable-handle,[draggable=true],canvas,[_echarts_instance_]'

// Native touch panning provides its own inertia. Mouse/pen drags instead
// follow the innermost usable scroll container on each axis, then its parent.
function scrollers(path){
  const x=[],y=[]
  let chainX=true,chainY=true
  for(const node of path){
    if(node.nodeType!==1)continue
    const root=node===document.scrollingElement
    const style=getComputedStyle(node)
    const canScroll=overflow=>root?!/hidden|clip/.test(overflow):/auto|scroll|overlay/.test(overflow)
    if(chainX&&canScroll(style.overflowX)){
      if(node.scrollWidth>node.clientWidth)x.push(node)
      chainX=style.overscrollBehaviorX==='auto'
    }
    if(chainY&&canScroll(style.overflowY)){
      if(node.scrollHeight>node.clientHeight)y.push(node)
      chainY=style.overscrollBehaviorY==='auto'
    }
    if((!chainX&&!chainY)||node.matches('dialog[open],.mi-options,.modal,.ui-dialog,.layui-layer'))break
  }
  return {x,y}
}
function pan(nodes,field,delta){
  for(const node of nodes){
    if(!delta)break
    const before=node[field]
    node[field]+=delta
    delta-=node[field]-before
  }
}
function slideSwitch(button,down){
  const checked=button.getAttribute('aria-checked')==='true'
  const travel=button.clientWidth-button.clientHeight
  let position=checked?travel:0
  button.setAttribute('data-sliding','')
  return {
    move(x){
      position=Math.max(0,Math.min(travel,(checked?travel:0)+x-down.x))
      button.style.setProperty('--switch-x',position+'px')
    },
    end(commit){
      button.removeAttribute('data-sliding')
      button.style.removeProperty('--switch-x')
      if(commit&&button.isConnected&&checked!==(position>travel/2))button.click()
    }
  }
}
export function installGestures(){
  let current=null,blocked=false,frame=0
  function cancel(){
    cancelAnimationFrame(frame)
    // A lost capture or blur can still be followed by a native click.
    if(current?.lens||current?.scroll)blocked=true
    current?.lens?.end(false)
    current=null
  }
  function down(e){
    if(!e.isPrimary||e.button!==0)return
    cancel()
    blocked=false
    const path=e.composedPath(),target=path[0]
    if(e.defaultPrevented||!target.closest||target.closest(ownsDrag))return
    let strip=target.closest('.ny-track[data-ready],.ny-switch:enabled')
    // Long strips remain pannable from any inactive tab; the selected tab
    // stays a handle. A close button is never a selection handle.
    if(strip&&(target.closest('.work-tab button:last-child')||strip.hasAttribute('data-overflow')&&!target.closest('[aria-pressed=true],.work-tab.active')))strip=null
    // jqGrid clips the header and mirrors the separate body's scrollLeft.
    const fixed=target.closest('.ui-jqgrid-hdiv,.ui-jqgrid-sdiv,.frozen-bdiv')
    const grid=fixed?.closest('.ui-jqgrid')?.querySelector('.ui-jqgrid-bdiv:not(.frozen-bdiv)')
    if(!strip&&!grid&&e.pointerType==='touch')return
    current={id:e.pointerId,x:e.clientX,y:e.clientY,target,strip,grid,path,time:e.timeStamp,touch:e.pointerType==='touch'}
  }
  function move(e){
    const g=current
    if(!g||e.pointerId!==g.id)return
    if(e.pointerType==='mouse'&&!e.buttons){cancel();return}
    const dx=g.x-e.clientX,dy=g.y-e.clientY
    if(!g.lens&&!g.scroll){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return
      if(g.strip&&Math.abs(dx)>Math.abs(dy))g.lens=g.strip.matches('.ny-switch')?slideSwitch(g.strip,{x:g.x}):slide(g.strip,g)
      else if(g.grid&&Math.abs(dx)>Math.abs(dy)&&g.grid.scrollWidth>g.grid.clientWidth)g.scroll={x:[g.grid],y:[]}
      else if(g.touch){cancel();return}
      else g.scroll=scrollers(g.path)
      // Keep implicit touch capture on the original node. Transferring it
      // would fire lostpointercapture in the middle of the gesture.
      if(e.isTrusted&&g.target.isConnected&&!g.target.hasPointerCapture(g.id))g.target.setPointerCapture(g.id)
    }
    if(e.cancelable)e.preventDefault()
    if(g.lens)g.lens.move(e.clientX)
    else{
      pan(g.scroll.x,'scrollLeft',dx)
      pan(g.scroll.y,'scrollTop',dy)
      const dt=Math.max(8,e.timeStamp-g.time)
      g.vx=dx/dt;g.vy=dy/dt
    }
    g.x=e.clientX;g.y=e.clientY;g.time=e.timeStamp
  }
  function up(e){
    const g=current
    if(!g||g.id!==e.pointerId)return
    current=null
    if(!g.scroll&&!g.lens)return
    blocked=true
    if(g.lens){g.lens.move(e.clientX);g.lens.end(true);return}
    if(!motion||e.timeStamp-g.time>60)return
    let last=performance.now()
    const coast=time=>{
      const dt=Math.max(1,Math.min(32,time-last))
      last=time
      const decay=Math.exp(-dt/(105*motion))
      g.vx*=decay;g.vy*=decay
      pan(g.scroll.x,'scrollLeft',g.vx*dt)
      pan(g.scroll.y,'scrollTop',g.vy*dt)
      if(motion&&Math.max(Math.abs(g.vx),Math.abs(g.vy))>.045)frame=requestAnimationFrame(coast)
    }
    frame=requestAnimationFrame(coast)
  }
  window.addEventListener('pointerdown',down,true)
  window.addEventListener('pointermove',move,{capture:true,passive:false})
  window.addEventListener('pointerup',up,true)
  for(const name of ['pointercancel','lostpointercapture'])window.addEventListener(name,e=>{
    if(e.pointerId===current?.id)cancel()
  },true)
  window.addEventListener('blur',cancel)
  window.addEventListener('wheel',()=>cancelAnimationFrame(frame),{passive:true})
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||!current)return
    blocked=true
    cancel()
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  window.addEventListener('dragstart',e=>{if(current&&!e.composedPath()[0].closest(ownsDrag))e.preventDefault()},true)
  window.addEventListener('click',e=>{
    if(blocked&&e.detail){blocked=false;e.preventDefault();e.stopImmediatePropagation()}
  },true)
}
