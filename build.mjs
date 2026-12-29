import {build} from 'esbuild'
import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
// Keep the source's pixel rhythm. Scale only typography and transitions,
// never table geometry, icon dimensions, or the host site's own styles.
function appearance(css){
  return css.replace(/(\bfont(?:-family|-size)?|--m-text-[\w-]+-size):([^;{}]+)/g,(_,name,value)=>{
    const scaled=value.replace(/\b\d+(?:\.\d+)?(?:px|vw)\b/g,'calc($& * var(--ny-scale,1))')
    return name+':'+scaled.replace(/"?MiSans"?[^!\n]*/,'var(--ny-font,system-ui)')
  }).replace(/\btransition:[^;}]+/g,rule=>rule.replace(/(?:\d*\.)?\d+m?s\b/g,'calc($& * var(--ny-motion,1))'))
}
fs.mkdirSync('dist',{recursive:true})
const out='dist/njupt-miuix.user.js'
const result=await build({
  entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2021',
  loader:{'.css':'text','.svg':'text'},minify:false,keepNames:true,charset:'utf8',write:false,metafile:true,
  define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',__VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'},
  plugins:[{name:'shadow-theme',setup(build){
    build.onLoad({filter:/\.css$/},({path})=>{
      let css=read(path)
      if(path.endsWith('miuix-vue.css')){
        // Inherit the chosen color-scheme in every shadow root, even if
        // mounted later. Do not put Miuix's theme class on the school DOM.
        const dark=css.match(/\.m-theme-dark\{([^}]+)\}/)
        if(!dark)throw Error('miuix-vue dark palette changed')
        const palette=new Map(dark[1].split(';').map(pair=>pair.split(':')))
        css=css.replace(dark[0],'').replaceAll(':root',':host')
          .replace(/(--m-color-[\w-]+):(#[\da-f]+)/gi,(rule,key,light)=>
            palette.has(key)?`${key}:light-dark(${light},${palette.get(key)})`:rule)
      }
      return {contents:appearance(css),loader:'text'}
    })
    build.onLoad({filter:/miuix-vue\.js$/},({path})=>{
      // Isolate the library's html theme hook from the host application.
      const contents=read(path).replace(/^typeof document .*document\.documentElement\.classList\.toggle.*$/m,'')
      if(contents.includes('document.documentElement.classList.toggle'))throw Error('theme hook changed')
      return {contents}
    })
  }}]
})
const packages=new Set(Object.keys(result.metafile.inputs).filter(p=>p.startsWith('node_modules/')).map(p=>p.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)[0]))
const licenses=new Map()
for(const pkg of packages){
  const filename=fs.readdirSync(pkg).find(x=>/^license(\..*)?$/i.test(x))
  if(!filename)throw Error(pkg)
  const body=read(pkg+'/'+filename).trim()
  licenses.set(body,[...licenses.get(body)||[],pkg.slice(13)])
}
let notices=read('LICENSE').trim()+'\n\n'+'miuix-vue © 2026 miuix-vue contributors. Modified for Shadow DOM theme isolation. Bundled without minification.\n'
notices+='南京邮电大学校标取自校党委宣传部 https://xcb.njupt.edu.cn/2011/0228/c8090a92519/pagem.htm\n'
for(const [body,names] of licenses)notices+=names.join(', ')+'\n'+body+'\n'
fs.writeFileSync(out,read('src/meta.txt').trim()+'\n'+result.outputFiles[0].text+'\n/*\n'+notices.replaceAll('*/','* /')+'*/\n')
console.log(fs.statSync(out).size+' bytes')
