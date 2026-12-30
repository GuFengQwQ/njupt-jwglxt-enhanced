const fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PW_PATH||'playwright')
const {page:grades,course}=require('./results-fixture.cjs')
const {profile}=require('./query-fixture.cjs')
const js=fs.readFileSync('../dist/njupt-miuix.user.js','utf8')
const root='https://vpn.njupt.edu.cn:8443/http/webvpn35f994eca13c99939dc072124de9e7e8d058298921ede2bb096b0d45fab5cbe1'
const {origin,pathname:base}=new URL(root)
const menu='/xtgl/index_initMenu.html'
const score='/cjcx/cjcx_cxDgXscj.html'
const weekly='/kbcx/xskbcxZccx_cxXskbcxIndex.html'
const personal='/kbcx/xskbcx_cxXskbcxIndex.html'
const pattern=js.match(/^\/\/ @include\s+\/(.+)\/$/m)
assert(pattern)
const include=new RegExp(pattern[1])
const ignored=[origin+'/login',root+'00'+menu,root.replace(':8443','')+menu,origin+'/http/webvpnother'+menu]
for(const url of [root,root+'/',root+'?x=1',root+menu+'?jsdm=xs#',root+weekly])assert(include.test(url))
for(const url of ignored)assert(!include.test(url))
const home=links=>'<!doctype html><html lang="zh"><head><title>教务管理系统</title></head><body><nav><ul class="navbar-nav"><li><a class="dropdown-toggle">信息查询</a><ul class="dropdown-menu">'+links+'</ul></li></ul></nav></body></html>'
const link=(name,path)=>'<li><a href="'+path+'">'+name+'</a></li>'
const gradesMenu=home('<li><a onclick="clickMenu(\'N42\',\''+base+score+'?test=1\',\'学生成绩查询\')">学生成绩查询</a></li>')
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
 try{
  const p=await browser.newPage({viewport:{width:1550,height:960}})
  p.setDefaultTimeout(4800)
  const requests=[],errors=[]
  let dashboard=home(link('考试信息查询','/exam?from=home')+link('查询空闲教室',root+'/room')+link('教师课表查询','http://jwglxt.njupt.edu.cn/lecturer')+link('学生课表查询（按周次）',weekly))
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
   const url=new URL(r.request().url())
   requests.push(url)
   const path=url.pathname.slice(base.length)
   const body=path==='/profile'?profile:path==='/courses'?course():path===score?grades(false):path===menu||!path?dashboard:'<html><title>教务信息</title><body>示例</body></html>'
   return r.fulfill({contentType:'text/html; charset=utf-8',body})
  })
  const load=async url=>{
   await p.goto(url)
   await p.addScriptTag({content:js})
  }
  for(const url of [...ignored,root+'/xtgl/login_slogin.html']){
   await load(url)
   assert.equal(await p.locator('#njupt-miuix').count(),0)
  }
  requests.length=0
  await load(root)
  await p.getByText('我已知晓').click()
  assert.equal(await p.locator('html').getAttribute('data-nyhome'),'desk')
  await p.waitForTimeout(260)
  assert(requests.some(u=>u.pathname===base+weekly))
  for(const [title,path] of [['考试信息查询','/exam?from=home'],['查询空闲教室','/room'],['教师课表查询','/lecturer']]){
   await p.locator('#njupt-miuix .link').filter({hasText:title}).click()
   await p.waitForURL(root+path)
   assert.equal(p.context().pages().length,1)
   await load(root)
  }
  dashboard=home(link('个人课表查询',base+personal+'?term=3'))
  await load(root+menu+'?jsdm=xs')
  await p.waitForTimeout(300)
  assert(requests.some(u=>u.pathname===base+personal&&u.searchParams.get('term')==='3'))
  dashboard=gradesMenu
  await load(root+'/courses')
  await p.locator('[data-ny-catalog-row]').nth(9).waitFor()
  assert.equal(await p.locator('.grade-summary,.gpa-main,.grade-unavailable,iframe[name=ny-gpa-source]').count(),0)
  assert(!requests.some(u=>u.pathname===base+score||u.pathname===base+menu&&!u.search))
  await load(root+'/profile')
  await p.locator('.gpa-main strong').waitFor()
  await p.getByText('选课信息',{exact:true}).click()
  await p.locator('#ckXkTabGrid tr.jqgrow:visible').nth(2).waitFor()
  assert.equal(await p.locator('.gpa-main,.grade-summary,.grade-unavailable,[data-ny-shaded]').count(),0)
  assert(requests.some(u=>u.pathname===base+menu&&!u.search))
  assert(requests.some(u=>u.pathname===base+score&&u.searchParams.get('gnmkdm')==='N42'&&u.searchParams.get('test')==='1'))
  assert(requests.every(u=>u.origin===origin&&(u.pathname===base||u.pathname.startsWith(base+'/'))&&!u.pathname.includes(base+base)),requests.map(u=>u.href))
  // A deep page must never become the dashboard while the real entry is loading.
  // The first menu batch exists, but does not contain the requested function yet.
  for(const [host,width] of [['https://jwglxt.njupt.edu.cn',1440],[root,390]]){
   const tab=await browser.newPage({viewport:{width,height:860}})
   tab.setDefaultTimeout(6500)
   const top=[]
   tab.on('pageerror',e=>errors.push(e.message))
   tab.on('framenavigated',frame=>{if(frame===tab.mainFrame())top.push(frame.url())})
   await tab.context().route('**/*',r=>{
    const req=r.request(),url=new URL(req.url())
    const entry=`<li><a href="#" onclick="clickMenu('N253512','/xsxk/choose.html?term=3','自主选课')">自主选课</a></li>`
    const extra='<li><a href="#" onclick="window.open(\'../notices\',\'_blank\')">校内公告</a></li>'+
     '<li><a href="#" onclick="document.getElementById(\'form_index\').submit();return false">报名结果</a></li>'
    const catalog=home(link('考试信息查询','../exam?from=menu')+link('不可用','https://other.invalid/redirect')+extra)+
     '<form id="form_index" method="post" target="_blank" action="../post"><input name="type" value="results"></form>'+
     `<script>setTimeout(()=>document.querySelector('.dropdown-menu').insertAdjacentHTML('beforeend',${JSON.stringify(entry)}),220)</script>`
    return r.fulfill({contentType:'text/html; charset=utf-8',body:url.href===host+menu?catalog:url.pathname.endsWith('/profile')?profile:'<title>自主选课</title><body>课程列表</body>'})
   })
   await tab.addInitScript({content:js})
   await tab.goto(host+menu)
   await tab.getByText('我已知晓').click()
   await tab.locator('.link').filter({hasText:'自主选课'}).waitFor()
   const entryLink=name=>tab.locator('#njupt-miuix .link').filter({hasText:name})
   const [notice]=await Promise.all([tab.context().waitForEvent('page'),entryLink('校内公告').click({modifiers:['Control']})])
   await notice.waitForURL(host+'/notices')
   assert.equal(tab.url(),host+menu)
   await notice.close()
   const [postTab]=await Promise.all([tab.context().waitForEvent('page'),entryLink('报名结果').click({button:'middle'})])
   await postTab.waitForURL(host+'/post')
   assert.equal(tab.url(),host+menu)
   await postTab.close()
   const [post]=await Promise.all([tab.waitForRequest(host+'/post'),entryLink('报名结果').click()])
   assert.equal(post.method(),'POST')
   assert.equal(post.postData(),'type=results')
   assert.equal(tab.context().pages().length,1)
   await tab.goto(host+'/profile')
   const choose=async name=>{
    if(width<740)await tab.locator('.mobile-nav').click()
    const rail=tab.locator('.direct-rail')
    await rail.locator('.navitem').filter({hasText:'信息查询'}).click()
    await rail.locator('.direct-link').filter({hasText:name}).click()
   }
   top.length=0
   const [separate]=await Promise.all([tab.context().waitForEvent('page'),(async()=>{
    if(width<740)await tab.locator('.mobile-nav').click()
    await tab.locator('.direct-rail .navitem').filter({hasText:'信息查询'}).click()
    await tab.locator('.direct-rail .direct-link').filter({hasText:'自主选课'}).click({button:'middle'})
   })()])
   let bulletin
   if(width>740){
    ;[bulletin]=await Promise.all([tab.context().waitForEvent('page'),tab.locator('.direct-rail .direct-link').filter({hasText:'校内公告'}).click({modifiers:['Control']})])
    await bulletin.waitForURL(host+'/notices')
    await bulletin.close()
   }
   await separate.waitForURL(host+'/xsxk/choose.html?term=3&gnmkdm=N253512&layout=default')
   assert.equal(tab.url(),host+'/profile')
   await separate.close()
   if(width<740)assert(!await tab.locator('.direct-rail').isVisible())
   else await tab.locator('.direct-rail .navitem').filter({hasText:'信息查询'}).click()
   await choose('自主选课')
   await tab.waitForURL(host+'/xsxk/choose.html?term=3&gnmkdm=N253512&layout=default')
   assert.deepEqual(top,[tab.url()])
   await tab.goto(host+'/profile')
   const [submitted]=await Promise.all([tab.waitForRequest(host+'/post'),choose('报名结果')])
   assert.equal(submitted.method(),'POST')
   assert.equal(submitted.postData(),'type=results')
   await tab.waitForURL(host+'/post')
   await tab.goto(host+'/profile')
   if(width>740){
    const sidebar=tab.locator('.direct-rail')
    await sidebar.locator('.navitem').filter({hasText:'信息查询'}).click()
    const [delayed]=await Promise.all([tab.context().waitForEvent('page'),sidebar.getByText('自主选课').click({button:'middle'})])
    await sidebar.getByText('考试信息查询').click()
    await tab.waitForURL(host+'/exam?from=menu')
    await delayed.waitForURL(host+'/xsxk/choose.html?term=3&gnmkdm=N253512&layout=default')
    await delayed.close()
    await tab.goto(host+'/profile')
   }
   await tab.locator('.global-search input').fill('考试')
   await tab.locator('.direct-found .direct-link').click()
   await tab.waitForURL(host+'/exam?from=menu')
   await tab.goto(host+'/profile')
   await choose('不可用')
   await tab.getByRole('alert').filter({hasText:'无法打开'}).waitFor()
   assert.equal(tab.url(),host+'/profile')
   await tab.evaluate(()=>{
     document.body.insertAdjacentHTML('beforeend','<a id="old-link" target="_blank" href="./links">公告详情</a>')
     document.querySelector('#old-link').click()
   })
   await tab.waitForURL(host+'/links')
   await tab.goto(host+'/profile')
   await tab.evaluate(()=>{
     const form=document.createElement('form');form.target='_blank';form.method='post';form.action='./links'
     document.body.appendChild(form);form.requestSubmit()
   })
   await tab.waitForURL(host+'/links')
   assert.equal(tab.context().pages().length,1)
   await tab.evaluate(()=>{
     const entry=document.createElement('button')
     entry.setAttribute('onclick',"clickMenu('N42','/exam?term='+currentTerm,'考试信息查询')")
     document.body.appendChild(entry)
     window.currentTerm='spring'
     window.clickMenu=(_,url)=>location.assign('.'+url)
     entry.click()
   })
   await tab.waitForURL(host+'/exam?term=spring')
   await tab.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS WebVPN scope, homepage, same-tab navigation, explicit new tabs, late menu, weekly and personal schedule, GPA')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
