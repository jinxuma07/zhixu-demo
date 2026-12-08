// Windows 浏览器复测。需要 Playwright 和本机 Chrome，可用 NODE_PATH 指定依赖。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const app = path.resolve(__dirname, '..');
const share = path.dirname(app);
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'zhixu-check-'));
const evidence = path.join(app,'evidence','本轮浏览器');
fs.mkdirSync(evidence,{recursive:true});
const logs = [], errors = [];
let proc, browser, url;
async function start(){
  const command='"01 启动系统.cmd" --no-browser --port 18865 --db "'+path.join(dir,'test.sqlite3')+'"';
  proc=spawn('cmd.exe',['/d','/s','/c','"'+command+'"'],{cwd:share,windowsHide:true,windowsVerbatimArguments:true});
  url=await new Promise((resolve,reject)=>{
    let output=''; const timeout=setTimeout(()=>reject(Error('启动超时 '+output)),90000);
    proc.stdout.on('data',chunk=>{output+=chunk.toString();const m=output.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m){clearTimeout(timeout);resolve(m[0]);}});
    proc.once('exit',code=>{clearTimeout(timeout);reject(Error('启动进程退出 '+code+' '+output));});
  });
}
function stop(){if(proc&&proc.exitCode===null){execFileSync('taskkill',['/pid',String(proc.pid),'/t','/f'],{windowsHide:true,stdio:'ignore'});}proc=null;}
async function run(){
  await start();
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--no-proxy-server']});
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  const act=(action,id)=>page.locator('[data-act="'+action+'"]'+(id===undefined?'':'[data-id="'+id+'"]'));
  const fill=(name,value)=>page.locator('#entity-form [name="'+name+'"]').fill(value);
  async function save(){
    await page.locator('#entity-form button[type=submit]').click();
    await page.locator('#entity-form').waitFor({state:'hidden'});
  }
  const shot=name=>page.screenshot({path:path.join(evidence,name+'.png')});
  async function login(id){
    await page.locator('[name=username]').fill(id);await page.locator('[name=password]').fill('Demo@123');
    await page.locator('#login-form button').click();await act('account').first().waitFor();
  }
  async function logout(){await act('account').first().click();await act('logout').last().click();await page.locator('#login-form').waitFor();}
  async function nav(name){
    const link=page.locator('a[href="#'+name+'"]').first();
    await link.click();
    await page.locator('a[href="#'+name+'"][aria-current="page"]').waitFor();
  }
  await page.goto(url);await login('admin');await nav('students');
  await act('page','1').click();
  const search=page.locator('#table-search');
  await search.focus();
  const input=await search.elementHandle();
  const ime=await page.context().newCDPSession(page);
  for(const pinyin of ['z','zhi']){
    await ime.send('Input.imeSetComposition',{text:pinyin,selectionStart:pinyin.length,selectionEnd:pinyin.length});
    assert(await input.evaluate(el=>el===document.activeElement));
  }
  await ime.send('Input.insertText',{text:'知'});
  assert.equal(await search.inputValue(),'知');
  assert.match(await page.locator('.pagination').innerText(),/共 \d+ 条记录/);
  await ime.send('Input.insertText',{text:'夏'});
  assert.equal(await search.inputValue(),'知夏');
  assert.deepEqual(await page.locator('tbody strong').allTextContents(),['林知夏']);
  await search.fill('软件工程');
  assert.equal(await page.locator('tbody tr').count(),10);
  await search.fill('');
  assert.match(await page.locator('.pagination').innerText(),/共 600 条记录/);
  assert(await input.evaluate(el=>el===document.activeElement));
  await ime.detach();
  logs.push('学生管理第二页输入拼音、选字并续输，中文姓名与班级模糊查询、清空和焦点均正常');
  await nav('grades');
  await page.locator('#table-search').fill('88');assert.equal(await page.locator('tbody tr').count(),2);
  await shot('01-成绩88');logs.push('CS201 任一原始分等于 88，成绩表返回两人');
  // Keep a teacher page open while the administrator creates a section and its new student.
  const teacherContext=await browser.newContext();
  const teacherPage=await teacherContext.newPage();
  await teacherPage.goto(url);await teacherPage.locator('[data-act="quick-login"][data-id="T001"]').click();
  await teacherPage.locator('a[href="#courses"]').click();
  await nav('courses');await act('course-form','').click();
  for(const [key,value] of Object.entries({id:'LAB601',name:'综合实验',credits:'3',room:'实验楼 201',schedule:'周一 10:00',description:'分班实验'}))await fill(key,value);
  for(const tid of ['T001','T002','T003'])await page.locator('input[name="teacherIds"][value="'+tid+'"]').check();
  await page.locator('input[name="classNames"][value="计算机2401"]').check();await save();
  await teacherPage.locator('[data-act="course-detail"][data-id="LAB601"]').waitFor({timeout:18000});
  await nav('students');await act('student-form','').click();
  for(const [key,value] of Object.entries({id:'ST601',name:'林测试',className:'计算机2401',email:'test@example.invalid',phone:'13800000000'}))await fill(key,value);
  assert.equal(await page.locator('[name="year"]').inputValue(),'2024');await save();
  await teacherPage.locator('a[href="#attendance"]').click();
  const selectCourse=async(p,id)=>p.locator('[data-filter="course"]').selectOption(id);
  await selectCourse(teacherPage,'LAB601');
  await teacherPage.getByText('林测试',{exact:false}).first().waitFor({timeout:18000});
  await teacherPage.locator('[data-act="checkin.open"]').click();
  await logout();await login('ST601');await nav('attendance');await selectCourse(page,'LAB601');
  await act('checkin.sign','LAB601').click();await page.getByText('1',{exact:true}).first().waitFor();
  await teacherPage.waitForFunction(()=>document.querySelector('[data-attendance="ST601"]')?.value==='出勤',null,{timeout:18000});
  await teacherPage.locator('[data-act="checkin.close"]').click();
  await teacherPage.locator('a[href="#grades"]').click();await selectCourse(teacherPage,'LAB601');
  await teacherPage.locator('[data-act="weight-form"]').click();await teacherPage.locator('[name="preset"]').selectOption('40,0,60');
  await teacherPage.locator('#entity-form button[type="submit"]').click();
  await teacherPage.locator('[data-act="grade-form"]').first().click();
  await teacherPage.locator('[name="studentId"]').selectOption('ST601');
  await teacherPage.locator('[name="regular"]').fill('80');await teacherPage.locator('[name="final"]').fill('95');
  await teacherPage.locator('#entity-form button[type="submit"]').click();
  await teacherPage.locator('#entity-form').waitFor({state:'hidden'});
  await nav('grades');await selectCourse(page,'LAB601');
  await page.getByRole('cell',{name:'89.0',exact:true}).waitFor({timeout:18000});
  await teacherContext.close();
  logs.push('跨账号同步开课和新生入班、教师发起和结束签到、学生本人签到、40/60 权重总评 89.0');
  await logout();await login('T001');await nav('courses');await act('course-detail','CS201').click();
  await act('lesson-form','CS201').click();await fill('topic','链表插入与删除');await save();
  await act('course-detail','CS201').click();await page.getByText(/链表插入与删除/).waitFor();
  await shot('02-课次回读');await page.keyboard.press('Escape');
  await nav('assignments');await act('assignment-form','').first().click();
  await fill('title','课次验收作业');await fill('description','请说明头节点处理方法。');await fill('deadline','2099-12-31T12:00');await save();
  await logout();await login('20240001');await nav('assignments');
  async function openHomework(){
    const id=await page.evaluate(async()=>{const s=await(await fetch('/api/state')).json();return s.assignments.find(a=>a.title==='课次验收作业').id;});
    await act('assignment-detail',id).first().click();
  }
  await openHomework();await act('submission-form').click();await fill('content','用虚拟头节点统一处理。');await save();await logout();
  await login('T001');await nav('assignments');await openHomework();await act('submission-grade').first().click();await fill('score','96');await fill('feedback','头节点处理正确');await save();
  await logout();await login('20240001');await nav('assignments');await openHomework();
  await page.getByText(/教师反馈：头节点处理正确/).waitFor();await shot('03-学生反馈');await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});await page.reload();await act('account').first().waitFor({state:'attached'});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot('04-手机作业');logs.push('三角色登录和退出；教师发布、学生提交、教师评分 96、学生查看评语；390 像素页面宽度检查');
  await page.setViewportSize({width:1366,height:900});await logout();
  stop();await start();await page.goto(url);await login('20240001');await nav('assignments');await openHomework();
  await page.getByText(/教师反馈：头节点处理正确/).waitFor();await page.keyboard.press('Escape');await logout();
  logs.push('同一临时库经 CMD 重启后，学生可再次读取已批改作业');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(evidence,'结果.json'),JSON.stringify({time:new Date().toISOString(),browser:browser.version(),launcher:'01 启动系统.cmd --no-browser（由测试工具打开浏览器）',checks:logs,pageErrors:errors},null,2));
  console.log(logs.join('\n'));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();stop();});

