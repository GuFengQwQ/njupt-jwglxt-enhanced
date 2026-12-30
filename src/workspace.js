import {rail as strip} from './rail.js'
import {settingsButton} from './settings.js'
import {homepage,sitePath,sameSite,schoolSite} from './site.js'
import {directRoute,navigation,postMenu,visit} from './navigation.js'
import {scan} from './menu.js'
import emblem from './njupt.svg'
import { h,ref,shallowRef,nextTick } from 'vue'
import { MiuixSearchBar as Search } from 'miuix-vue'

const catalogKey='njupt:menu:8'
function read(key,otherwise){
  try{return JSON.parse(sessionStorage.getItem(key))??otherwise}catch{return otherwise}
}
function write(key,value){
  try{sessionStorage.setItem(key,JSON.stringify(value))}catch{}
}
export function remember(items){
  write(catalogKey,items.map(({key,title,path,group})=>({key,title,path,group})))
}
export function matches(row,query){
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const title=(row.path+row.title).toLowerCase().replace(/\s/g,'')
  return words.every(word=>title.includes(word))
}

// Keep only labels in session storage. Resolve actions in a fresh menu, never via a top-level detour.
export function independentNav(icon){
  const term=ref(''),rows=shallowRef(read(catalogKey,[])),opened=ref(''),mobileOpen=ref(false)
  function toggleMenu(e){
    if(!mobileOpen.value){
      term.value=''
      const top=Math.min(innerHeight*.45,e.currentTarget.getBoundingClientRect().bottom+8)
      e.currentTarget.closest('.direct').style.setProperty('--ny-menu-top',top+'px')
      fetchMenu()
    }
    mobileOpen.value=!mobileOpen.value
  }
  const favorites=()=>{try{return typeof GM_getValue==='function'?GM_getValue('favorites',[]):[]}catch{return []}}
  function pick(group,newTab){
    if(group==='全部功能'){
      if(!newTab)pending.delete(null)
      if(!newTab&&pending.size){
        returnHome=true
        message.value='正在打开「全部功能」…'
      }else visit(homepage,newTab)
      return
    }
    opened.value=opened.value===group?'':group
  }
  const message=ref('')
  let frame=null,timer=0,poll=0
  let returnHome=false
  // Share one authenticated menu lookup. A new current-tab choice supersedes
  // only the previous current-tab choice, never a separately requested tab.
  const pending=new Map()
  function go(row,newTab=false){
    if(mobileOpen.value){mobileOpen.value=false;opened.value=''}
    let tab=null
    if(newTab){
      tab=window.open('about:blank','_blank')
      if(!tab){message.value='未能打开新标签页，请检查浏览器的弹窗权限。';return}
      tab.opener=null
    }
    if(!newTab)returnHome=false
    pending.set(tab,row)
    message.value='正在打开「'+row.title+'」…'
    fetchMenu()
  }
  function blank(tab){
    try{return !tab.closed&&tab.location.href==='about:blank'}catch{return false}
  }
  function unavailable(tab,row){
    pending.delete(tab)
    if(tab&&blank(tab))tab.close()
    message.value='无法打开「'+row.title+'」，请检查学校菜单或重新登录。'
  }
  function stopLoading(){
    if(returnHome){returnHome=false;visit(homepage,false)}
    clearTimeout(timer)
    clearInterval(poll)
    frame?.remove()
    frame=null
  }
  function updateRows(){
    const newest=read(catalogKey,[])
    if(Array.isArray(newest)&&newest.length){
      rows.value=newest
      if(!pending.size)stopLoading()
    }
  }
  function fetchMenu(){
    if(frame||(!pending.size&&(!schoolSite||rows.value.length)))return
    // Read the school's menu in place without mounting another workspace.
    const source=document.createElement('iframe')
    frame=source
    source.name='ny-menu-source'
    source.title='教务功能目录'
    source.hidden=true
    source.inert=true
    source.style.setProperty('display','none','important')
    const hydrating=!rows.value.length
    let changedAt=0
    const check=()=>{
      if(frame!==source)return
      const doc=source.contentDocument
      if(!doc?.body||!sameSite(doc.location)||sitePath(doc.location)!==sitePath(new URL(homepage)))return
      const {items}=scan(doc)
      if(!items.length)return
      // Menu hydration and user requests are independent: opening a link from
      // the first batch must not drop a later group from this page or its cache.
      if(hydrating&&(!changedAt||items.length!==rows.value.length||items.some((item,i)=>item.key!==rows.value[i].key))){
        rows.value=items.map(({key,title,path,group})=>({key,title,path,group}))
        changedAt=performance.now()
      }
      if(pending.size){
        // The navbar may arrive in several batches, even before images load.
        for(const [tab,row] of pending){
          // Let pending popup navigations start before the current document
          // goes away. A newer ordinary click replaces only the current one.
          if(!tab&&pending.size>1)continue
          if(tab&&!blank(tab)){pending.delete(tab);continue}
          const item=items.find(x=>x.key===row.key)
          if(!item)continue
          const href=directRoute(item.node)
          if(href){
            if(tab)tab.location.replace(href)
            else location.assign(href)
          }else if(!postMenu(item.node,tab?tab.document:document)){
            unavailable(tab,row)
            continue
          }
          pending.delete(tab)
        }
        if(!pending.size){
          if(message.value.startsWith('正在打开'))message.value=''
          if(!hydrating||returnHome){stopLoading();return}
        }else return
      }
      if(doc.readyState==='complete'&&performance.now()-changedAt>=600){
        remember(rows.value)
        stopLoading()
      }
    }
    source.addEventListener('load',check)
    poll=setInterval(check,250)
    timer=setTimeout(()=>{
      for(const [tab,row] of pending)if(tab)unavailable(tab,row)
      if(pending.size)check()
      for(const [tab,row] of pending)unavailable(tab,row)
      stopLoading()
    },10000)
    source.src=homepage
    document.body.appendChild(source)
  }
  window.addEventListener('storage',e=>{if(e.key===catalogKey)updateRows()})
  window.addEventListener('pagehide',()=>{
    returnHome=false
    for(const tab of pending.keys())if(tab&&blank(tab))tab.close()
    pending.clear();stopLoading();message.value=''
  })
  window.addEventListener('pageshow',()=>{updateRows();fetchMenu()})
  nextTick(fetchMenu)
  return ()=>{
    const q=term.value.trim()
    const found=rows.value.filter(x=>matches(x,q))
    const groups=[...new Set(rows.value.map(x=>x.group))]
    const starred=rows.value.filter(x=>favorites().includes(x.key))
    const link=x=>h('button',{type:'button',class:'direct-link',...navigation(newTab=>go(x,newTab))},[x.title,x.path!==x.group?h('small',x.path):null])
    return h('div',{class:'direct',onKeydown:e=>{if(e.key==='Escape')mobileOpen.value=false}},[
      h('div',{class:'global-search',onFocusin:fetchMenu,onKeydown:e=>{if(e.key==='Escape')term.value=''}},[
        h(Search,{label:'搜索全部教务功能',cancelText:'取消',modelValue:term.value,'onUpdate:modelValue':v=>{
          term.value=v
          if(v)mobileOpen.value=false
          if(!pending.size)message.value=''
          fetchMenu()
        },onSearch:()=>{if(found.length===1)go(found[0])}}),
        h('button',{type:'button',class:'mobile-nav','aria-expanded':mobileOpen.value,onClick:toggleMenu},'菜单'),
        settingsButton(),
        message.value&&!mobileOpen.value?h('div',{class:'direct-found',role:pending.size?'status':'alert'},message.value):null,
        q&&!message.value?h('div',{class:'direct-found'},found.length?found.map(link):'未找到匹配的功能'):null
      ]),
      mobileOpen.value?h('button',{class:'direct-dismiss',type:'button','aria-label':'关闭菜单',onClick:()=>mobileOpen.value=false}):null,
      rail({icon,rows:rows.value,favorites:starred,groups,active:opened.value,onPick:pick,direct:true,mobileOpen:mobileOpen.value,
        sub:g=>opened.value===g?(g==='我的收藏'?starred:rows.value.filter(x=>x.group===g)).map(link):null})
    ])
  }
}
export function groupIcon(label){
  for(const [pattern,id] of [[/报名|申请|办理/,'form'],[/维护|个人|学籍/,'user'],[/教材|选课|课程/,'book'],[/查询|检索/,'query'],[/评价|反馈/,'chat']])if(pattern.test(label))return id
  return 'list'
}
export function rail({icon,rows,favorites,groups,active,onPick,direct=false,sub=()=>null,mobileOpen=false}){
  const nav=(label,img,count)=>h('button',{type:'button',class:'navitem','aria-pressed':active===label,
    ...(direct&&label==='全部功能'?navigation(newTab=>onPick(label,newTab)):{onClick:()=>onPick(label)})},[icon(img),label,h('small',String(count))])
  const links=[nav('全部功能','all',rows.length),nav('我的收藏','star',favorites.length),sub('我的收藏'),h('hr'),
    ...groups.flatMap(g=>[nav(g,groupIcon(g),rows.filter(x=>x.group===g).length),sub(g)])]
  return h('aside',{class:['shared-rail',{'direct-rail':direct,revealed:mobileOpen}]},[
    h('div',{class:'brand'},[h('span',{class:'ny-emblem',innerHTML:emblem}),h('div',['教务系统',h('small','南京邮电大学')])]),
    direct?h('nav',links):strip('ny-pocket','教务分类',links)
  ])
}
