import {createApp,h,onBeforeUnmount,ref,shallowRef} from 'vue'
import {current,defaults,save,speed} from './preferences.js'
import {rail} from './rail.js'
import styles from './settings.css'

const strokes={
  settings:'M4 7h5m5 0h6M4 17h10m5 0h1 M14 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M19 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  close:'M6 6l12 12M18 6 6 18',check:'m5 12 4 4L19 6',
  size:'M2 18 7 6l5 12M4 14h6m4 4 3.5-8 3.5 8m-5-3h4',
  glass:'M12 2C10 5 5 10 5 14a7 7 0 0 0 14 0c0-4-5-9-7-12ZM9 14c0 1.6 1.1 3 3 3',
  motion:'M4 18a9 9 0 1 1 16 0M12 14l4-5M8 9l-1-1m5-1V6M2 14h2m16 0h2'
}
function glyph(name,size=21){
  return h('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.85,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[h('path',{d:strokes[name]})])
}
const iconButton=(label,icon,onClick)=>h('button',{type:'button',class:'ny-round','aria-label':label,title:label,onClick},[glyph(icon)])

// Keep focus inside settings and above the school's positioned grids and dialogs.
function open(e){
  const root=e.currentTarget.getRootNode(),dialog=document.createElement('dialog')
  dialog.className='ny-settings'
  dialog.setAttribute('aria-labelledby','ny-setting-title')
  root.append(dialog)
  const app=createApp({setup(){
    const state=shallowRef({...current}),paused=ref(!speed)
    const unsaved=ref(false)
    function change(patch){unsaved.value=!save(patch)}
    function refresh(){state.value={...current};paused.value=!speed}
    window.addEventListener('ny-preferences',refresh)
    function isolate(e){if(e.key==='Escape')e.stopPropagation()}
    dialog.addEventListener('keydown',isolate)
    onBeforeUnmount(()=>{
      window.removeEventListener('ny-preferences',refresh)
      dialog.removeEventListener('keydown',isolate)
    })
    function choices(field,title,options){
      return h('div',{class:'ny-setting',key:field},[
        h('span',{class:'ny-setting-label'},[glyph(field),title]),
        rail('ny-'+field,title,options.map(([value,name])=>h('button',{key:value,type:'button','aria-pressed':state.value[field]===value,onClick:()=>change({[field]:value})},name)))
      ])
    }
    function appearance(){
      return [
        h('div',{class:'ny-modes',role:'group','aria-label':'显示模式'},[['light','日间'],['dark','夜间'],['system','跟随系统']].map(([value,label])=>{
          const selected=state.value.theme===value
          return h('button',{type:'button',key:value,'aria-pressed':selected,onClick:()=>change({theme:value})},[
            h('span',{class:'ny-sample '+value,'aria-hidden':'true'},[h('span'),h('span'),selected?h('b',[glyph('check',15)]):null]),label
          ])
        })),
        h('h3','字体'),
        h('div',{class:'ny-group'},[
          choices('size','字体大小',[['small','小'],['normal','标准'],['large','大'],['xl','特大']])
        ]),
        h('h3','效果'),
        h('div',{class:'ny-group'},[
          choices('glass','液态玻璃',[['off','关闭'],['normal','普通'],['ultra','极致']]),
          choices('motion','动画速度',[['off','关闭'],['fast','快速'],['normal','一般'],['slow','缓慢']])
        ]),
        paused.value&&state.value.motion!=='off'?h('p',{role:'status'},'系统已开启减少动态效果，动画已暂停。'):null
      ]
    }
    return ()=>[
      h('style',styles),
      h('div',{class:'ny-settings-head'},[
        h('h2',{id:'ny-setting-title'},'外观设置'),
        h('button',{class:'ny-reset',type:'button',disabled:Object.keys(defaults).every(k=>defaults[k]===state.value[k]),onClick:()=>change(defaults)},'恢复默认'),
        iconButton('关闭设置','close',()=>dialog.close())
      ]),
      unsaved.value?h('p',{role:'alert'},'设置未能保存，本次修改仅在当前页面生效。'):null,
      h('div',{class:'ny-settings-body'},appearance())
    ]
  }})
  dialog.addEventListener('close',()=>{app.unmount();dialog.remove()},{once:true})
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close()
  })
  app.mount(dialog)
  dialog.showModal()
}
export const settingsButton=()=>h('button',{type:'button',class:'ny-settings-button','aria-label':'外观设置',title:'外观设置','aria-haspopup':'dialog',onClick:open},[glyph('settings',22)])
