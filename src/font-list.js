import {computed,h,nextTick,ref,shallowRef,watch} from 'vue'
import {familyCSS} from './preferences.js'
import css from './font-list.css'

const searchLabel='搜索或输入字体名称'
const pageSize=24
const valid=name=>name&&name!=='@system'&&name.length<=128&&!/[\x00-\x1f\x7f]/.test(name)

// local() can require a face's full or PostScript name, not just its family.
async function detectCommon(){
  const candidates=[
    ['MiSans','MiSans Regular'],['HarmonyOS Sans SC','HarmonyOS Sans SC Regular'],
    ['Microsoft YaHei'],['SimSun'],['SimHei'],['KaiTi'],['FangSong'],
    ['PingFang SC','PingFangSC-Regular'],['Songti SC','STSongti-SC-Regular'],
    ['Noto Sans CJK SC','Noto Sans CJK SC Regular'],['Noto Serif CJK SC','Noto Serif CJK SC Regular'],
    ['Source Han Sans SC','Source Han Sans SC Regular'],['WenQuanYi Micro Hei'],
    ['Arial'],['Segoe UI'],['Helvetica Neue'],['Roboto'],['Inter'],['DejaVu Sans']
  ]
  const probes=await Promise.allSettled(candidates.map(async names=>{
    const src=names.map(name=>`local("${name}")`).join(',')
    await new FontFace('ny-probe',src).load()
    return names[0]
  }))
  return probes.filter(p=>p.status==='fulfilled').map(p=>p.value)
}

async function readFamilies(){
  const names=new Map()
  for(const face of await window.queryLocalFonts()){
    const name=face.family.trim()
    if(valid(name)&&!names.has(name.toLowerCase()))names.set(name.toLowerCase(),name)
  }
  return [...names.values()]
}

export const FontList={
  props:['value','onPick'],
  setup(props){
    const full=window.isSecureContext&&typeof window.queryLocalFonts==='function'
    const canRead=full||typeof FontFace==='function'
    const limitation=window.isSecureContext?'此浏览器不支持读取完整列表':'非安全连接无法读取完整列表'
    const hint=full?'授权后可查看本机字体。仅保存选中的字体名称。':
      limitation+(canRead?'，只能检测常见字体。':'，请手动输入字体名称。')
    const query=ref(''),busy=ref(false),message=ref(''),start=ref(0),list=ref(null)
    const families=shallowRef([])
    const name=computed(()=>query.value.trim())
    watch(()=>props.value,()=>{start.value=0})
    const matches=computed(()=>{
      const key=name.value.toLowerCase()
      if(key)return families.value.filter(f=>f.toLowerCase().includes(key))
      if(!valid(props.value))return families.value
      const selected=props.value.toLowerCase()
      return families.value.filter(f=>f.toLowerCase()!==selected)
    })
    async function read(){
      busy.value=true
      try{
        const names=await (full?readFamilies():detectCommon())
        families.value=names.sort(new Intl.Collator('zh-CN',{numeric:true}).compare)
        start.value=0
        message.value=names.length?`${full?'已读取':'已检测到'} ${names.length} 种字体。`:
          full?'未获得字体列表，请检查本地字体权限或手动输入名称。':'未检测到可用字体，请手动输入字体名称。'
      }catch(error){
        families.value=[]
        message.value=['NotAllowedError','SecurityError'].includes(error.name)?
          '未获读取权限，仍可手动输入字体名称。':'无法读取字体，请重试或手动输入字体名称。'
      }finally{busy.value=false}
    }
    function search(text){query.value=text;start.value=0}
    function keys(e){
      if(e.isComposing||e.keyCode===229){e.stopPropagation();return}
      if(e.key==='Escape'&&query.value){
        e.stopPropagation();e.preventDefault();search('')
      }else if(e.target.tagName==='INPUT'){
        if(e.key==='Backspace')e.stopPropagation()
        if(e.key==='Enter'){
          e.stopPropagation();e.preventDefault()
          if(valid(name.value))props.onPick(name.value)
        }
      }
    }
    function page(step){
      start.value+=step*pageSize
      nextTick(()=>{
        list.value?.firstElementChild.focus({preventScroll:true})
        list.value?.scrollIntoView({block:'start'})
      })
    }
    function preview(font){
      return h('span',{class:'ny-font-sample',style:{fontFamily:familyCSS(font)},'aria-hidden':true},'南京邮电大学 Aa 123')
    }
    function row(font,label=font){
      const selected=props.value.toLowerCase()===font.toLowerCase()
      return h('button',{type:'button',class:'ny-font-row',key:font,'aria-label':label,'aria-pressed':selected,onClick:()=>props.onPick(font)},[
        h('span',[h('span',{class:'ny-font-name'},label),preview(font)]),
        selected?h('svg',{viewBox:'0 0 24 24',width:22,height:22,'aria-hidden':true},h('path',{d:'M4 12l5 5L20 6',fill:'none',stroke:'currentColor','stroke-width':2.4,'stroke-linecap':'round','stroke-linejoin':'round'})):null
      ])
    }
    return ()=>{
      const text=name.value,results=matches.value,offset=start.value,end=Math.min(offset+pageSize,results.length)
      return h('div',{class:'ny-font-list',onKeydown:keys},[
        h('style',css),
        h('div',{class:'ny-font-search'},[
          h('input',{type:'search','aria-label':searchLabel,placeholder:searchLabel,autocomplete:'off',spellcheck:false,enterkeyhint:'done',value:query.value,onInput:e=>search(e.target.value)}),
          h('button',{type:'button',disabled:!valid(text),onClick:()=>props.onPick(text)},'使用')
        ]),
        text?h('div',{class:'ny-font-manual'},valid(text)?[preview(text),'请输入完整名称。字体不可用时将显示默认字体。']:'请输入有效的字体名称，最多 128 个字符。'):
          h('div',{class:'ny-font-group'},[row('','默认字体'),row('@system','系统字体'),valid(props.value)?row(props.value):null]),
        h('div',{class:'ny-font-access'},[
          canRead?h('button',{type:'button',disabled:busy.value,onClick:read},'读取系统字体'):null,
          h('span',{role:'status'},busy.value?'正在读取…':message.value||hint)
        ]),
        results.length?h('div',{class:'ny-font-group',ref:list},results.slice(offset,end).map(f=>row(f))):
          text&&families.value.length?h('div',{class:'ny-font-empty'},'列表中没有匹配的字体。'):null,
        results.length>pageSize?h('div',{class:'ny-font-pages'},[
          h('button',{type:'button',disabled:offset===0,onClick:()=>page(-1)},'上一页'),
          h('span',`${offset+1}–${end} / ${results.length}`),
          h('button',{type:'button',disabled:end===results.length,onClick:()=>page(1)},'下一页')
        ]):null
      ])
    }
  }
}
