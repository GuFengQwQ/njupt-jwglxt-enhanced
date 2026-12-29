// SVG filter references are scoped to a shadow tree. Share a tiny normal
// map across its lenses; no screen capture, canvas loop or external images.
let normalMap
function lensMap(){
  const canvas=document.createElement('canvas')
  const w=canvas.width=128,h=canvas.height=80
  const context=canvas.getContext('2d')
  const image=context.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)*2/w-1,v=(y+.5)*2/h-1
    // The gradient of a rounded superellipse bends only the outer rim.
    const r=Math.min(1,(u**4+v**4)**.25)
    const slope=115*Math.max(0,(r-.55)/.45)**2
    const i=4*(y*w+x)
    image.data[i]=128-slope*u**3
    image.data[i+1]=128-slope*v**3
    image.data[i+3]=255
  }
  context.putImageData(image,0,0)
  return canvas.toDataURL()
}
export function optics(root){
  if(root.getElementById('ny-refraction'))return
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none'
  svg.setAttribute('aria-hidden','true')
  svg.innerHTML=`<defs><filter id="ny-refraction" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feImage preserveAspectRatio="none" width="100%" height="100%" result="normals"/>
    <feDisplacementMap in="SourceGraphic" in2="normals" scale="14" xChannelSelector="R" yChannelSelector="G"/>
  </filter></defs>`
  normalMap??=lensMap()
  svg.querySelector('feImage').setAttribute('href',normalMap)
  root.prepend(svg)
}
