import {mountNativeRail} from './rail.js'

// The school owns these links (Bootstrap / ARIA / Zhengfang). Keep their IDs,
// delegated listeners, tab order, panel loading and validation intact.
export const groups='.nav-tabs,.nav-pills,.tab-nav,.tab-list,[role=tablist],.view-switch,.btn-group'
const actionable='a,button,[role=tab],label:has(input[type=radio])'
const active='.active,.selected,.current,.on,[aria-selected=true],[aria-pressed=true],[aria-current=page]'
const button=item=>item.querySelector('a,button,label:has(input[type=radio])')||(item.matches(actionable)?item:item.querySelector(actionable))
// Bootstrap marks the new tab first; its old pane can stay active until the
// fade finishes. A pane is evidence only if the strip has no selected control.
function selection(items){
  const radio=items.findIndex(item=>button(item).querySelector('input[type=radio]:checked'))
  if(radio>=0)return radio
  const marked=items.findIndex(item=>item.matches(active)||button(item).matches(active))
  if(marked>=0)return marked
  return items.findIndex(item=>{
    const b=button(item)
    const href=b.getAttribute('data-target')||b.getAttribute('href')
    const id=b.getAttribute('aria-controls')||(href?.startsWith('#')&&href.slice(1))
    return !!id&&document.getElementById(id)?.classList.contains('active')
  })
}
function options(group){
  if(group.closest('.navbar,.navbar-nav,.dropdown-menu,.nav-stacked,.btn-toolbar,[aria-orientation=vertical],[hidden],.hide,.hidden'))return []
  if(group.querySelector('.dropdown,.dropdown-toggle,[data-toggle=dropdown],[data-ny-mode-switch],.ny-field-control,input[type=checkbox]'))return []
  const items=[...group.children].filter(n=>{
    if(n.matches('style,canvas,[data-glass-highlight],[data-glass-skip],[hidden],.hidden,.hide'))return false
    const control=button(n)
    return control?control.checkVisibility({visibilityProperty:true}):getComputedStyle(n).display!=='none'
  })
  if(items.length<2||items.some(n=>!button(n)||n.querySelectorAll(actionable).length>1))return []
  // Never make an action toolbar (save, submit, delete, etc.) draggable.
  if(group.matches('.btn-group')&&!group.matches('.view-switch,[role=tablist]')&&
    !items.every(n=>button(n).matches('label:has(input[type=radio]),[role=tab],[aria-pressed],[data-toggle=tab],[data-toggle=pill]')))return []
  return items
}

export function nativeTabs(){
  const attached=new Map()
  function reconcile(el){
    const handle=attached.get(el)
    const items=el.isConnected&&el.matches(groups)?options(el):[]
    if(handle){
      if(items.length&&handle.intact())return handle.update(items)
      handle.dispose()
      attached.delete(el)
    }
    if(items.length)attached.set(el,mountNativeRail(el,{button,selection,items,refresh:()=>reconcile(el)}))
  }
  return ()=>{
    for(const el of attached.keys())if(!el.isConnected||!el.matches(groups))reconcile(el)
    for(const el of document.querySelectorAll(groups))reconcile(el)
  }
}
