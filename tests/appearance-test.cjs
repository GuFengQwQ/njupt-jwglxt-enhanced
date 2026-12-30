const assert=require('node:assert/strict')
const {existsSync}=require('node:fs')
const {chromium,firefox}=require(process.env.PW_PATH||'playwright')
const {grade}=require('./query-fixture.cjs')
const home='/xtgl/index_initMenu.html'
const menu=['信息查询','教学评价','信息维护','选课选教材','报名申请']
const links=['学生成绩查询','考试信息查询','个人课表查询','查询空闲教室','教师课表查询','学业情况查询','学生学籍信息']
const html='<!doctype html><meta charset="utf-8"><nav><ul class="navbar-nav">'+menu.map((category,i)=>
  `<li><a class="dropdown-toggle">${category}</a><ul class="dropdown-menu">${links.map((title,j)=>`<li><a href="/menu/${i}/${j}">${title}</a></li>`).join('')}</ul></li>`).join('')+'</ul></nav>'

async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:870},colorScheme:'light',reducedMotion:'no-preference'})
  page.setDefaultTimeout(4500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const q=s=>page.locator(s)
  const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const capture=async name=>{
    if(process.env.NY_SHOTS)await page.screenshot({path:`../test-results/${process.env.NY_SHOTS}-${width}-${name}.png`,animations:'disabled'})
  }
  const mid=async el=>{const r=await el.boundingBox();return [r.x+r.width/2,r.y+r.height/2]}
  const drag=async (from,to,cancel=false)=>{
    await from.scrollIntoViewIfNeeded()
    await page.mouse.move(...await mid(from));await page.mouse.down()
    await page.mouse.move(...await mid(to),{steps:5})
    if(cancel){
      const rail=from.locator('..')
      // Read the actual lens: its pixels should include both a bright rim and
      // magnified text, not a solid thumb or a transparent canvas.
      const stable=await rail.evaluate(el=>{
        const s=getComputedStyle(el)
        return s.boxShadow==='none'&&s.backdropFilter==='none'&&s.translate==='none'&&s.scale==='none'
      })
      assert(stable,'a moving thumb must not move, shade or blur the entire track')
      await page.waitForFunction(host=>{
        const lens=host.querySelector('.ny-lens')
        if(!lens||!lens.width||!lens.height||Number(getComputedStyle(lens).opacity)<.9)return false
        const data=lens.getContext('2d').getImageData(0,0,lens.width,lens.height).data
        let min=255,max=0,opaque=0
        for(let i=0;i<data.length;i+=4)if(data[i+3]>150){
          min=Math.min(min,data[i]);max=Math.max(max,data[i]);opaque++
        }
        return opaque>150&&max-min>36
      },await rail.elementHandle())
      assert(await rail.evaluate(el=>{
        if(!el.hasAttribute('data-glass-filter'))return true
        return getComputedStyle(el.querySelector('feDisplacementMap')).colorInterpolationFilters.toLowerCase()==='srgb'
      }),'a neutral displacement map must not shift text out of the fallback lens')
      await capture('lift-'+(await q('html').getAttribute('data-ny-glass')))
    }
    if(cancel)await page.keyboard.press('Escape')
    await page.mouse.up();await paint()
  }
  const go=path=>page.goto('https://fixture.invalid'+path)
  const profile='<title>查询个人信息</title><ul class="nav-tabs"><li class="active"><a href="#first">基本信息</a></li><li><a href="#second">其他信息</a></li><li><a href="#last" onclick="event.preventDefault();this.parentElement.parentElement.firstElementChild.classList.remove(&quot;active&quot;);this.parentElement.classList.add(&quot;active&quot;)">联系方式</a></li></ul><div class="tab-pane active" id="first"></div>'
  const weekdays=[...'一二三四五六日']
  const schedule='<title>个人课表查询</title><table class="timetable"><thead><tr><th>节次</th>'+weekdays.map(d=>'<th>星期'+d+'</th>').join('')+'</tr></thead><tbody><tr><th>第1节</th>'+weekdays.map((d,i)=>'<td>'+(i===0||i===2?'<div class="kbcontent"><span class="title">课程'+d+'</span><br>1-16周</div>':'')+'</td>').join('')+'</tr></tbody></table>'
  const radio='<title>学生课表查询（按周次）</title><div class="btn-group" data-toggle="buttons">'+
    '<label class="btn btn-primary active"><input type="radio" name="radio1" value="1" checked>周次课表</label>'+
    '<label class="btn btn-primary"><input type="radio" name="radio1" value="2">学期课表</label></div>'
  const content={[home]:html,'/profile':profile,'/radio':radio,'/kbcx/xskbcx_cxXskbcxIndex.html':schedule}
  await page.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:content[new URL(r.request().url()).pathname]??grade}))
  await page.addInitScript(width=>{
    if(!localStorage.getItem('njupt:appearance:1'))localStorage.setItem('njupt:appearance:1',JSON.stringify({glass:width<700?'normal':'ultra',font:'Legacy custom font',size:'normal'}))
  },width)
  await page.addInitScript({path:'../dist/njupt-miuix.user.js'})
  try{
    await go(home)
    const days=q('.week-pick button'),panel=q('.ny-settings'),open=q('.ny-settings-button')
    await days.first().waitFor();await paint();await capture('home')
    const capsule=()=>q('.week-pick').evaluate(el=>[el,el.querySelector('[data-glass-highlight]')].every(node=>{
      const radius=parseFloat(getComputedStyle(node).borderTopLeftRadius)
      return radius>=Math.min(node.offsetWidth,node.offsetHeight)/2
    }))
    assert(await capsule())
    await days.first().press('End');await paint();assert.equal(await q('.week-total span').innerText(),'周日安排')
    await days.last().press('Home');await paint();assert.equal(await q('.week-total span').innerText(),'周一安排')
    assert(await capsule())
    await drag(days.first(),days.nth(4))
    assert.equal(await q('.week-total span').innerText(),'周五安排')
    await drag(days.nth(4),days.nth(2),true)
    assert.equal(await q('.week-total span').innerText(),'周五安排')
    await days.nth(4).click()
    assert.equal(await q('.week-total span').innerText(),'本周安排')
    const [x,y]=await mid(days.nth(4))
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-130,{steps:4});await page.mouse.up()
    assert(await q('main').evaluate(m=>m.scrollTop>50))
    assert.equal(await page.evaluate(()=>String(getSelection())),'')
    assert.equal(await q('.week-total span').innerText(),'本周安排')
    const size=()=>q('.page-heading h1').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
    assert.doesNotMatch(await q('.page-heading h1').evaluate(e=>getComputedStyle(e).fontFamily),/Legacy custom font/)
    const before=await size()
    await open.click();await panel.waitFor();await capture('settings')
    const scheme=()=>q('html').evaluate(e=>getComputedStyle(e).colorScheme)
    await panel.getByText('夜间',{exact:true}).click();assert.equal(await scheme(),'dark')
    await page.emulateMedia({colorScheme:'dark'})
    await panel.getByText('日间',{exact:true}).click();assert.equal(await scheme(),'light')
    await panel.getByText('跟随系统',{exact:true}).click();assert.equal(await scheme(),'dark')
    const motion=q('.ny-motion button'),glass=q('.ny-glass button')
    assert.deepEqual(await glass.allTextContents(),['关闭','开启'])
    assert.equal(await glass.last().getAttribute('aria-pressed'),'true')
    const speed=()=>q('.ny-glass button').first().evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))
    await paint()
    const standard=await speed();assert(standard>0)
    await motion.nth(1).click();assert(await speed()<standard)
    await motion.last().click();assert(await speed()>standard)
    await motion.first().click();assert.equal(await speed(),0)
    await motion.nth(2).click();await page.emulateMedia({reducedMotion:'reduce'});await paint();assert.equal(await speed(),0)
    await page.emulateMedia({reducedMotion:'no-preference'});await paint();assert.equal(await speed(),standard)
    await drag(glass.nth(1),glass.first());assert.equal(await q('html').getAttribute('data-ny-glass'),'off')
    await drag(glass.first(),glass.last());assert.equal(await q('html').getAttribute('data-ny-glass'),'on')
    await drag(glass.last(),glass.first(),true);assert(await panel.isVisible());assert.equal(await glass.last().getAttribute('aria-pressed'),'true')
    await q('.ny-size button').first().press('End');assert(await size()>before)
    await capture('night')
    assert.doesNotMatch(await panel.innerText(),/字体样式|选择字体|读取系统字体/)
    await page.keyboard.press('Escape')
    await panel.waitFor({state:'detached'})
    const search=q('.page-heading .m-search-bar__input')
    await search.fill('考试')
    await open.click()
    await page.keyboard.press('Escape');await panel.waitFor({state:'detached'})
    assert.equal(await search.inputValue(),'考试')
    if(width>740){
      await open.click();await glass.first().click();await motion.first().click();await q('.ny-round').click()
      await page.setViewportSize({width:390,height:870});await paint()
      const nav=q('.ny-pocket')
      await nav.locator('.navitem').first().press('ArrowRight')
      assert.equal(await search.inputValue(),'')
      await paint()
      const delta=await nav.evaluate(el=>{
        const selected=el.querySelector('[aria-pressed=true]')
        return el.querySelector('[data-glass-highlight]').getBoundingClientRect().left-selected.getBoundingClientRect().left
      })
      assert(Math.abs(delta)<1,'resized mobile thumb aligned with its option')
      await page.setViewportSize({width,height:870})
      await open.click();await glass.last().click();await motion.nth(2).click();await q('.ny-round').click()
    }else{
      await search.fill('成绩')
      await q('.ny-pocket > .navitem').first().press('End')
      assert.match(await q('.page-heading h1').innerText(),/报名申请/)
      assert.equal(await search.inputValue(),'')
    }
    await page.reload();await days.first().waitFor()
    assert(await size()>before)
    assert(!('font' in await page.evaluate(()=>JSON.parse(localStorage.getItem('njupt:appearance:1')))))
    assert.equal(await q('html').getAttribute('data-ny-glass'),'on')
    await go('/cjcx/cjcx_cxDgXscj.html')
    const views=q('.grade-switch button')
    await views.first().waitFor();await drag(views.first(),views.last())
    await q('.record').first().waitFor();assert.equal(await q('.record').count(),9)
    await capture('cards')
    await drag(views.last(),views.first());await q('.grade-row').first().waitFor();assert.equal(await q('.grade-row').count(),9)
    await open.click();await q('.ny-reset').click()
    assert.equal(await q('html').getAttribute('data-ny-glass'),'on')
    assert.equal(await q('html').evaluate(e=>getComputedStyle(e).getPropertyValue('--ny-scale')),'1')
    // A delayed Bootstrap pane must not send a held tap back to the first tab.
    await go('/profile')
    const native=q('[data-ny-native]'),tabs=native.locator('a')
    await tabs.last().waitFor();await paint()
    if(width>740){
      await native.evaluate(el=>{
        const track=el.getBoundingClientRect(),thumb=el.querySelector('[data-glass-highlight]')
        window.travel={fixed:true,synced:true,centres:[],running:true}
        function frame(){
          const r=el.getBoundingClientRect(),b=thumb.getBoundingClientRect()
          if(r.x!==track.x||r.y!==track.y||r.width!==track.width||r.height!==track.height)travel.fixed=false
          if(!el.querySelector('.active')?.hasAttribute('data-ny-chosen'))travel.synced=false
          travel.centres.push(b.x+b.width/2)
          if(travel.running)requestAnimationFrame(frame)
        }
        frame()
      })
      await page.mouse.move(...await mid(tabs.last()));await page.mouse.down()
      await page.waitForFunction(()=>travel.centres.at(-1)>travel.centres[0]+40)
      await page.mouse.up()
      await native.locator('[data-ny-chosen] a[href="#last"]').waitFor()
      await page.waitForFunction(()=>{
        const el=document.querySelector('[data-ny-native]'),b=el.querySelector('[href="#last"]').getBoundingClientRect()
        return Math.abs(travel.centres.at(-1)-b.x-b.width/2)<1
      })
      const {fixed,synced,centres}=await page.evaluate(()=>{travel.running=false;return travel})
      assert(fixed,'stationary profile rail while the lens is moving')
      assert(synced,'a settled frame must not return to the old tab after the school activates the new one')
      assert(centres.every((x,i)=>!i||x>=centres[i-1]-1),'no backwards frames during a distant tap: '+centres)
    }
    // A delegated school handler can disable one option while activating another.
    const profileTabs=q('.nav-tabs')
    await profileTabs.evaluate(el=>{
      el.addEventListener('click',e=>{
        e.preventDefault()
        el.querySelector('.active').classList.remove('active')
        e.target.closest('li').classList.add('active')
        el.querySelector('li').textContent='已停用'
      },{once:true})
    })
    await tabs.nth(1).click()
    await paint()
    assert.equal(await profileTabs.locator('.active').innerText(),'其他信息')
    assert.equal(await profileTabs.locator('[data-glass-highlight]').count(),0,'do not animate a group after it loses a control')
    await go('/radio')
    const choices=native.locator('label')
    await native.evaluate(el=>{
      window.changes=[]
      el.addEventListener('change',e=>changes.push(e.target.value))
    })
    await drag(choices.first(),choices.last())
    await drag(choices.last(),choices.first())
    await drag(choices.first(),choices.last())
    await choices.last().locator('input').press('Home')
    assert.deepEqual(await page.evaluate(()=>changes),['2','1','2','1'],'one radio change per drag or key, including the first return')
    assert(await choices.first().locator('input').isChecked())
    await go('/kbcx/xskbcx_cxXskbcxIndex.html')
    const strip=q('.day-filter'),daysOfWeek=strip.locator('button')
    await daysOfWeek.first().waitFor()
    if(width<=740)await q('.cal-controls .seg button').first().click()
    await daysOfWeek.nth(3).click()
    const beforeWeek=await q('.week-canvas .course').first().elementHandle()
    await daysOfWeek.first().click()
    await beforeWeek.evaluate(el=>new Promise((resolve,reject)=>{
      const root=el.getRootNode()
      let samples=0
      function frame(){
        if(!el.isConnected||!el.checkVisibility({opacityProperty:true})||document.querySelector('.timetable').getClientRects().length||root.querySelectorAll('.weekday').length!==7||root.querySelectorAll('.course').length!==2){reject(Error('incomplete day-to-week frame'));return}
        if(++samples>=12)resolve();else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }))
    await capture('week')
    assert.deepEqual(errors,[])
    console.log('PASS appearance, keyboard, date & grade drags, pan, persistence',width,browser.version())
  }finally{await page.close()}
}
;(async()=>{
  const browser=process.argv.includes('--firefox')?await firefox.launch():await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  try{for(const width of [390,1440])await check(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
