import css from './grid-fit.css'
import {current} from './preferences.js'
import {blockClick} from './pan.js'
const grids='.ui-jqgrid'
const names={first:'首页',prev:'上一页',next:'下一页',last:'末页'}
const clean=el=>(el?.textContent||'').replace(/\s+/g,' ').trim()
const set=(el,key,value)=>{
  if(el&&(el.style.getPropertyValue(key)!==value||el.style.getPropertyPriority(key)==='important'))el.style.setProperty(key,value)
}
const pixels=n=>Math.max(0,Math.round(n))+'px'
const canvas=document.createElement('canvas').getContext('2d')
const manualWidths=new WeakMap()
function width(text,el){
  if(!text)return 0
  const style=getComputedStyle(el)
  canvas.font=`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  return Math.ceil(canvas.measureText(text).width)
}
function stylePager(pager){
  if(!pager.querySelector('.ui-pg-button,.ui-pg-input'))return
  pager.dataset.nyPager=''
  const center=pager.querySelector('[id$="_center"]')||pager.querySelector('.ui-pg-input')?.closest('table')
  if(center)center.dataset.nyPageCenter=''
  for(const node of pager.querySelectorAll('.ui-pg-button')){
    const match=node.id.match(/^(first|prev|next|last)(?:_|$)/i)||node.querySelector('span')?.className?.match(/(?:seek-|step-)(first|prev|next|last)(?:\s|$)/)
    if(!match)continue
    const action=match[1].toLowerCase()
    node.dataset.nyPageButton=action
    node.setAttribute('aria-label',names[action])
    node.title=names[action]
    const disabled=node.matches('.ui-state-disabled,.disabled,[disabled]')
    node.setAttribute('aria-disabled',String(disabled))
    if(!node.matches('button,a')){
      node.setAttribute('role','button')
      node.tabIndex=disabled?-1:0
    }
  }
  const input=pager.querySelector('input.ui-pg-input')
  if(input)input.setAttribute('aria-label','当前页码')
}
function bookTotals(grid){
  if(!/教材明细查询/.test(document.title)&&!location.pathname.includes('/jcmxcx/'))return
  const body=grid.querySelector('table.ui-jqgrid-btable')
  if(!body)return
  const rows=[...body.querySelectorAll('tr.jqgrow')].filter(r=>!r.matches('[hidden],.jqgfirstrow'))
  for(const row of rows){
    const total=[...row.cells].some(c=>/^合计[：:]?$/.test(clean(c)))
    row.toggleAttribute('data-ny-book-total',total)
  }
  const totals=rows.filter(r=>r.hasAttribute('data-ny-book-total'))
  const empty=rows.length===1&&totals.length===1&&[...totals[0].cells].every(c=>
    !c.querySelector('a,input,button')&&(!clean(c)||/^(?:合计[：:]?|[￥¥]?0+(?:\.0+)?|[-—]+)$/.test(clean(c))||c.style.display==='none'))
  grid.toggleAttribute('data-ny-no-books',empty)
}
function fit(grid){
  bookTotals(grid)
  for(const pager of grid.querySelectorAll('.ui-jqgrid-pager,.ui-jqgrid-toppager'))stylePager(pager)
  // The grid can arrive before the evaluation view marks its course cards.
  // Never write fixed pixel widths to that list, even on the first frame.
  if(grid.hasAttribute('data-ny-eval-grid')||grid.closest('.jxb-body')||
    (document.documentElement.dataset.nybiz==='evaluate'&&grid.querySelector('#tempGrid')))return
  const view=grid.querySelector('.ui-jqgrid-view')||grid
  const head=view.querySelector('.ui-jqgrid-hdiv:not(.frozen-div) .ui-jqgrid-htable')||view.querySelector('.ui-jqgrid-htable')
  const body=view.querySelector('.ui-jqgrid-bdiv:not(.frozen-bdiv) .ui-jqgrid-btable')||view.querySelector('.ui-jqgrid-btable')
  const heading=head?.querySelector('.ui-jqgrid-labels')||head?.rows[0]
  if(!heading||!body||!body.getClientRects().length||!grid.clientWidth)return
  if([...heading.cells].some(c=>c.colSpan>1))return
  const headers=[...heading.cells]
  const source=[]
  for(const row of body.rows){
    if(row.cells.length===headers.length&&!row.matches('.jqgfirstrow,.jqgroup,.footrow,.ui-subgrid'))source.push(row)
    if(source.length===120)break
  }
  const first=body.querySelector('tr.jqgfirstrow')||source[0]
  const viewport=body.closest('.ui-jqgrid-bdiv:not(.frozen-bdiv)')||view
  const hview=head.closest('.ui-jqgrid-hdiv:not(.frozen-div)')
  const available=viewport.clientWidth||grid.clientWidth
  if(available<80)return
  const scale=Number(getComputedStyle(grid).getPropertyValue('--ny-scale'))||1
  const maxCell=Math.round(360*scale),minCell=Math.round(124*scale)
  let total=0,weight=0,slack=0
  const geometry=headers.map((th,i)=>{
    if(getComputedStyle(th).display==='none'||th.hidden)return null
    const fixed=manualWidths.get(th)
    if(fixed){
      total+=fixed
      return {size:fixed,minSize:fixed,flex:0}
    }
    const checkbox=th.querySelector('input[type=checkbox]')||first?.cells[i]?.querySelector('input[type=checkbox]')||source[0]?.cells[i]?.querySelector('input[type=checkbox]')
    const caption=th.querySelector('.ui-jqgrid-sortable')||th
    const label=clean(caption)
    const headerMin=checkbox?44:Math.max(52,width(label,caption)+24)
    let size=headerMin
    let hasAction=false
    const flex=checkbox?0:/名称|地点|时间|教室|项目|课程/.test(label)?1.65:1
    if(!checkbox){
      for(const row of source){
        const cell=row.cells[i]
        if(cell.colSpan!==1)continue
        const action=cell.querySelector('button,.btn,input[type=button],select,textarea')||
          (cell.dataset.nyColumn==='action'||/操作/.test(label))&&cell.querySelector('a')
        if(action)hasAction=true
        const iconExtra=cell.querySelector('.glyphicon,.fa,i[class*=icon],svg,img')?20:0
        const extra=(action?46:cell.dataset.nyStatus?40:22)+iconExtra
        size=Math.max(size,Math.min(maxCell,width(clean(cell),action||cell)+extra))
      }
      if(/学年/.test(label))size=Math.max(size,104)
    }
    const minSize=checkbox||hasAction?size:Math.min(size,Math.max(headerMin,minCell))
    total+=size;weight+=flex;slack+=size-minSize
    return {size,minSize,flex}
  })
  if(!total)return
  let widths
  if(total<available){
    const extra=available-total
    let distributed=0,consumed=0
    widths=geometry.map(c=>{
      if(!c)return 0
      consumed+=c.flex
      const next=Math.round(extra*consumed/(weight||1))
      const w=c.size+next-distributed
      distributed=next
      return w
    })
  }else if(total>available&&slack>0){
    const trim=Math.min(total-available,slack)
    let removed=0,seen=0
    widths=geometry.map(c=>{
      if(!c)return 0
      const room=c.size-c.minSize
      seen+=room
      const next=Math.round(trim*seen/slack)
      const w=c.size-(next-removed)
      removed=next
      return w
    })
  }else{
    widths=geometry.map(c=>c?c.size:0)
  }
  const full=pixels(widths.reduce((sum,n)=>sum+n,0))
  let firstVisible=0,secondVisible=0,seenVisible=0
  for(const w of widths)if(w){
    if(seenVisible===0)firstVisible=w
    else if(seenVisible===1){secondVisible=w;break}
    seenVisible++
  }
  if(firstVisible){
    set(grid,'--ny-sticky-2',pixels(firstVisible))
    set(grid,'--ny-sticky-3',pixels(firstVisible+secondVisible))
  }
  const tables=[head,body,view.querySelector('.ui-jqgrid-ftable')].filter(Boolean)
  for(const table of tables){
    set(table,'width',full)
    set(table,'min-width',full)
    set(table,'max-width','none')
    set(table,'table-layout','fixed')
    const cols=table.querySelectorAll(':scope > colgroup > col')
    const target=table===head?heading:table===body?first:table.rows[0]
    widths.forEach((w,i)=>{
      if(!w)return
      for(const c of [target?.cells[i],cols[i]]){
        if(!c||c.colSpan>1)continue
        set(c,'width',pixels(w))
        set(c,'box-sizing','border-box')
      }
    })
  }
  if(hview&&viewport!==view){
    set(hview,'width',pixels(available))
    const box=hview.querySelector('.ui-jqgrid-hbox')
    if(box){set(box,'width',full);set(box,'padding-right','0px')}
    hview.scrollLeft=viewport.scrollLeft
  }
  const frozenDiv=view.querySelector('.frozen-div')
  const frozenBdiv=view.querySelector('.frozen-bdiv')
  const fHead=frozenDiv?.querySelector('.ui-jqgrid-htable')
  const fBody=frozenBdiv?.querySelector('.ui-jqgrid-btable')
  const fHeading=fHead?.querySelector('.ui-jqgrid-labels')||fHead?.rows[0]
  const fCount=fHeading?.cells.length||0
  if(fCount>0&&fCount<=widths.length){
    const fTotal=pixels(widths.slice(0,fCount).reduce((sum,n)=>sum+n,0))
    if(frozenDiv)set(frozenDiv,'width',fTotal)
    if(frozenBdiv){
      set(frozenBdiv,'width',fTotal)
      set(frozenBdiv,'--ny-frozen-height',pixels(viewport.clientHeight))
      if(hview?.offsetHeight)set(frozenBdiv,'top',pixels(hview.offsetHeight))
    }
    for(const fTable of [fHead,fBody].filter(Boolean)){
      set(fTable,'width',fTotal)
      set(fTable,'min-width',fTotal)
      set(fTable,'max-width','none')
      set(fTable,'table-layout','fixed')
      const cols=fTable.querySelectorAll(':scope > colgroup > col')
      const target=fTable===fHead?fHeading:fTable.querySelector('tr.jqgfirstrow')||fTable.rows[0]
      for(let i=0;i<fCount;i++){
        const w=widths[i]
        if(!w)continue
        for(const c of [target?.cells[i],cols[i]]){
          if(!c||c.colSpan>1)continue
          set(c,'width',pixels(w))
          set(c,'box-sizing','border-box')
        }
      }
    }
    if(fBody){
      const mainRows=[...body.querySelectorAll('tr.jqgrow')]
      const frozenRows=[...fBody.querySelectorAll('tr.jqgrow')]
      if(mainRows.length===frozenRows.length){
        for(let r=0;r<mainRows.length;r++){
          const h=mainRows[r].getBoundingClientRect().height
          if(h>0)set(frozenRows[r],'height',pixels(h))
        }
      }
      frozenBdiv.scrollTop=viewport.scrollTop
    }
  }
}
export function installGridFit(){
  const style=document.createElement('style')
  style.textContent=css
  document.head.append(style)
  const pending=new Set(),observed=new WeakSet()
  let scheduled=false,activeDrag=null
  const schedule=grid=>{
    if(!grid||!grid.matches?.(grids))return
    pending.add(grid)
    if(scheduled)return
    scheduled=true
    requestAnimationFrame(()=>{
      scheduled=false
      for(const target of pending)if(target.isConnected)fit(target)
      pending.clear()
    })
  }
  document.addEventListener('mousedown',e=>{
    const handle=e.target.closest?.('.ui-jqgrid-htable th .ui-jqgrid-resize')
    if(!handle||handle.closest('[data-ny-eval-grid]'))return
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return
    const handle=e.target.closest?.('.ui-jqgrid-htable th .ui-jqgrid-resize')
    if(!handle||handle.closest('[data-ny-eval-grid]'))return
    const th=handle.closest('th')
    const grid=th?.closest(grids)
    const view=grid?.querySelector('.ui-jqgrid-view')||grid
    const mainHead=view?.querySelector('.ui-jqgrid-hdiv:not(.frozen-div) .ui-jqgrid-htable')||view?.querySelector('.ui-jqgrid-htable')
    const mainRow=mainHead?.querySelector('.ui-jqgrid-labels')||mainHead?.rows[0]
    const cell=mainRow?.cells[th.cellIndex]
    if(!cell)return
    e.preventDefault()
    if(e.isTrusted)handle.setPointerCapture(e.pointerId)
    e.stopImmediatePropagation()
    const startWidth=cell.getBoundingClientRect().width
    activeDrag={grid,cell,startX:e.clientX,startWidth,pointerId:e.pointerId,moved:false}
  },true)
  window.addEventListener('pointermove',e=>{
    if(!activeDrag||e.pointerId!==activeDrag.pointerId)return
    const dx=e.clientX-activeDrag.startX
    if(!activeDrag.moved&&Math.abs(dx)<=1)return
    activeDrag.moved=true
    manualWidths.set(activeDrag.cell,Math.max(40,Math.round(activeDrag.startWidth+dx)))
    schedule(activeDrag.grid)
  },true)
  const endDrag=e=>{
    if(!activeDrag||e.pointerId!==activeDrag.pointerId)return
    const {grid,moved}=activeDrag
    activeDrag=null
    if(moved&&grid.isConnected)fit(grid)
    if(moved||e.type!=='pointerup')blockClick(e.pointerId)
  }
  window.addEventListener('pointerup',endDrag,true)
  window.addEventListener('pointercancel',endDrag,true)
  window.addEventListener('lostpointercapture',endDrag,true)
  const resize=new ResizeObserver(entries=>{for(const e of entries)schedule(e.target)})
  function discover(root){
    if(root.nodeType!==1)return
    const targets=root.matches(grids)?[root]:root.querySelectorAll(grids)
    for(const grid of targets){
      if(!observed.has(grid)){
        observed.add(grid)
        resize.observe(grid)
        grid.addEventListener('scroll',e=>{
          if(!e.target.matches('.ui-jqgrid-bdiv:not(.frozen-bdiv)'))return
          const h=grid.querySelector('.ui-jqgrid-hdiv:not(.frozen-div)'),footer=grid.querySelector('.ui-jqgrid-sdiv')
          if(h)h.scrollLeft=e.target.scrollLeft
          if(footer)footer.scrollLeft=e.target.scrollLeft
          const frozen=grid.querySelector('.frozen-bdiv')
          if(frozen)frozen.scrollTop=e.target.scrollTop
        },true)
      }
      schedule(grid)
    }
  }
  const observer=new MutationObserver(changes=>{
    for(const change of changes){
      const target=change.target.nodeType===1?change.target:change.target.parentElement
      if(change.type==='attributes'&&change.attributeName==='style'&&
        (target?.matches('.ui-jqgrid-resize-mark,.mCSB_dragger,.mCSB_container,.ui-jqgrid-htable,.ui-jqgrid-btable,.ui-jqgrid-ftable,.ui-jqgrid-hdiv,.ui-jqgrid-hbox,.frozen-div,.frozen-bdiv,col,th')||
         target?.matches('tr.jqgrow')&&target.closest('.frozen-bdiv')||
         target?.parentElement?.matches('tr.jqgfirstrow')))continue
      const grid=target?.closest(grids)
      if(grid)schedule(grid)
      else if(change.type==='attributes'&&target?.matches('.modal,.tab-pane,[role=dialog],.collapse'))discover(target)
      for(const n of change.addedNodes)if(n.nodeType===1&&!n.matches('td,th,tr,span,option'))discover(n)
    }
  })
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','style']})
  document.addEventListener('keydown',e=>{
    const page=e.target.closest?.('[data-ny-page-button]')
    if(!page||page.matches('button,a')||!['Enter',' '].includes(e.key))return
    e.preventDefault()
    if(!page.matches('[aria-disabled=true]'))page.click()
  })
  discover(document.body)
  let {font,size}=current
  window.addEventListener('ny-preferences',()=>{
    if(font===current.font&&size===current.size)return
    font=current.font
    size=current.size
    discover(document.body)
  })
  document.fonts?.addEventListener('loadingdone',()=>discover(document.body))
}
