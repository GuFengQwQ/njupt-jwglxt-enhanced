// Switch.tsx / useGlassCanvas.ts from bilalgursen/liquid-glass @ 64e8148.
// MIT © 2026 Bilal Abdullah Gürşen. Vue owns the button and checked state;
// rail.js supplies local pointer coordinates and commits the selected state.
import {current,speed} from './preferences.js'
import {drawTrack,scaleOptics} from './vendor/liquid-glass/controls/glass/draw.ts'
import {PRESS,pressedLens,saturate,sliderOptics,stepSpring} from './vendor/liquid-glass/controls/glass/physics.ts'
import {getGlassRuntime} from './vendor/liquid-glass/controls/glass/runtime.ts'
import {glassTokens} from './vendor/liquid-glass/controls/glass/tokens.ts'

const TRACK={w:137,h:60}
const KNOB={w:81,h:51}
const PAD=(TRACK.h-KNOB.h)/2
const MARGIN={x:60,top:50,bottom:130}
const FLICK={speed:.11,window:80}
const unit=28/TRACK.h // upstream md
const travel=TRACK.w-KNOB.w-PAD*2
const knobBounce=.3

function lensOptions(lensScale,refraction){
  return {
    lens:{w:KNOB.w*lensScale,h:KNOB.h*lensScale},
    optics:{...scaleOptics(sliderOptics,KNOB.h*lensScale/120),refraction,cornerRadius:999}
  }
}
const normal=lensOptions(1.55,26)
const ultra=lensOptions(1.75,37)

export function mountSwitch(el){
  let on=el.getAttribute('aria-checked')==='true'
  let drag=null,dragPos=null,canvas,view
  const pos={x:Number(on),v:0}
  const press={x:0,v:0}
  const spec={
    width:(TRACK.w+MARGIN.x*2)*unit,
    height:(TRACK.h+MARGIN.top+MARGIN.bottom)*unit,
    unit,
    cursorLight:true,
    step(dt,reduced){
      const target=dragPos??Number(on)
      if(reduced||!speed){
        pos.x=target
        press.x=drag?1:0
        pos.v=press.v=0
        return false
      }
      dt/=speed
      // The knob swells into the clear lens while it crosses the track, then settles.
      const travelling=dragPos===null&&Math.abs(pos.x-target)>.08
      const a=dragPos!==null?stepSpring(pos,target,40,1,dt):stepSpring(pos,target,15,1-knobBounce,dt)
      const b=stepSpring(press,drag||travelling?1:0,PRESS.omega,PRESS.zeta,dt)
      return a||b
    },
    draw(_bg,_fg,tokens,_theme,paint){
      paint(drawTrack,{
        x:MARGIN.x*unit,
        y:(MARGIN.top+TRACK.h/2)*unit,
        length:TRACK.w*unit,
        height:TRACK.h*unit,
        fillEnd:(MARGIN.x+TRACK.w)*unit,
        track:tokens.track,
        accent:tokens.accent,
        fillOpacity:saturate(pos.x)
      })
      const {lens,optics}=current.glass==='ultra'?ultra:normal
      return {
        ...pressedLens(press.x,KNOB,lens,1,optics),
        x:MARGIN.x+PAD+KNOB.w/2+pos.x*travel,
        y:MARGIN.top+TRACK.h/2,
        stretchX:1,stretchY:1,shiftX:0,
        frostCenter:'#ffffff',frostEdge:'#e9ebef'
      }
    }
  }

  function detach(){
    view?.dispose()
    view=null
    canvas?.remove()
    canvas=null
    el.removeAttribute('data-ny-canvas')
  }

  async function attach(target){
    target.setAttribute('aria-hidden','true')
    Object.assign(target.style,{
      left:`${-MARGIN.x*unit}px`,top:`${-MARGIN.top*unit}px`,
      width:`${spec.width}px`,height:`${spec.height}px`
    })
    el.append(target)
    try{
      const runtime=await getGlassRuntime(spec)
      if(canvas!==target)return
      let failed=false
      const handle=await runtime.createView(target,()=>spec,gone=>{
        failed=gone
        if(canvas===target)el.toggleAttribute('data-ny-canvas',!gone)
      })
      // The component may have unmounted or switched to flat mode while registering.
      if(canvas!==target){handle.dispose();return}
      view=handle
      el.toggleAttribute('data-ny-canvas',!failed)
    }catch(error){
      if(canvas===target)target.remove()
      if(error.message!=='WebGL2 is not available')console.warn('Liquid glass renderer unavailable',error)
    }
  }

  function preferences(){
    const dark=current.theme==='system'?matchMedia('(prefers-color-scheme: dark)').matches:current.theme==='dark'
    const theme=dark?'dark':'light'
    el.style.setProperty('--ny-switch-track',glassTokens[theme].track)
    if(current.glass==='off'){
      detach()
      return
    }
    spec.cursorLight=!!speed
    if(!canvas){
      spec.step(0,true)
      canvas=document.createElement('canvas')
      canvas.dataset.theme=theme
      attach(canvas)
    }else{
      if(canvas.dataset.theme!==theme)canvas.dataset.theme=theme
      view?.invalidate()
    }
  }

  function release(cancelled,x){
    const d=drag
    if(!d)return
    drag=null
    dragPos=null
    el.style.removeProperty('--ny-switch-pos')
    view?.invalidate()
    if(cancelled||el.disabled)return
    const first=d.trail[0]
    const span=performance.now()-first.t
    const velocity=span>0&&span<=FLICK.window*2?(x-first.x)/span:0
    return Math.abs(velocity)>=FLICK.speed?velocity>0:d.startPos+(x-d.startX)/(travel*unit)>.5
  }

  window.addEventListener('ny-preferences',preferences)
  preferences()
  return {
    update(){
      if(el.disabled&&drag)release(true)
      const checked=el.getAttribute('aria-checked')==='true'
      if(checked===on)return
      on=checked
      view?.invalidate()
    },
    press(x){
      if(el.disabled||drag)return
      drag={startX:x,startPos:Number(on),trail:[{x,t:performance.now()}]}
      view?.invalidate()
    },
    move(x){
      if(!drag)return
      const {startX,startPos,trail}=drag
      const t=performance.now()
      trail.push({x,t})
      while(trail.length>2&&t-trail[0].t>FLICK.window)trail.shift()
      dragPos=saturate(startPos+(x-startX)/(travel*unit))
      if(!el.hasAttribute('data-ny-canvas'))el.style.setProperty('--ny-switch-pos',dragPos)
      view?.invalidate()
    },
    release,
    dispose(){
      window.removeEventListener('ny-preferences',preferences)
      detach()
    }
  }
}
