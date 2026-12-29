import {createApp,h,shallowRef} from 'vue'
import {appearance,defaults,motion,setAppearance} from './appearance.js'
import {segments} from './segments.js'
import css from './settings.css'

const paths={
  settings:'M4 6h4m4 0h8M4 12h9m4 0h3M4 18h3m4 0h9 M8 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  back:'M19 12H5m7-7-7 7 7 7',
  system:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18v18M15 7v10m3-7v4',
  light:'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dark:'M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10Z'
}
function icon(name,size=20){
  return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.85,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true},h('path',{d:paths[name]}))
}
const sections=[
  ['界面',[
    ['theme','显示模式',[['system','跟随系统'],['light','日间'],['dark','夜间']]],
    ['glass','液态玻璃',[['off','关闭'],['normal','普通'],['ultra','极致']]],
    ['motion','动画速度',[['off','关闭'],['fast','快速'],['normal','一般'],['slow','缓慢']]]
  ]],
  ['文字',[
    ['font','字体',[['default','默认'],['system','系统'],['serif','宋体'],['mono','等宽']]],
    ['size','字号',[['small','小'],['normal','标准'],['large','大'],['larger','特大']]]
  ]]
]
function openSettings(event){
  const trigger=event.currentTarget
  const dialog=document.createElement('dialog')
  dialog.className='ny-settings'
  dialog.setAttribute('aria-labelledby','ny-settings-title')
  const current=shallowRef(appearance)
  const paused=shallowRef(!motion)
  const sync=()=>{
    current.value=appearance
    paused.value=!motion
  }
  window.addEventListener('ny-appearance',sync)
  const row=([key,label,items])=>h('div',{class:'pref',key},[
    h('div',{class:'pref-label'},label),
    segments('pref-'+key,label,items.map(([id,text])=>[id,key==='theme'?[icon(id,17),text]:text]),current.value[key],
      value=>setAppearance({...appearance,[key]:value})),
    key==='motion'&&current.value.motion!=='off'&&paused.value?
      h('small','系统已开启“减少动态效果”，动画已暂停。'):null
  ])
  const app=createApp({render:()=>[
    h('style',css),
    h('div',{class:'pref-head'},[
      h('button',{type:'button','aria-label':'返回',onClick:()=>dialog.close()},icon('back',23)),
      h('h2',{id:'ny-settings-title'},'外观设置'),
      h('button',{type:'button',onClick:()=>setAppearance(defaults)},'恢复默认')
    ]),
    h('div',{class:'pref-body'},sections.map(([label,rows])=>h('div',{key:label},[
      h('h3',label),h('div',{class:'pref-card'},rows.map(row))
    ])))
  ]})
  // Keep Escape inside the top layer, not the workbench's category shortcut.
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  dialog.addEventListener('close',()=>{
    window.removeEventListener('ny-appearance',sync)
    app.unmount()
    dialog.remove()
    trigger.focus({preventScroll:true})
  },{once:true})
  trigger.getRootNode().append(dialog)
  app.mount(dialog)
  dialog.showModal()
}
export function settingsButton(){
  return h('button',{type:'button',class:'ny-settings-button','aria-label':'外观设置',title:'外观设置','aria-haspopup':'dialog',onClick:openSettings},icon('settings',22))
}
