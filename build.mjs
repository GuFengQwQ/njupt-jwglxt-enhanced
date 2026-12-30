import {build} from 'esbuild'
import fs from 'node:fs'
import {resolve} from 'node:path'
import postcss from 'postcss'
const read=p=>fs.readFileSync(p,'utf8')

// Compile existing pixel sizes and literal timings once. Layout measurements,
// function arguments (including calc) and the school's own CSS stay untouched.
function adaptDeclaration(decl){
  const {prop,value}=decl
  if(prop==='font'||prop==='font-family'){
    decl.value=value.replace(/(^|\s)(?:"?MiSans"?(?:\s*,\s*"[^"]+")*\s*,\s*)?system-ui(?:\s*,\s*sans-serif)?$/,'$1var(--ny-font)')
  }
  if(prop==='font'||prop==='font-size'||/^--m-text-.*-size$/.test(prop)){
    decl.value=decl.value.replace(/(^|\s)(\d+(?:\.\d+)?px|clamp\([^()]+\))(?=\/|\s|$)/,'$1calc($2 * var(--ny-scale))')
  }
  if(/^(transition|animation)(-duration|-delay)?$/.test(prop)){
    decl.value=postcss.list.comma(value).map(part=>postcss.list.space(part).map(token=>
      /^-?(?:\d*\.)?\d+m?s$/.test(token)?`calc(${token} * var(--ny-speed))`:token
    ).join(' ')).join(',')
  }
}

// Use the inherited color-scheme in every shadow tree, including late dialogs.
function shadowTheme(css){
  const dark=css.nodes.find(rule=>rule.selector==='.m-theme-dark')
  const light=css.nodes.find(rule=>rule.selector===':root,.m-theme-light')
  if(!dark||!light)throw Error('miuix-vue palette changed')
  const colors=new Map(dark.nodes.map(({prop,value})=>[prop,value]))
  light.walkDecls(decl=>{
    if(!colors.has(decl.prop))throw Error(`Missing dark color: ${decl.prop}`)
    decl.value=`light-dark(${decl.value},${colors.get(decl.prop)})`
  })
  dark.remove()
  css.walkRules(rule=>{rule.selector=rule.selector.replace(':root',':host')})
}

// CSS media changes are synchronous, unlike matchMedia's change event.
function themeVariants(media){
  if(!media.params.includes('prefers-color-scheme: dark'))return
  const forced=media.cloneBefore({params:'screen'})
  for(const [block,mode] of [[forced,'dark'],[media,'system']]){
    block.walkRules(rule=>{
      rule.selectors=rule.selectors.map(s=>s.replace(/^html\b/,`html:where([data-ny-theme=${mode}])`))
    })
  }
}

fs.mkdirSync('dist',{recursive:true})
const out='dist/njupt-miuix.user.js'
const result=await build({
  entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2021',
  jsx:'automatic',jsxImportSource:'preact',alias:{react:'preact/compat'},
  loader:{'.css':'text','.svg':'text'},minify:false,keepNames:true,charset:'utf8',write:false,metafile:true,
  define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',__VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'},
  plugins:[{name:'shadow-theme',setup(build){
    build.onLoad({filter:/\.css$/},({path})=>{
      const css=postcss.parse(read(path),{from:path})
      if(path.endsWith('miuix-vue.css'))shadowTheme(css)
      if(path.endsWith('theme.css'))css.walkAtRules('media',themeVariants)
      css.walkDecls(adaptDeclaration)
      return {contents:css.toString(),loader:'text'}
    })
    build.onLoad({filter:/motion-dom\/dist\/es\/animation\/MultiValueAnimation\.mjs$/},({path})=>{
      // Animation objects read their rate at creation, not at component mount.
      // Both spring and timed tracks share this clock. Off uses skipAnimations.
      const source=read(path)
      const clock='this.playbackSpeed = 1;'
      const pool='native = playPooled(track, element, timing);'
      if(!source.includes(clock)||!source.includes(pool))throw Error('motion-dom playback clock changed')
      const prefs=JSON.stringify(resolve('src/preferences.js'))
      const contents=`import {speed as nySpeed} from ${prefs};\n`+
        source.replace(clock,'this.playbackSpeed = 1 / (nySpeed || 1);')
          .replace(pool,pool+' native.playbackRate = this.playbackSpeed;')
      return {contents}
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
let notices=read('LICENSE').trim()+'\n\n'+'miuix-vue © 2026 miuix-vue contributors. Modified for Shadow DOM theme isolation and appearance preferences. Bundled without minification.\n'
notices+='motion-dom: Modified to respect the selected playback rate.\n'
notices+='bilalgursen/liquid-glass @ 64e8148 — GlassLayer, GlassTabBar and Switch, adapted to Vue and Shadow DOM.\n'
notices+=read('src/vendor/liquid-glass/LICENSE')+'\n'+read('src/vendor/liquid-glass/NOTICE')+'\n'
notices+='rdev/liquid-glass-react @ ac48eab — shader-mode GlassFilter on sampled canvas.\n'
notices+=read('src/vendor/liquid-glass-react/LICENSE')+'\n'
notices+='南京邮电大学校标取自校党委宣传部 https://xcb.njupt.edu.cn/2011/0228/c8090a92519/pagem.htm\n'
for(const [body,names] of licenses)notices+=names.join(', ')+'\n'+body+'\n'
fs.writeFileSync(out,read('src/meta.txt').trim()+'\n'+result.outputFiles[0].text+'\n/*\n'+notices.replaceAll('*/','* /')+'*/\n')
console.log(fs.statSync(out).size+' bytes')
