import {current,familyCSS,scale,speed} from './preferences.js'

// Use ECharts' public configuration API. Leave data, actions and event handlers
// in the existing instance so zooming, brushing and exports keep working.
const palette=['#377df5','#20ba98','#9172f1','#f4a243','#ef7399','#41acd8','#a0c85b','#5161b5']
function axisOptions(secondary,line,font){
  return {
    axisLabel:{...font,color:secondary,hideOverlap:true,margin:12},
    axisLine:{lineStyle:{color:line}},
    axisTick:{show:false},
    splitLine:{lineStyle:{color:line,type:'dashed'}},
    nameTextStyle:{...font,color:secondary}
  }
}
function config(options,{surface,ink,secondary,line},font){
  const style={
    backgroundColor:surface,color:palette,textStyle:{...font,color:ink},
    animationDuration:1000*speed,animationDurationUpdate:260*speed,
    series:options.series.map((series,index)=>{
      const color=palette[index%palette.length]
      if(series.type==='pie'){
        const pie={itemStyle:{borderWidth:3,borderColor:surface,borderRadius:6},label:{...font,color:secondary},labelLine:{length:12,length2:9}}
        if(options.series.length===1&&!series.roseType)pie.radius=['41%','68%']
        return pie
      }
      if(series.type==='line')return {
        symbol:'circle',symbolSize:7,lineStyle:{width:3,cap:'round',join:'round',color},
        itemStyle:{color,borderColor:surface,borderWidth:1.5},
        emphasis:{lineStyle:{width:4}}
      }
      if(series.type==='bar'){
        const horizontal=options.yAxis?.[series.yAxisIndex||0]?.type==='category'
        return {barMaxWidth:36,itemStyle:{color,borderRadius:series.stack?3:horizontal?[2,9,9,2]:[9,9,2,2]}}
      }
      if(series.type==='radar')return {lineStyle:{width:2.5},areaStyle:{opacity:.13},symbolSize:5}
      return {}
    })
  }
  if(options.title?.length)style.title=options.title.map(()=>({textStyle:{...font,fontSize:17*scale,fontWeight:600,color:ink},subtextStyle:{...font,color:secondary}}))
  if(options.legend?.length)style.legend=options.legend.map(()=>({itemWidth:13,itemHeight:9,itemGap:18,textStyle:{...font,color:secondary}}))
  if(options.tooltip?.length)style.tooltip=options.tooltip.map(()=>({backgroundColor:surface,borderWidth:0,padding:[12,16],transitionDuration:.4*speed,textStyle:{...font,color:ink,fontSize:13*scale},extraCssText:'box-shadow:0 8px 32px #1a396521;border-radius:15px;'}))
  for(const axis of ['xAxis','yAxis'])if(options[axis]?.length)style[axis]=options[axis].map(()=>axisOptions(secondary,line,font))
  if(options.radar?.length)style.radar=options.radar.map(()=>({
    axisName:{...font,color:secondary},axisLine:{lineStyle:{color:line}},splitLine:{lineStyle:{color:line}},
    splitArea:{areaStyle:{color:[surface,line],opacity:.4}}
  }))
  return style
}
function applyChart(element){
  const page=typeof unsafeWindow!=='undefined'?unsafeWindow:window
  const instance=page.echarts?.getInstanceByDom?.(element)
  if(!instance||instance.isDisposed?.())return
  const options=instance.getOption()
  if(!options?.series?.length)return
  if(options.series.every(s=>!['pie','bar','line','radar'].includes(s.type)))return
  const style=getComputedStyle(element)
  const color=name=>style.getPropertyValue('--ny-'+name).trim()
  const surface=color('surface')
  const font={fontFamily:familyCSS(current.font),fontSize:12*scale}
  if(options.backgroundColor===surface&&options.animationDurationUpdate===260*speed&&
    options.textStyle?.fontFamily===font.fontFamily&&options.textStyle.fontSize===font.fontSize&&
    options.series.every(s=>s.type!=='bar'||s.barMaxWidth===36))return
  const visual=config(options,{surface,ink:color('text'),secondary:color('sub'),line:color('line')},font)
  const data=typeof cloneInto==='function' && page!==window?cloneInto(visual,page):visual
  instance.setOption(data,false,false,true)
  element.classList.add('ny-chart')
}
export function installCharts(){
  let scheduled=0
  const discover=()=>{
    scheduled=0
    for(const el of document.querySelectorAll('[_echarts_instance_]')){
      try{applyChart(el)}catch{/* Unsupported engine builds keep their own rendering. */}
    }
  }
  const schedule=()=>{if(!scheduled)scheduled=window.setTimeout(discover,140)}
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('canvas,svg,[_echarts_instance_]')||n.querySelector('[_echarts_instance_]')))))schedule()
  })
  observer.observe(document.body,{childList:true,attributes:true,subtree:true,attributeFilter:['_echarts_instance_']})
  window.addEventListener('ny-preferences',schedule)
  window.addEventListener('load',schedule,{once:true})
  document.addEventListener('change',schedule,true)
  document.addEventListener('click',schedule,true)
  schedule()
}
