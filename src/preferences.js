import {MotionGlobalConfig} from 'motion-utils'

const key='njupt:appearance:1'
const sizes={small:.9,normal:1,large:1.1,xl:1.2}
const durations={off:0,fast:.55,normal:1,slow:1.65}
export const defaults=Object.freeze({theme:'system',glass:'on',motion:'normal',size:'normal'})
export const current={...defaults}
export let speed=1,scale=1

export const fontFamily='"MiSans","HarmonyOS Sans SC","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'

const choices={theme:['system','light','dark'],glass:['off','on'],motion:Object.keys(durations),size:Object.keys(sizes)}
const fields=Object.keys(defaults)
function normalize(value){
  const prefs={...defaults}
  for(const field of fields)if(choices[field].includes(value?.[field]))prefs[field]=value[field]
  return prefs
}

// Both former glass strengths map to the enabled default. Keep all other settings.
const needsMigration=value=>value&&(Object.hasOwn(value,'font')||value.glass==='normal'||value.glass==='ultra')
let managed=false,channel
function load(){
  if(typeof GM_getValue==='function'){
    try{
      const stored=GM_getValue(key,null)
      managed=typeof GM_setValue==='function'
      if(stored&&typeof stored==='object'){
        if(managed&&needsMigration(stored)){
          try{GM_setValue(key,normalize(stored))}catch{/* Read-only storage. */}
        }
        return stored
      }
    }catch{managed=false}
  }
  let stored
  try{stored=JSON.parse(localStorage.getItem(key))}catch{return null}
  if(needsMigration(stored)){
    try{localStorage.setItem(key,JSON.stringify(normalize(stored)))}catch{/* Read-only storage. */}
  }
  return stored
}

let reduced
function apply(){
  const motion=reduced.matches?'off':current.motion
  speed=durations[motion]
  scale=sizes[current.size]
  MotionGlobalConfig.skipAnimations=!speed
  const root=document.documentElement
  if(!root)return
  root.dataset.nyTheme=current.theme
  root.dataset.nyGlass=current.glass
  root.dataset.nyMotion=motion
  root.style.setProperty('--ny-font',fontFamily)
  root.style.setProperty('--ny-scale',scale)
  root.style.setProperty('--ny-speed',speed)
  window.dispatchEvent(new Event('ny-preferences'))
}
function receive(next){
  for(const field of fields){
    if(current[field]===next[field])continue
    Object.assign(current,next)
    apply()
    return
  }
}

export function save(patch){
  const next=normalize({...current,...patch})
  receive(next)
  if(managed){
    // Do not acknowledge an origin-local fallback the manager would mask
    // with its older, still readable value on the next page.
    try{GM_setValue(key,next)}catch{return false}
    channel?.postMessage(null)
    return true
  }
  try{localStorage.setItem(key,JSON.stringify(next));return true}catch{return false}
}

// Called only for eligible documents, before the startup cover or login form.
export function installPreferences(){
  if(reduced)return
  reduced=matchMedia('(prefers-reduced-motion: reduce)')
  reduced.addEventListener('change',()=>{if(current.motion!=='off')apply()})
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{
    if(current.theme==='system')window.dispatchEvent(new Event('ny-preferences'))
  })
  Object.assign(current,normalize(load()))
  if(document.documentElement)apply()
  else{
    const observer=new MutationObserver(()=>{
      if(!document.documentElement)return
      observer.disconnect()
      apply()
    })
    observer.observe(document,{childList:true})
  }
  const refresh=()=>receive(normalize(load()))
  window.addEventListener('storage',event=>{
    if(event.key===key||event.key===null)refresh()
  })
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()})
  if(typeof GM_addValueChangeListener==='function'){
    try{
      GM_addValueChangeListener(key,(_key,_old,value,remote)=>{if(remote)receive(normalize(value))})
      return
    }catch{/* Fall back to same-origin notifications. */}
  }
  // Managers with synchronous storage but no change listener: signal a reload.
  if(managed&&typeof BroadcastChannel==='function'){
    channel=new BroadcastChannel(key)
    channel.onmessage=refresh
  }
}
