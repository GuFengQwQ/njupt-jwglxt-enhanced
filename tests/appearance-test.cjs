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
      await capture('lift-'+(await q('html').getAttribute('data-ny-glass')))
    }
    if(cancel)await page.keyboard.press('Escape')
    await page.mouse.up();await paint()
  }
  const go=path=>page.goto('https://fixture.invalid'+path)
  await page.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:new URL(r.request().url()).pathname===home?html:grade}))
  await page.addInitScript(()=>{
    if(!localStorage.getItem('njupt:appearance:1'))localStorage.setItem('njupt:appearance:1',JSON.stringify({font:'Legacy custom font',size:'normal'}))
  })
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
    const speed=()=>q('.ny-glass button').first().evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))
    await paint()
    const standard=await speed();assert(standard>0)
    await motion.nth(1).click();assert(await speed()<standard)
    await motion.last().click();assert(await speed()>standard)
    await motion.first().click();assert.equal(await speed(),0)
    await motion.nth(2).click();await page.emulateMedia({reducedMotion:'reduce'});await paint();assert.equal(await speed(),0)
    await page.emulateMedia({reducedMotion:'no-preference'});await paint();assert.equal(await speed(),standard)
    await drag(glass.nth(1),glass.first());assert.equal(await q('html').getAttribute('data-ny-glass'),'off')
    await drag(glass.first(),glass.last());assert.equal(await q('html').getAttribute('data-ny-glass'),'ultra')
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
    assert.equal(await q('html').getAttribute('data-ny-glass'),'ultra')
    await go('/cjcx/cjcx_cxDgXscj.html')
    const views=q('.grade-switch button')
    await views.first().waitFor();await drag(views.first(),views.last())
    await q('.record').first().waitFor();assert.equal(await q('.record').count(),9)
    await capture('cards')
    await drag(views.last(),views.first());await q('.grade-row').first().waitFor();assert.equal(await q('.grade-row').count(),9)
    await open.click();await q('.ny-reset').click()
    assert.equal(await q('html').getAttribute('data-ny-glass'),'normal')
    assert.equal(await q('html').evaluate(e=>getComputedStyle(e).getPropertyValue('--ny-scale')),'1')
    assert.deepEqual(errors,[])
    console.log('PASS appearance, keyboard, date & grade drags, pan, persistence',width,browser.version())
  }finally{await page.close()}
}
;(async()=>{
  const browser=process.argv.includes('--firefox')?await firefox.launch():await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  try{for(const width of [390,1440])await check(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
