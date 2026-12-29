import {MotionGlobalConfig} from 'motion-utils'
import nightCSS from './dark.css'

const key='njupt:appearance:1'
const fonts={
  default:'MiSans,"HarmonyOS Sans SC","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif',
  system:'system-ui,sans-serif',
  serif:'"Songti SC",SimSun,"Noto Serif CJK SC",serif',
  mono:'"Maple Mono NF CN","Sarasa Mono SC",Consolas,monospace'
}
const scales={small:.9,normal:1,large:1.12,larger:1.24}
const speeds={off:0,fast:.55,normal:1,slow:1.75}
const dark=matchMedia('(prefers-color-scheme: dark)')
const night=document.createElement('style')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
export const defaults={theme:'system',glass:'normal',motion:'normal',font:'default',size:'normal'}
export let appearance=defaults
export let motion=1

function normalize(value){
  const valid=(name,allowed)=>typeof value?.[name]==='string'&&Object.hasOwn(allowed,value[name])?value[name]:defaults[name]
  return {
    theme:valid('theme',{system:1,light:1,dark:1}),glass:valid('glass',{off:1,normal:1,ultra:1}),
    motion:valid('motion',speeds),font:valid('font',fonts),size:valid('size',scales)
  }
}
function read(){
  try{return normalize(typeof GM_getValue==='function'?GM_getValue(key):JSON.parse(localStorage.getItem(key)))}
  catch{return defaults}
}
function apply(){
  const page=document.documentElement
  if(!page)return
  const {theme,glass,font,size}=appearance
  motion=reduced.matches?0:speeds[appearance.motion]
  MotionGlobalConfig.skipAnimations=motion===0
  // Let CSS follow system changes synchronously, including during parsing.
  page.dataset.nyTheme=theme
  night.media=theme==='system'?'screen and (prefers-color-scheme: dark)':theme==='dark'?'screen':'not all'
  if(!night.isConnected)(document.head||page).append(night)
  page.dataset.nyGlass=glass
  page.dataset.nyMotion=motion?appearance.motion:'off'
  page.style.setProperty('--ny-font',fonts[font])
  page.style.setProperty('--ny-scale',scales[size])
  page.style.setProperty('--ny-motion',motion)
  window.dispatchEvent(new Event('ny-appearance'))
}
export function setAppearance(next){
  appearance=normalize(next)
  apply()
  try{
    if(typeof GM_setValue==='function')GM_setValue(key,appearance)
    else localStorage.setItem(key,JSON.stringify(appearance))
  }catch{/* Private browsing can limit settings to this page. */}
}
export function installAppearance(){
  night.textContent=nightCSS
  appearance=read()
  // document-start can run before <html>. Apply before the first paint cover.
  if(document.documentElement)apply()
  else{
    const observer=new MutationObserver(()=>{
      if(document.documentElement){observer.disconnect();apply()}
    })
    observer.observe(document,{childList:true})
  }
  dark.addEventListener('change',apply)
  reduced.addEventListener('change',apply)
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(key,(_key,_old,value,remote)=>{
      if(remote){appearance=normalize(value);apply()}
    })
  }else window.addEventListener('storage',e=>{if(e.key===key){appearance=read();apply()}})
  window.addEventListener('pageshow',e=>{if(e.persisted){appearance=read();apply()}})
}
