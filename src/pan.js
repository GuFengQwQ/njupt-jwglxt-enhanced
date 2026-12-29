const controls=[
  'textarea,select,input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=reset])',
  '[role=textbox],[role=slider],[role=scrollbar],.m-slider,.ui-slider,.ui-jqgrid-resize,.ui-resizable-handle',
  '.ny-sheet-handle,[data-ny-room-picker],.selectTH,.ui-selectable,.mCSB_dragger',
  '[draggable=true i],[ondragstart],.ui-sortable-handle,.ui-draggable-handle,audio,video'
].join(',')
const split='.ui-jqgrid-hdiv,.ui-jqgrid-sdiv,.frozen-div,.frozen-bdiv'
const scrollable=/^(auto|scroll|overlay)$/

// A split grid has one real viewport. Never scroll the clipped header or
// frozen copy independently; grid-fit mirrors the body on scroll.
function gridBody(el){
  return el.closest('.ui-jqgrid-view,.ui-jqgrid')?.querySelector('.ui-jqgrid-bdiv:not(.frozen-bdiv)')
}
function scrollChain(path){
  const chain=[]
  for(let el of path){
    if(el.nodeType!==1)continue
    if(el.matches(split))el=gridBody(el)||el
    const style=getComputedStyle(el)
    const root=el===document.scrollingElement
    // With visible root overflow the body's overflow controls the viewport.
    const port=root&&style.overflow==='visible'?getComputedStyle(document.body):style
    const x=(scrollable.test(port.overflowX)||root&&port.overflowX==='visible')&&el.scrollWidth>el.clientWidth
    const y=(scrollable.test(port.overflowY)||root&&port.overflowY==='visible')&&el.scrollHeight>el.clientHeight
    const stopX=style.overscrollBehaviorX!=='auto'&&style.overflowX!=='visible'&&style.overflowX!=='clip'
    const stopY=style.overscrollBehaviorY!=='auto'&&style.overflowY!=='visible'&&style.overflowY!=='clip'
    if(x||y||stopX||stopY)chain.push({el,x,y,stopX,stopY})
    if(root||stopX&&stopY)break
  }
  return chain
}

function pan(chain,dx,dy){
  for(const {el,x,y,stopX,stopY} of chain){
    if(x&&dx||y&&dy){
      const left=el.scrollLeft,top=el.scrollTop
      el.scrollBy({left:x?dx:0,top:y?dy:0,behavior:'instant'})
      if(x)dx-=el.scrollLeft-left
      if(y)dy-=el.scrollTop-top
    }
    if(stopX)dx=0
    if(stopY)dy=0
    if(!dx&&!dy)break
  }
}

let installed=false
let blocked=null
export function blockClick(id){blocked=id}

export function installPan(){
  if(installed)return
  installed=true
  let drag=null
  window.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    blocked=null
    drag=null
    const touch=e.pointerType==='touch'
    const path=e.composedPath()
    if(path[0].nodeType!==1)return
    if(touch&&!path.some(el=>el.matches?.(split)&&gridBody(el)))return
    if(path.some(el=>el.isContentEditable||el.matches?.(controls)))return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,path,touch}
  },true)

  // Bubble so a rail or toggle can claim its own horizontal gesture first.
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    if(e.defaultPrevented||e.isTrusted&&!(e.buttons&1)){drag=null;return}
    const dx=drag.x-e.clientX,dy=drag.y-e.clientY
    if(!drag.chain){
      if(Math.max(Math.abs(dx),Math.abs(dy))<5)return
      if(drag.touch&&Math.abs(dx)<=Math.abs(dy)){drag=null;return}
      const target=drag.path[0]
      const style=getComputedStyle(target)
      if(style.cursor.endsWith('-resize')||style.cursor==='move'){drag=null;return}
      if(style.resize!=='none'){
        const box=target.getBoundingClientRect()
        if(drag.x>box.right-18&&drag.y>box.bottom-18){drag=null;return}
      }
      drag.chain=scrollChain(drag.path)
      if(e.isTrusted&&target.isConnected&&!drag.path.some(el=>el.hasPointerCapture?.(e.pointerId))){
        target.setPointerCapture(e.pointerId)
      }
    }
    e.preventDefault()
    pan(drag.chain,dx,drag.touch?0:dy)
    drag.x=e.clientX
    drag.y=e.clientY
  })
  // Links and images otherwise start the browser's URL drag before the
  // pointer crosses the threshold. Explicit drag sources were excluded above.
  window.addEventListener('dragstart',e=>{
    if(drag&&e.composedPath()[0].matches?.('a[href],img'))e.preventDefault()
  },true)
  function finish(e){
    if(!drag||e.type!=='blur'&&e.pointerId!==drag.id)return
    if(drag.chain||e.type!=='pointerup')blockClick(drag.id)
    drag=null
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,finish,true)
  window.addEventListener('blur',finish)
  // A genuine new press clears the guard. Leave keyboard and script clicks alone.
  window.addEventListener('click',e=>{
    if(blocked===null||!e.detail||e.pointerId>0&&e.pointerId!==blocked)return
    e.preventDefault()
    e.stopImmediatePropagation()
    blocked=null
  },true)
}
