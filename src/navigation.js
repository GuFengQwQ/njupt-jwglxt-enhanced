import {siteURL,siteRoot,sitePath,menuAction} from './site.js'

const separate=e=>!!e&&(e.button===1||e.ctrlKey||e.metaKey||e.shiftKey)

// Buttons are also used for script-only menu items. Let auxiliary clicks
// activate only the middle button, never the context menu.
export function navigation(open){
  return {
    onClick:e=>open(separate(e)),
    onAuxclick:e=>{if(e.button===1){e.preventDefault();open(true)}},
    onMousedown:e=>{if(e.button===1)e.preventDefault()}
  }
}

export function visit(href,newTab){
  if(newTab)window.open(href,'_blank','noopener')
  else location.assign(href)
}

// Match just one literal school link. Never evaluate a computed action.
function popupRoute(item){
  const popup=(item.getAttribute('onclick')||item.getAttribute('href'))?.match(/^\s*(?:javascript:)?\s*(?:return\s+)?window\.open\(\s*(['"])([^'"\\]+)\1\s*(?:,\s*['"]_blank['"]\s*)?\)\s*;?\s*(?:return false;?)?\s*$/i)
  return popup?.[2]
}

// Some menus identify a POST by its form instead of a URL. Copy only the
// successful fields of a recognized same-site navigation form. Do not run the
// hidden document's inline code or assign any destination from cached labels.
function navigationAction(form){
  if(!form.matches('#form_index,#formMenu,#menuForm,#form1,#form')&&!form.querySelector('[name=gnmkdm],[name=su],[name=gnmkdmKey]'))return null
  if(form.querySelector('input[type=password],input[type=file]'))return null
  const url=siteURL(form.getAttribute('action')||form.ownerDocument.URL,form.baseURI)
  if(!url||/login|logout|print|export|download|\/cas\//i.test(sitePath(url)))return null
  return url.href
}
export function postMenu(node,doc){
  const action=node.getAttribute('onclick')||node.getAttribute('href')||''
  const ref=action.match(/^\s*(?:javascript:)?\s*document\.getElementById\(\s*['"]([\w-]+)['"]\s*\)\.submit\(\s*\)\s*;?\s*(?:return false;?)?\s*$/i)
  const source=ref&&node.ownerDocument.getElementById(ref[1])
  if(source?.tagName!=='FORM'||source.method!=='post'||!source.hasAttribute('action'))return false
  const href=navigationAction(source)
  if(!href)return false
  const form=doc.createElement('form')
  form.hidden=true
  form.action=href
  form.method='post'
  form.target='_self'
  form.enctype=source.enctype
  for(const [name,value] of new FormData(source)){
    const field=doc.createElement('input')
    field.type='hidden';field.name=name;field.value=value
    form.appendChild(field)
  }
  doc.body.appendChild(form)
  try{HTMLFormElement.prototype.submit.call(form)}finally{form.remove()}
  return true
}
const explicitTargets=new WeakSet()

export function visitMenu(node,newTab){
  const href=directRoute(node)
  if(href){visit(href,newTab);return}
  // Legacy inline handlers may call form.submit(), which fires no submit event.
  // Limit redirection to this menu activation and recognized navigation forms.
  const targets=[]
  function redirect(control){
    targets.push([control,control.getAttribute('target')])
    if(newTab)explicitTargets.add(control)
    control.target=newTab?'_blank':'_self'
  }
  if(newTab&&node.matches('a[href]:not([download],[href^="#"],[href^="javascript:" i])'))redirect(node)
  for(const form of document.forms){
    if(form.target&&form.target!=='_blank'&&form.target!=='_self')continue
    if(!navigationAction(form))continue
    redirect(form)
  }
  try{node.click()}finally{
    for(const [control,original] of targets){
      explicitTargets.delete(control)
      if(control.target!==(newTab?'_blank':'_self'))continue
      if(original==null)control.removeAttribute('target')
      else control.target=original
    }
  }
}

// Only live menu nodes are navigation authority. Do not eval an inline script
// or take a destination from the session cache, especially on shared WebVPN.
export function directRoute(node){
  if(node.hasAttribute('download'))return null
  const action=menuAction(node)
  const code=action?.[1]||node.dataset.gnmkdm
  const path=action?.[2]||node.dataset.url||node.dataset.href
  const raw=path||popupRoute(node)||node.getAttribute('href')
  if(!raw||/^\s*#/.test(raw))return null
  const url=siteURL(raw,path?siteRoot:node.baseURI)
  if(!url||sitePath(url)==='/'||url.href===node.ownerDocument.URL||/login|logout|print|download|export|\/cas\/|index_initMenu/i.test(sitePath(url)))return null
  if(/^N\d+$/.test(code)){
    url.searchParams.set('gnmkdm',code)
    if(!url.searchParams.has('layout'))url.searchParams.set('layout','default')
  }
  return url.href
}

// Preserve native validation, POST data and delegated click handlers. Only
// override a request for another browsing context, not a named result frame.
function target(control,attr='target',explicit=false){
  const own=control.getAttribute(attr)
  const hint=own??document.querySelector('base[target]')?.target
  if(!explicit&&hint?.toLowerCase()!=='_blank')return
  const next=explicit?'_blank':'_self'
  if(own===next)return
  control.setAttribute(attr,next)
  setTimeout(()=>{
    if(control.getAttribute(attr)!==next)return
    if(own===null)control.removeAttribute(attr)
    else control.setAttribute(attr,own)
  },0)
}

export function installNavigation(){
  const explicitSubmit=new WeakSet()
  function link(e){
    if(e.defaultPrevented||e.button>1||e.altKey)return
    const submitter=e.target.closest?.('button,input')
    if(submitter?.form&&/^(submit|image)$/.test(submitter.type)&&separate(e)){
      explicitSubmit.add(submitter)
      setTimeout(()=>explicitSubmit.delete(submitter),0)
      return
    }
    const item=e.target.closest?.('a,area,[onclick]')
    if(!item||item.hasAttribute('download'))return
    if(popupRoute(item)||menuAction(item)){
      const href=directRoute(item)
      if(href){
        e.preventDefault()
        e.stopImmediatePropagation()
        visit(href,separate(e))
        return
      }
    }
    if(!separate(e)&&!explicitTargets.has(item)&&item.matches('a[href],area[href]'))target(item)
  }
  document.addEventListener('click',link,true)
  document.addEventListener('auxclick',link,true)
  document.addEventListener('submit',e=>{
    if(e.defaultPrevented||explicitTargets.has(e.target))return
    if(explicitSubmit.has(e.submitter))target(e.submitter,'formtarget',true)
    else if(e.submitter?.hasAttribute('formtarget'))target(e.submitter,'formtarget')
    else target(e.target)
  },true)
}
