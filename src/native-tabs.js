import {mountNativeRail} from './rail.js'

// The school owns these links (Bootstrap / ARIA / Zhengfang). Keep their IDs,
// delegated listeners, tab order, panel loading and validation intact.
export const groups='.nav-tabs,.nav-pills,.tab-nav,.tab-list,[role=tablist],.view-switch,.btn-group'
const actionable='a,button,[role=tab],label:has(input[type=radio])'
const active='.active,.selected,.current,.on,[aria-selected=true],[aria-pressed=true],[aria-current=page]'
const button=item=>item.querySelector('a,button,label:has(input[type=radio])')||(item.matches(actionable)?item:item.querySelector(actionable))
function pressed(item){
  const b=button(item)
  if(!b)return false
  if(item.matches(active)||b.matches(active)||b.querySelector('input:checked'))return true
  const href=b.getAttribute('data-target')||b.getAttribute('href')
  const id=b.getAttribute('aria-controls')||(href?.startsWith('#')&&href.slice(1))
  return !!id&&document.getElementById(id)?.classList.contains('active')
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
  return ()=>{
    for(const [el,handle] of attached){
      if(el.isConnected&&el.matches(groups)&&handle.intact())continue
      handle.dispose();attached.delete(el)
    }
    for(const el of document.querySelectorAll(groups)){
      const items=options(el)
      let handle=attached.get(el)
      if(!items.length){
        if(handle){handle.dispose();attached.delete(el)}
        continue
      }
      if(!handle){
        handle=mountNativeRail(el,{button,pressed,items})
        attached.set(el,handle)
      }else handle.update(items)
    }
  }
}
