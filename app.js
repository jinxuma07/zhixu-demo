import {HashTable,mergeSort,kmp,MinHeap,topologicalSort,finalScore as weightedScore,defaultWeights,gpa,parseCSV} from './algorithms.mjs';
import {act,visibleState,roles,now} from './domain.mjs';
import {makeupEligible,caseStatus} from './exams.mjs';
import {DAYS,PERIODS,courseSlots,formatSlots,detectCourseConflicts,isWindowOpen,DEFAULT_WINDOW} from './scheduling.mjs';
import {createM2UI,clearQuizTimer} from './m2_ui.mjs';
import {createM3UI} from './m3_ui.mjs';
import {createM4UI} from './m4_ui.mjs';
const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={book:'M3 4h6l3 3 3-3h6v15h-6l-3 2-3-2H3z M12 7v14',dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',students:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.9 M17 3.1a4 4 0 0 1 0 7.8',teachers:'M3 3h18v13H3z M8 21l4-5 4 5 M7 8h4 M7 11h8 M16 7l2 2-2 2',courses:'M4 4h6v7H4z M14 4h6v7h-6z M4 15h6v5H4z M14 15h6v5h-6z',assignments:'M8 4H5v17h14V4h-3 M8 2h8v5H8z M8 11h8 M8 15h6',attendance:'M4 5h16v16H4z M8 2v6 M16 2v6 M4 10h16 M9 15l2 2 4-4',grades:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16v-7',records:'M8 3h8l4 5-2 9-6 4-6-4L4 8z M9 11l2 2 4-4',questions:'M21 11a9 9 0 0 1-9 9H4l-3 3V11a10 10 0 0 1 20 0z M9 8a3 3 0 0 1 6 0c0 2-3 2-3 4 M12 16h.01',notices:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',analytics:'M3 17l5-6 4 3 8-10 M16 4h4v4 M3 21h18',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M9 2h6l1 4 4 1 2 5-3 3v4l-5 3-3-2-4-1-2-5 2-3z',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',plus:'M12 5v14 M5 12h14',arrow:'M5 12h14 M14 7l5 5-5 5',down:'M6 9l6 6 6-6',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',check:'M5 12l4 4L19 6',close:'M6 6l12 12 M18 6L6 18',download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',edit:'M16 3l5 5-12 12H4v-5z M13 6l5 5',trash:'M3 6h18 M8 6V3h8v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',mail:'M3 5h18v14H3z M3 5l9 8 9-8',shield:'M12 2l9 4v6c0 6-9 10-9 10S3 18 3 12V6z M8 12l3 3 5-6',logout:'M9 3H3v18h6 M14 8l5 4-5 4 M7 12h12',menu:'M3 6h18 M3 12h18 M3 18h18',location:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',code:'M8 5l-6 7 6 7 M16 5l6 7-6 7 M14 3l-4 18',info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7h.01'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.book}"/></svg>`;
const avatar=(name,i=0,large=false)=>`<span class="avatar ${['','green','orange','purple'][i%4]} ${large?'large':''}">${E((name||'知').slice(-2))}</span>`;
const badge=(text,color='')=>`<span class="badge ${color}">${E(text)}</span>`;
const btn=(label,action,id='',primary=false,extra='')=>`<button class="btn ${primary?'primary':''} ${extra}" data-act="${action}" data-id="${E(id)}">${E(label)}</button>`;
const textBtn=(label,action,id='')=>`<button class="text-btn" data-act="${action}" data-id="${E(id)}">${E(label)}</button>`;
const empty=(message='暂无相关记录')=>`<div class="empty">${icon('book')}<br>${E(message)}</div>`;
const brand=()=>`<div class="brand"><div class="brand-mark">${icon('book')}</div><div><strong>知序</strong><small>EDUFLOW</small></div></div>`;
const art=()=>`<div class="hero-art" aria-hidden="true"><div class="art-ring"></div><div class="art-book">${icon('book')}</div><span class="art-float a">${icon('grades')}</span><span class="art-float b">${icon('check')}</span><span class="art-float c">让每一份成长被看见</span></div>`;
paths.exams=paths.records;paths.evaluations=paths.star;
paths.timetable='M3 5h18v16H3z M8 2v5 M16 2v5 M3 10h18 M9 10v11 M15 10v11';
paths.enrollment='M4 6h16 M4 12h10 M4 18h8 M16 14l2 2 4-4';
const navGroups=[
  ['教学运行',[['dashboard','教学概览'],['timetable','周课表'],['courses','课程管理'],['enrollment','选课中心'],['teachers','教师团队']]],
  ['课堂与考评',[['assignments','作业中心'],['attendance','课堂考勤'],['grades','成绩管理'],['exams','考务与重修'],['evaluations','课程评价']]],
  ['学生与发展',[['students','学生管理'],['records','成长档案'],['questions','答疑辅导'],['notices','通知中心']]],
  ['数据与系统',[['analytics','学情分析'],['settings','系统与数据']]],
];
const navItems=navGroups.flatMap(([,items])=>items);
const KEY='zhixu-data-v1';let fullState,state,user,csrf,backend=false,smtp=false,production=false,route='dashboard',filters={},lastFocus=null;
const deadlineDate=v=>new Date(v+'+08:00');
const today=()=>now().slice(0,10), find=(k,id)=>state[k].find(x=>x.id===id),courseName=id=>find('courses',id)?.name||id,studentName=id=>find('students',id)?.name||id,teacherName=id=>find('teachers',id)?.name||id,isStaff=()=>user?.role!=='student',isAdmin=()=>user?.role==='admin';
function toast(message,error=false){$('#toast-root').innerHTML=`<div class="toast ${error?'error':''}">${icon(error?'info':'check')}${E(message)}</div>`;setTimeout(()=>$('#toast-root').innerHTML='',3500);}
async function request(path,body){const res=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf||''}:{},body:body?JSON.stringify(body):undefined});const data=await res.json();if(!res.ok)throw Error(data.error||'请求失败');return data;}
async function mutate(type,payload){
  if(backend)state=await request('/api/action',{type,payload});
  else{
    const commit=()=>{
      const saved=JSON.parse(localStorage.getItem(KEY));
      fullState=act(saved?.campusRevision?saved:fullState,user,type,payload);
      localStorage.setItem(KEY,JSON.stringify(fullState));
      state=visibleState(fullState,user);
    };
    if(navigator.locks)await navigator.locks.request(KEY,commit);else commit();
  }
  render();
}
async function loadDemoState(saved){
  if(saved?.version===1 && saved.campusRevision===1 && saved.examPlans && saved.m1Revision===1 && saved.m2Revision===1 && saved.m3Revision===1 && saved.m4Revision===1)return saved;
  const {previousGradeScores,...seed}=await(await fetch('./seed.json')).json();
  if(saved?.version!==1)return seed;
  saved.examPlans??=seed.examPlans.filter(p=>saved.courses.some(c=>c.id===p.courseId));
  if(saved.campusRevision!==1){
    const fields=['regular','midterm','final'];
    const defaults=new Map(seed.grades.map(grade=>[grade.id,grade]));
    for(const grade of saved.grades){
      const previous=previousGradeScores[grade.id];
      if(!saved.demoGradeRevision && previous && fields.every((field,i)=>grade[field]===previous[i])){
        for(const field of fields)grade[field]=defaults.get(grade.id)[field];
      }
    }
    const addedCourses=new Map();
    for(const [kind,legacyCount] of [['students',30],['teachers',3],['courses',3],['grades',90]]){
      const existing=new Map(saved[kind].map(row=>[row.id,row]));
      seed[kind].forEach((row,index)=>{
        const old=existing.get(row.id);
        if(index<legacyCount){
          if(kind==='students'&&old&&['计算机2401','软件工程2402'].includes(old.className))
            Object.assign(old,{year:row.year,major:row.major,className:row.className});
          if(kind==='courses'&&old&&old.studentIds.length===row.studentIds.length&&row.studentIds.every(id=>old.studentIds.includes(id)))
            old.classNames??=row.classNames;
          return;
        }
        if(old)return;
        if((kind==='students'||kind==='teachers')&&saved[kind==='students'?'teachers':'students'].some(x=>x.id.toLowerCase()===row.id.toLowerCase()))return;
        if(kind==='courses'){
          if(!row.teacherIds.every(id=>saved.teachers.some(t=>t.id===id)))return;
          if((row.category||'必修')==='必修')row.studentIds=saved.students.filter(s=>row.classNames.includes(s.className)).map(s=>s.id);
          addedCourses.set(row.id,new Set(row.studentIds));
        }
        if(kind==='grades'&&!addedCourses.get(row.courseId)?.has(row.studentId))return;
        saved[kind].push(row);
      });
    }
    saved.campusRevision=seed.campusRevision;
    saved.demoGradeRevision=seed.demoGradeRevision;
  }
  if(saved.m1Revision!==1){
    for(const c of saved.courses){c.category??='必修';c.slots=courseSlots(c);c.waitlist??=[];}
    saved.enrollmentWindows??=seed.enrollmentWindows||[{...DEFAULT_WINDOW}];
    const existingIds=new Set(saved.courses.map(c=>c.id));
    const validTeachers=new Set(saved.teachers.map(t=>t.id));
    const validStudents=new Set(saved.students.map(s=>s.id));
    for(const c of seed.courses){
      if(c.category==='选修'&&!existingIds.has(c.id)&&c.teacherIds.every(id=>validTeachers.has(id))&&c.studentIds.every(id=>validStudents.has(id)))saved.courses.push(c);
    }
    saved.m1Revision=1;
  }
  if(saved.m2Revision!==1){
    const courseIds=new Set(saved.courses.map(c=>c.id));
    const studentIds=new Set(saved.students.map(s=>s.id));
    for(const kind of ['resources','quizzes','quizAttempts']){
      saved[kind]??=[];
      const seen=new Set(saved[kind].map(x=>x.id));
      for(const row of seed[kind]||[]){
        if(seen.has(row.id)||!courseIds.has(row.courseId))continue;
        if(row.studentId&&!studentIds.has(row.studentId))continue;
        saved[kind].push(row);
      }
    }
    saved.m2Revision=1;
  }
  if(saved.m3Revision!==1){
    const courseIds=new Set(saved.courses.map(c=>c.id));
    const studentIds=new Set(saved.students.map(s=>s.id));
    for(const kind of ['leaveRequests','gradeAppeals']){
      saved[kind]??=[];
      const seen=new Set(saved[kind].map(x=>x.id));
      for(const row of seed[kind]||[]){
        if(seen.has(row.id)||!studentIds.has(row.studentId))continue;
        if(row.courseId&&!courseIds.has(row.courseId))continue;
        saved[kind].push(row);
      }
    }
    saved.m3Revision=1;
  }
  if(saved.m4Revision!==1){
    const courseIds=new Set(saved.courses.map(c=>c.id));
    const studentIds=new Set(saved.students.map(s=>s.id));
    for(const kind of ['warningCases','retakeCases']){
      saved[kind]??=[];
      const seen=new Set(saved[kind].map(x=>x.id));
      for(const row of seed[kind]||[]){
        if(seen.has(row.id)||!studentIds.has(row.studentId))continue;
        if(row.courseId&&!courseIds.has(row.courseId))continue;
        saved[kind].push(row);
      }
    }
    for(const g of seed.grades||[]){
      if(g.examStatus&&g.examStatus!=='正常'){
        const old=saved.grades.find(x=>x.id===g.id);
        if(old&&(!old.examStatus||old.examStatus==='正常')&&!old.examResult)old.examStatus=g.examStatus;
      }
    }
    saved.m4Revision=1;
  }
  localStorage.setItem(KEY,JSON.stringify(saved));
  return saved;
}
async function initialize(){try{const health=await fetch('/api/health');if(health.ok){const h=await health.json();backend=h.backend===true;smtp=!!h.smtp;production=h.mode==='production';}}catch{}if(backend){try{const session=await request('/api/session');user=session.user;csrf=session.csrf;state=await request('/api/state');}catch{}}else{const isLocal=['127.0.0.1','localhost','::1',''].includes(location.hostname);if(isLocal&&!new URLSearchParams(location.search).has('demo')){document.querySelector('#app').textContent='未连接教学服务，请通过启动系统.cmd 打开。';return;}let saved;try{saved=JSON.parse(localStorage.getItem(KEY));}catch{}fullState=await loadDemoState(saved);try{user=JSON.parse(sessionStorage.getItem('zhixu-user'));}catch{}if(user)state=visibleState(fullState,user);}resetFilters();if(user)render();else loginView();}
function resetFilters(){filters={q:'',mode:'fuzzy',sort:'id',course:'CS201',year:'',major:'',className:'',gradeField:'raw',type:'all',tab:'all',page:1,date:today(),ttMode:'',ttTarget:'',assignMode:'assignments',attMode:'checkin',gradeMode:'table',m3Stage:'all',examMode:'makeup',anaMode:'overview',m4Stage:'all'};}
function loginView(){document.title='登录 · 知序智慧教学管理系统';$('#app').innerHTML=`<div class="login-page"><section class="login-visual">${brand()}<div class="login-intro"><div class="eyebrow">A BETTER WAY TO TEACH & LEARN</div><h1>让教学井然有序<br>让成长清晰可见</h1><p>连接课程、教师与学生<br>在每一个教学环节，发现更多可能。</p><div class="login-tags"><span>教学协同</span><span>学情洞察</span><span>成长记录</span></div></div>${art()}<div class="login-footer">智慧教学管理系统 · 数据结构课程项目</div></section><section class="login-form-wrap"><div class="login-form"><h2>欢迎来到知序</h2><p>登录你的教学空间，开启今天的学习与协作。</p><form id="login-form"><label class="field">账号<input name="username" autocomplete="username" placeholder="请输入学号或工号" required value="admin"></label><label class="field">密码<input type="password" name="password" autocomplete="current-password" placeholder="请输入密码" required value="${production?'':'Demo@123'}"></label><div class="form-error"></div><button class="btn primary" type="submit">登录教学空间 ${icon('arrow')}</button></form>${production?'<p class="login-hint">正式模式 · 使用管理员分配的独立账号密码</p>':`<p class="tiny muted" style="margin:28px 0 10px">选择演示身份快速体验</p><div class="quick-login">${btn('教务管理员','quick-login','admin')}${btn('任课教师','quick-login','T001')}${btn('学生','quick-login','20240001')}</div><div class="login-hint"><b>${backend?'本地服务模式 · SQLite 持久化':'浏览器演示模式 · 本机保存'}</b><br>演示账号：admin / T001 / 20240001<br>演示密码：Demo@123 · 数据均为虚构<br>${backend?'角色权限由后端校验。':'演示身份由浏览器切换，正式权限请使用本地后端。'}</div>`}</div></section></div>`;$('#login-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);await login(f.get('username'),f.get('password'),e.target);};}
async function login(username,password,form){try{if(backend){const s=await request('/api/login',{username,password});user=s.user;csrf=s.csrf;state=await request('/api/state');}else{if(password!=='Demo@123')throw Error('账号或密码错误');const person=fullState.teachers.find(x=>x.id===username)||fullState.students.find(x=>x.id===username);if(username!=='admin'&&!person)throw Error('账号或密码错误');user={id:username,name:username==='admin'?'教务管理员':person.name,role:username==='admin'?'admin':fullState.teachers.some(t=>t.id===username)?'teacher':'student'};sessionStorage.setItem('zhixu-user',JSON.stringify(user));state=visibleState(fullState,user);}location.hash='dashboard';route='dashboard';resetFilters();render();}catch(e){const err=form?.querySelector('.form-error');if(err){err.textContent=e.message;err.style.display='block';}else toast(e.message,true);}}
function shell(content){
  const studentLabels={'students':'个人信息','grades':'我的成绩','attendance':'我的考勤','records':'我的成长'};
  const navHtml=navGroups.map(([group,items],gi)=>{
    const visible=items.filter(([id])=>!(user.role==='student'&&['teachers'].includes(id)));
    if(!visible.length)return '';
    return `<div class="nav-label" ${gi?'style="margin-top:16px"':''}>${E(group)}</div>`+visible.map(([id,label])=>`<a href="#${id}" class="${route===id?'active':''}" ${route===id?'aria-current="page"':''}>${icon(id)}<span>${E(user.role==='student'?(studentLabels[id]||label):label)}</span></a>`).join('');
  }).join('');
  return `<div class="mobile-overlay" data-act="menu"></div><aside class="sidebar">${brand()}<nav class="nav">${navHtml}</nav><div class="sidebar-foot"><div class="storage-label"><i></i>${backend?'本地服务已连接':'浏览器本地演示'}</div><div class="side-note">2026–2027 学年 秋季学期<br>让每一份成长被看见</div></div></aside><div class="workspace"><header class="topbar"><button class="icon-btn mobile-menu" data-act="menu" aria-label="打开导航">${icon('menu')}</button><div class="crumb">教学工作台 <span>/</span><b>${navItems.find(x=>x[0]===route)?.[1]||'教学概览'}</b></div><div class="top-actions"><form id="global-search" class="global-search">${icon('search')}<input aria-label="搜索学生或教师" placeholder="搜索学生、教师…"></form><span class="semester">2026–2027 秋季学期</span><button class="icon-btn" data-act="navigate" data-id="notices" aria-label="查看教学通知">${icon('notices')}<i class="dot"></i></button><button class="user-button" data-act="account">${avatar(user.name)}<span>${E(user.name)}<small>${roles[user.role]}</small></span>${icon('down')}</button></div></header><main class="content" id="main-content">${content}<div class="section-note">知序 EDUFLOW · 智慧教学管理系统　|　${backend?'SQLite 数据服务':'数据保存在当前浏览器'}　|　虚构演示数据</div></main></div>`;}
function heading(title,desc,actions=''){return `<div class="page-heading"><div><h1>${title}</h1><p>${desc}</p></div><div class="heading-actions">${actions}</div></div>`;}
function panel(title,body,action='',desc=''){return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${desc?`<p>${desc}</p>`:''}</div>${action}</div><div class="panel-body">${body}</div></section>`;}
function metric(label,value,unit,note,ico,color=''){return `<div class="metric"><div><div class="metric-label">${label}</div><div class="metric-value">${E(value)}<small>${unit}</small></div><div class="metric-note">${note}</div></div><div class="metric-icon ${color}">${icon(ico)}</div></div>`;}
function distribution(grades){const buckets=[0,0,0,0,0];grades.forEach(g=>{const n=finalScore(g);buckets[n<60?0:n<70?1:n<80?2:n<90?3:4]++;});const max=Math.max(1,...buckets);return `<div class="bar-chart" role="img" aria-label="成绩分布：${buckets.join('、')} 人"><div class="hidden">${buckets}</div>${buckets.map((n,i)=>`<div class="bar-col"><div class="bar" style="height:${Math.max(1,n/max*83)}%"><em>${n}</em></div><span class="bar-label">${['60 以下','60–69','70–79','80–89','90–100'][i]}</span></div>`).join('')}</div>`;}
function finalScore(g){return g.retakeResult?.effective??g.examResult?.effective??(g.examStatus&&g.examStatus!=='正常'?0:weightedScore(g,find('courses',g.courseId)?.weights));}
function courseLabel(c){return [c.name,(c.classNames||[]).join('、')||c.id].join(' · ');}
function classOptions(){return [...new Set(state.students.map(s=>s.className))].sort();}
function examPlanForm(){
  const plan=state.examPlans?.find(x=>x.courseId===filters.course)||{};
  const dates=[['regularAt','正考开始'],['confirmFrom','确认开始'],['confirmUntil','确认截止'],['examAt','补缓考开始']];
  formModal('设置补缓考安排',dates.map(([k,l])=>field(l+'（北京时间）',k,plan[k]||'','datetime-local')).join('')+field('考场','room',plan.room||'','text','maxlength="80"'),'exam.plan',{courseId:filters.course});
}
function exams(){
  const mode=filters.examMode||'makeup', pend=m4.pendingRetakeCount();
  const modeTabs=`<div class="tabs"><button class="tab ${mode==='makeup'?'active':''}" data-act="exam-mode" data-id="makeup">补考与缓考</button><button class="tab ${mode==='retakes'?'active':''}" data-act="exam-mode" data-id="retakes">重修管理 ${pend?`(${pend} 待办)`:''}</button></div>`;
  if(mode==='retakes')return heading('考务与重修','自动识别须重修课程，支持跟班重修冲突校验、审核与不设 60 分上限记分发布。')+modeTabs+m4.renderRetakesPanel();
  const c=find('courses',filters.course);
  if(!c)return empty('暂无课程');
  const plan=state.examPlans?.find(x=>x.courseId===c.id),moment=now().replace(' ','T');
  const head=heading('考务与重修','查看本教学班的补缓考资格、确认时间与重修办理。',isAdmin()?btn('设置考务安排','exam-plan','',true):'')+modeTabs;
  const select=`<div class="toolbar">${courseSelect()}</div>`;
  if(!plan)return head+`<section class="panel">${select}${empty('本教学班尚未发布补缓考安排')}</section>`;
  const when=v=>E(v.replace('T',' '));
  const schedule=`<div class="stats-inline"><span>正考 ${when(plan.regularAt)}</span><span>参加确认 ${when(plan.confirmFrom)} 至 ${when(plan.confirmUntil)}</span><span>补缓考 ${when(plan.examAt)} · ${E(plan.room)}</span></div>`;
  const cases=new Map((state.examCases||[]).filter(x=>x.courseId===c.id).map(x=>[x.studentId,x]));
  const grades=new Map(state.grades.filter(x=>x.courseId===c.id).map(x=>[x.studentId,x]));
  const confirmable=plan.confirmFrom<=moment&&moment<plan.confirmUntil;
  const result=[];
  for(const sid of c.studentIds){
    const g=grades.get(sid),row=cases.get(sid),eligible=makeupEligible(g,c);
    if(isStaff()&&!row&&!eligible)continue;
    const controls=[];
    let kind=row?.kind||(eligible?'补考':'—');
    let status=row?caseStatus(row,plan,moment):eligible?(moment>=plan.confirmUntil?'逾期未确认':'待确认'):!g?'尚未记分':g.examStatus&&g.examStatus!=='正常'?g.examStatus+' · 须重修':'无补考资格';
    if(user.role==='student'){
      if((!row||row.stage==='已驳回')&&!g&&moment<plan.regularAt)controls.push(btn('申请缓考','exam-defer',sid,true));
      if(confirmable&&(row?.stage==='待确认'||((!row||row.stage==='已驳回')&&eligible)))controls.push(btn('确认参加','exam-join',sid,true),btn('放弃资格','exam-decline',sid));
    }else if(row){
      if((user.role==='teacher'&&row.stage==='待教师核实')||(isAdmin()&&row.stage==='待教务审批'))controls.push(btn('审核申请','exam-review',sid));
      if(user.role==='teacher'&&['已确认','待发布'].includes(row.stage)&&moment>=plan.examAt)controls.push(btn('登记成绩','exam-score',sid));
      if(isAdmin()&&row.stage==='待发布')controls.push(btn('发布成绩','exam-publish',sid,true));
    }
    const history=row?.reviews?.map(r=>`${r.decision} · ${r.opinion}`).join(' / ');
    const reason=row?.reason?`<small>${E(row.reason)} · 材料说明：${E(row.material)}</small>`:'';
    const marks=row?.recorded!=null?`卷面 ${E(row.paper)} · 记载 ${E(row.recorded)}${row.effective!=null?' · 计入 '+E(row.effective):''}`:'—';
    result.push(`<tr><td>${E(studentName(sid))}<small>${E(sid)}</small></td><td>${E(kind)}</td><td>${badge(status)}${reason}${history?`<small>${E(history)}</small>`:''}</td><td>${g&&kind!=='缓考'?E(row?.original??weightedScore(g,c.weights)):'—'}</td><td>${marks}</td><td>${controls.join(' ')||'—'}</td></tr>`);
  }
  return head+`<section class="panel">${select}${schedule}<div class="table-wrap"><table><thead><tr><th>学生</th><th>类型</th><th>办理状态</th><th>正考总评</th><th>补缓考成绩</th><th>操作</th></tr></thead><tbody>${result.join('')}</tbody></table></div>${result.length?'':empty('暂无申请或具备补考资格的学生')}</section>`;
}
function examAction(action,sid){
  const p={courseId:filters.course,studentId:sid},row=state.examCases?.find(r=>r.courseId===p.courseId&&r.studentId===sid);
  if(action==='exam-plan')return examPlanForm();
  if(action==='exam-defer')return formModal('申请缓考',field('申请事由','reason','','textarea','maxlength="500"')+field('证明材料说明或凭证编号','material','','text','maxlength="500"'),'exam.defer',p);
  if(action==='exam-review')return formModal('审核缓考申请',`<div class="notice-info">${E(row.reason)}<br>${E(row.material)}</div>`+selectField('审核结论','decision',[['通过','通过'],['驳回','驳回']],'通过')+field('审核意见','opinion','','textarea','maxlength="500"'),'exam.review',p);
  if(action==='exam-score'){
    formModal('登记补缓考成绩',selectField('到考情况','attendance',[['到考','到考'],['缺考','缺考']],row.attendance||'到考')+
      (row.kind==='缓考'?field('平时成绩','regular',row.regular??'','number','min="0" max="100" step="0.1"'):'')+
      field('考试卷面分','paper',row.paper??'','number','min="0" max="100" step="0.1"'),'exam.score',p);
    const form=$('#entity-form'),toggle=()=>{for(const input of form.querySelectorAll('input[type=number]'))input.disabled=form.elements.attendance.value==='缺考';};
    form.elements.attendance.onchange=toggle;toggle();return;
  }
  const publish=action==='exam-publish',decline=action==='exam-decline',title=publish?'发布成绩':decline?'放弃资格':'确认参加';
  confirmAction(title,publish?'发布后学生可查看成绩，系统将更新该课程的总评与绩点。':decline?'放弃后无法再次确认本次考试。':'确认后将按当前考场安排参加考试。',async()=>{await mutate(publish?'exam.publish':'exam.confirm',{...p,choice:decline?'放弃':'参加'});toast('已'+title);});
}
function evaluations(){
  const c=find('courses',filters.course);
  if(!c)return empty('暂无可评价的课程');
  const open=c.evaluationOpen!==false,items=(state.evaluations||[]).filter(x=>x.courseId===c.id);
  const head=heading('课程评价',courseLabel(c),isAdmin()?btn(open?'截止评价':'开放评价','evaluation-window',c.id):'');
  const selector=`<div class="toolbar">${courseSelect()}${badge(open?'评价开放中':'评价已截止',open?'green':'gray')}</div>`;
  let body='';
  if(user.role==='student'){
    const own=items[0];
    body=own?`<p>已提交评价</p><p>教学内容 ${own.content} 分 · 授课表达 ${own.clarity} 分 · 教学反馈 ${own.feedback} 分</p><p>${E(own.comment)}</p>`:open?btn('填写课程评价','evaluation-form',c.id,true):empty('本课程的评价已截止');
  }else if(user.role==='teacher'&&open)body=empty('评价截止后可查看汇总与匿名意见');
  else if(!items.length)body=empty('尚未收到评价');
  else{
    const average=k=>(items.reduce((sum,r)=>sum+r[k],0)/items.length).toFixed(1);
    body=`<div class="stats-inline"><span><b>${items.length}</b> 份评价</span><span>教学内容 <b>${average('content')}</b> / 5</span><span>授课表达 <b>${average('clarity')}</b> / 5</span><span>教学反馈 <b>${average('feedback')}</b> / 5</span></div><h3>匿名意见</h3>${items.filter(r=>r.comment).map(r=>`<p>${E(r.comment)}</p>`).join('')||'暂无文字意见'}`;
  }
  return head+`<section class="panel">${selector}<div class="panel-body">${body}</div></section>`;
}
function evaluationForm(cid){
  const options=[['','请选择'],...[1,2,3,4,5].map(v=>[String(v),v+' 分'])];
  formModal('填写课程评价',`<p class="field full">${E(courseLabel(find('courses',cid)))} · 1 分为最低，5 分为最高。任课教师看到的结果不显示姓名和学号。</p>`+
    [['content','教学内容'],['clarity','授课表达'],['feedback','教学反馈']].map(([k,l])=>selectField(l,k,options,'')).join('')+
    '<label class="field full">意见或建议（选填）<textarea name="comment" maxlength="500"></textarea></label>','evaluation.submit',{courseId:cid});
}
function studentAverage(id){const rows=state.grades.filter(x=>x.studentId===id);let total=0,credits=0;for(const g of rows){const cr=find('courses',g.courseId)?.credits||1;credits+=cr;total+=gpa(finalScore(g))*cr;}return credits?total/credits:0;}
function severity(id){return state.records.filter(x=>x.studentId===id&&x.type==='不良记录').reduce((sum,x)=>sum+Number(x.severity),0);}
function riskRows(){return mergeSort(state.students.map(s=>{const gs=state.grades.filter(x=>x.studentId===s.id),avg=gs.length?gs.reduce((a,g)=>a+finalScore(g),0)/gs.length:0,absence=state.attendance.filter(x=>x.studentId===s.id&&x.status==='缺勤').length;return {...s,avg,absence,risk:absence*20+severity(s.id)*10+(gs.length?Math.max(0,65-avg):0)};}).filter(s=>s.risk>0),(a,b)=>b.risk-a.risk);}
function dashboard(){const pending=state.submissions.filter(s=>s.score==null).length,att=state.attendance.filter(x=>x.date===today()),rate=att.length?(att.filter(x=>x.status==='出勤'||x.status==='迟到').length/att.length*100).toFixed(1):'—';const qs=state.questions.filter(q=>!q.answer),tasks=mergeSort(state.assignments,(a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,3),risk=riskRows();const date=new Date().toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',weekday:'long'});return heading('教学概览','把握教学进度，关注每一位学生的成长。',btn('导出教学数据','export-summary'))+`<section class="hero"><div class="hero-copy"><div class="eyebrow">${date} · 秋季学期</div><h2>${user.role==='student'?'每一步学习，都在积累成长。':`你好，${E(user.name)}。今天也从容教学。`}</h2><p>${user.role==='student'?`你已选修 ${state.courses.length} 门课程，随时查看作业、成绩和课堂安排。`:`还有 ${pending} 份作业等待批改，${qs.length} 条答疑需要关注。<br>教学事务尽在掌握，留更多时间给课堂。`}</p>${btn(user.role==='student'?'查看我的作业':'进入作业中心','navigate','assignments')}</div>${art()}</section><div class="metric-grid">${metric(user.role==='student'?'我的课程':'开设课程',state.courses.length,'门','<b>有序推进</b>　课程学习与教学','book')}${metric(user.role==='student'?'加权绩点':'在读学生',user.role==='student'?studentAverage(user.id).toFixed(2):state.students.length,user.role==='student'?'/ 4.00':'人',user.role==='student'?'按课程学分加权':`覆盖 ${new Set(state.students.map(x=>x.className)).size} 个教学班`,'students','green')}${metric('待批改作业',pending,'份',`${state.assignments.length} 项作业已发布`,'assignments','orange')}${metric('今日出勤率',rate,rate==='—'?'':'%',att.length?`${att.length} 条考勤 · 迟到计入出勤`:'今日尚无考勤记录','attendance','purple')}</div><div class="grid-main"><div>${panel('教学待办',tasks.map((a,i)=>{const count=state.submissions.filter(x=>x.assignmentId===a.id&&x.score==null).length;return `<div class="task-row"><div class="square">${icon('assignments')}</div><div class="task-text"><strong>${E(a.title)}</strong><small>${E(courseName(a.courseId))} · 截止 ${E(a.deadline.replace('T',' '))}</small></div>${badge(count?`${count} 份待批改`:deadlineDate(a.deadline)<new Date()?'已截止':'进行中',count?'orange':'')}${textBtn(user.role==='student'?'查看':'处理','assignment-detail',a.id)}</div>`;}).join(''),textBtn('全部作业 →','navigate','assignments'))}${panel('课程成绩分布',distribution(state.grades.filter(x=>x.courseId==='CS201')),badge('数据结构'),'总评成绩 = 平时 30% + 期中 20% + 期末 50%')}${panel('学情关注',risk.length?risk.slice(0,4).map((s,i)=>`<div class="task-row">${avatar(s.name,i)}<div class="task-text"><strong>${E(s.name)} ${badge(s.absence?'考勤关注':'学习关注',s.absence?'orange':'red')}</strong><small>${E(s.className)} · 缺勤 ${s.absence} 次 · 档案严重度 ${severity(s.id)}</small></div>${textBtn('查看档案','student-detail',s.id)}</div>`).join(''):empty('当前没有触发预警的学生'),textBtn('查看分析 →','navigate','analytics'))}</div><div>${panel('课程安排',state.courses.map((c,i)=>`<div class="course-mini"><span class="square">${icon('book')}</span><div><strong>${E(c.name)}</strong><p>${E(c.room)} · ${E(c.teacherIds.map(teacherName).join(' / '))}</p></div><span class="time">${E(c.schedule.split(' ')[0])}</span></div>`).join(''),textBtn('课程详情 →','navigate','courses'))}${panel('教学通知',state.notices.slice(0,3).map(n=>`<div class="notice-row">${badge(courseName(n.courseId)||'全校通知')}<strong>${textBtn(n.title,'notice-detail',n.id)}</strong><p>${E(n.content.slice(0,60))}${n.content.length>60?'…':''}</p><p style="margin-top:9px">${E(n.createdAt)} · ${E(n.author)}</p></div>`).join('')||empty('暂无教学通知'),textBtn('全部 →','navigate','notices'))}${panel('教学空间',`<div class="notice-info" style="margin:0">${icon('shield')} ${backend?'后端权限校验已启用，业务数据保存至 SQLite。':'当前使用浏览器演示数据，刷新后保留。后端版本提供登录鉴权与 SQLite 持久化。'}<br><br>${state.teachers.length} 名教师共同参与教学 · 课程人数要求由系统校验</div>`)}</div></div>`;}
const option=(value,label,selected)=>`<option value="${E(value)}" ${String(value)===String(selected)?'selected':''}>${E(label)}</option>`;
function searchToolbar(extra='',sortOptions=[['id','学号升序'],['gpa','加权绩点降序'],['name','姓名排序'],['severity','记录严重度降序']]){return `<div class="toolbar"><label class="searchbox">${icon('search')}<input data-filter="q" id="table-search" aria-label="查询关键词" placeholder="输入姓名、学号或班级" value="${E(filters.q)}"></label><select data-filter="mode" aria-label="查询方式">${option('fuzzy','模糊查询',filters.mode)}${option('exact','精确查询编号',filters.mode)}</select>${extra}<span class="spacer"></span><select data-filter="sort" aria-label="排序方式">${sortOptions.map(([v,l])=>option(v,l,filters.sort)).join('')}</select></div>`;}
function queryRows(rows,fields=['id','name','className']){if(!filters.q.trim())return rows;const q=filters.q.trim();if(filters.mode==='exact'){const hash=new HashTable(Math.max(97,rows.length*2+1));rows.forEach(x=>hash.set(x.id,x));const x=hash.get(q);return x?[x]:[];}return rows.filter(row=>fields.some(k=>kmp(row[k]||'',q)));}
function paginated(rows,renderRows,header){const pages=Math.max(1,Math.ceil(rows.length/10));filters.page=Math.min(filters.page,pages);const slice=rows.slice((filters.page-1)*10,filters.page*10);return `<div class="table-wrap"><table><thead><tr>${header.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${slice.map(renderRows).join('')}</tbody></table>${!slice.length?empty('没有找到匹配记录，试试其他关键词'):''}</div><div class="pagination"><span>共 ${rows.length} 条记录 · 每页 10 条</span><div class="page-buttons"><button class="btn" data-act="page" data-id="-1" ${filters.page<=1?'disabled':''}>上一页</button><span>${filters.page} / ${pages}</span><button class="btn" data-act="page" data-id="1" ${filters.page>=pages?'disabled':''}>下一页</button></div></div>`;}
function studentFilters(){
    return [['year','年级'],['major','专业'],['className','班级']].map(([key,label])=>{
      const values=[...new Set(state.students.map(s=>s[key]).filter(Boolean))].sort();
      return `<select data-filter="${key}" aria-label="${label}">${option('','全部'+label,filters[key])}${values.map(v=>option(v,v,filters[key])).join('')}</select>`;
    }).join('');
  }
function studentRows(){return mergeSort(queryRows(state.students.filter(s=>['year','major','className'].every(k=>!filters[k]||s[k]===filters[k])),['id','name','className','year','major']),(a,b)=>filters.sort==='gpa'?studentAverage(b.id)-studentAverage(a.id):filters.sort==='severity'?severity(b.id)-severity(a.id):String(a[filters.sort]||a.id).localeCompare(String(b[filters.sort]||b.id),'zh-CN'));}
function students(){return heading(user.role==='student'?'个人信息':'学生管理','学生信息、学习表现与成长档案，在这里汇聚。',`${(isAdmin()?btn('导入 CSV','import','students'):'')+btn('导出 CSV','export','students')}${isAdmin()?btn('＋ 新增学生','student-form','',true):''}`)+`<section class="panel">${searchToolbar(studentFilters())}<div id="search-results">${studentResults()}</div></section>`;}
function studentResults(){return paginated(studentRows(),(s,i)=>`<tr><td><div class="person-cell">${avatar(s.name,i)}<div><strong>${E(s.name)}</strong><small>${E(s.id)}</small></div></div></td><td>${E(s.year||"—")}</td><td>${E(s.major||"—")}</td><td>${E(s.className)}</td><td>${E(s.email)}</td><td>${badge(s.status,'green')}</td><td><span class="score">${studentAverage(s.id).toFixed(2)}</span><span class="tiny muted"> / 4.00</span></td><td>${severity(s.id)?badge(`严重度 ${severity(s.id)}`,'orange'):badge('良好','green')}</td><td>${textBtn('查看','student-detail',s.id)}${isAdmin()?textBtn('编辑','student-form',s.id):''}</td></tr>`,['学生','年级','专业','班级','邮箱','学籍状态','加权绩点','成长状态','操作']);}
function teachers(){return heading('教师团队','协同授课、各展所长，共建更好的教学体验。',isAdmin()?btn('＋ 新增教师','teacher-form','',true):'')+`<section class="panel">${searchToolbar('',[['id','工号升序'],['rating','教学效果降序']])}</section><div id="search-results">${teacherResults()}</div>`;}
function teacherResults(){let rows=queryRows(state.teachers,['id','name','title','department']);rows=mergeSort(rows,(a,b)=>filters.sort==='rating'?b.rating-a.rating:a.id.localeCompare(b.id));return `<div class="cards">${rows.map((t,i)=>`<section class="course-card teacher-card">${avatar(t.name,i,true)}<h2>${E(t.name)}</h2>${badge(t.title)}<p>${E(t.department)} · ${E(t.id)}</p><p>${E(t.email)}</p><div class="teacher-stat"><div><b>${state.courses.filter(c=>c.teacherIds.includes(t.id)).length}</b><span>任教课程</span></div><div><b>${Number(t.rating).toFixed(1)}</b><span>教学评价 / 5</span></div></div><div style="margin-top:20px">${textBtn('任教详情','teacher-detail',t.id)}${isAdmin()?textBtn('编辑信息','teacher-form',t.id):''}</div></section>`).join('')}</div>${!rows.length?empty('未找到教师'):''}`;}
function timetable(){
  const rooms=[...new Set(state.courses.map(c=>c.room).filter(Boolean))].sort();
  const classes=classOptions();
  const mode=filters.ttMode||(isAdmin()?'class':user.role==='teacher'?'teacher':'student');
  let target=filters.ttTarget, items=[];
  let selectorHtml='';
  if(user.role==='student'){
    items=state.courses;
  }else if(user.role==='teacher'){
    const opts=[['teacher','我的授课课表'],['room','任教教室课表']];
    selectorHtml=`<select data-filter="ttMode" aria-label="课表视角">${opts.map(([v,l])=>option(v,l,mode)).join('')}</select>`;
    if(mode==='room'){
      if(!rooms.includes(target))target=rooms[0]||'';
      selectorHtml+=`<select data-filter="ttTarget" aria-label="选择教室">${rooms.map(r=>option(r,r,target)).join('')}</select>`;
      items=state.courses.filter(c=>c.room===target);
    }else{
      items=state.courses.filter(c=>c.teacherIds.includes(user.id));
    }
  }else{
    const opts=[['class','按行政班'],['student','按学生'],['teacher','按教师'],['room','按教室']];
    selectorHtml=`<select data-filter="ttMode" aria-label="课表视角">${opts.map(([v,l])=>option(v,l,mode)).join('')}</select>`;
    if(mode==='class'){
      if(!classes.includes(target))target=classes[0]||'';
      selectorHtml+=`<select data-filter="ttTarget" aria-label="选择班级">${classes.map(v=>option(v,v,target)).join('')}</select>`;
      const members=new Set(state.students.filter(s=>s.className===target).map(s=>s.id));
      items=state.courses.filter(c=>(c.classNames||[]).includes(target)||c.studentIds.some(sid=>members.has(sid)&&c.category!=='选修'));
    }else if(mode==='student'){
      if(!state.students.some(s=>s.id===target))target=state.students[0]?.id||'';
      selectorHtml+=`<select data-filter="ttTarget" aria-label="选择学生">${state.students.map(s=>option(s.id,`${s.name} · ${s.id} (${s.className})`,target)).join('')}</select>`;
      items=state.courses.filter(c=>c.studentIds.includes(target));
    }else if(mode==='teacher'){
      if(!state.teachers.some(t=>t.id===target))target=state.teachers[0]?.id||'';
      selectorHtml+=`<select data-filter="ttTarget" aria-label="选择教师">${state.teachers.map(t=>option(t.id,`${t.name} · ${t.id}`,target)).join('')}</select>`;
      items=state.courses.filter(c=>c.teacherIds.includes(target));
    }else{
      if(!rooms.includes(target))target=rooms[0]||'';
      selectorHtml+=`<select data-filter="ttTarget" aria-label="选择教室">${rooms.map(r=>option(r,r,target)).join('')}</select>`;
      items=state.courses.filter(c=>c.room===target);
    }
  }
  const grid=new Map();
  let slotCount=0;
  for(const c of items){
    for(const s of courseSlots(c)){
      const k=`${s.day}:${s.period}`;
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push(c);
      slotCount++;
    }
  }
  const reqCredits=items.filter(c=>(c.category||'必修')==='必修').reduce((s,c)=>s+Number(c.credits||0),0);
  const elecCredits=items.filter(c=>c.category==='选修').reduce((s,c)=>s+Number(c.credits||0),0);
  const rowsHtml=PERIODS.map(([p,lbl,span])=>`<tr><th class="tt-period"><strong>${E(lbl)}</strong><small>${E(span)}</small></th>${DAYS.map(([d])=>{
    const cell=grid.get(`${d}:${p}`)||[];
    const conflict=cell.length>1;
    return `<td class="tt-cell">${cell.map(c=>`<div class="tt-card ${c.category==='选修'?'elective':''} ${conflict?'conflict':''}" data-act="course-detail" data-id="${E(c.id)}" tabindex="0" role="button"><div class="tt-top"><strong>${E(c.name)}</strong>${badge(c.category||'必修',c.category==='选修'?'green':'')}</div><small>${E(c.room)} · ${E(c.teacherIds.slice(0,2).map(teacherName).join('/'))}</small></div>`).join('')}</td>`;
  }).join('')}</tr>`).join('');
  let conflictPanel='';
  if(isAdmin()){
    const allConflicts=[], seen=new Set();
    for(const c of state.courses){
      for(const hit of detectCourseConflicts(state,c)){
        const key=[hit.kind,hit.slot,...[c.id,hit.courseId].sort()].join('|');
        if(!seen.has(key)){seen.add(key);allConflicts.push({...hit,source:c.name});}
      }
    }
    conflictPanel=panel('全校排课冲突巡检',allConflicts.length?allConflicts.map(x=>`<div class="task-row">${badge(x.kind,'red')}<div class="task-text"><strong>${E(x.source)} ↔ ${E(x.courseName)}</strong><small>${E(x.detail)}</small></div></div>`).join(''):`<div class="notice-info" style="margin:0">${icon('check')} 全校 ${state.courses.length} 个教学班次已通过教室、任课教师与学生三重时间冲突校验，当前零冲突。</div>`,badge(allConflicts.length?`${allConflicts.length} 项冲突`:'零冲突',allConflicts.length?'red':'green'));
  }
  const actions=user.role==='student'?btn('前往选课中心 →','navigate','enrollment',true):isAdmin()?btn('＋ 新建课程','course-form','',true):'';
  return heading('周课表','周一至周五全时段三维课表视图，支持点击课程查看详情与排课冲突校验。',actions)+
    `<section class="panel">${selectorHtml?`<div class="toolbar">${selectorHtml}<span class="spacer"></span>${badge('蓝色：必修课')}${badge('绿色：选修课','green')}</div>`:''}<div class="stats-inline"><span><b>${items.length}</b>门课程</span><span><b>${slotCount}</b>周课时段</span><span><b>${reqCredits}</b>必修学分</span><span><b>${elecCredits}</b>选修学分</span></div><div class="table-wrap"><table class="timetable-grid"><thead><tr><th>节次 / 时间</th>${DAYS.map(([,n])=>`<th>${E(n)}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table></div></section>`+conflictPanel;
}
function enrollmentWindowForm(){
  const win=state.enrollmentWindow||DEFAULT_WINDOW;
  formModal('配置选课开放窗口',selectField('选课状态','open',[['true','开放选退课'],['false','关闭选退课']],String(win.open),true)+field('开始时间（北京时间）','startAt',win.startAt,'datetime-local')+field('截止时间（北京时间）','endAt',win.endAt,'datetime-local'),'enrollment.window',{},p=>({...p,open:p.open==='true'}));
}
function enrollment(){
  const win=state.enrollmentWindow||DEFAULT_WINDOW, open=isWindowOpen(win,now());
  const catalog=state.electiveCatalog||[];
  const myEnrolled=catalog.filter(c=>c.enrolled);
  const myWait=catalog.filter(c=>c.waitlistPosition>0);
  const tabItems=user.role==='student'?[['all',`全部选修课 ${catalog.length}`],['enrolled',`我已选修 ${myEnrolled.length}`],['waitlist',`我的候补 ${myWait.length}`]]:[['all',`全部选修课 ${catalog.length}`],['waitlist',`有候补排队 ${catalog.filter(c=>c.waitlistCount>0).length}`]];
  const rows=catalog.filter(c=>filters.tab==='enrolled'?c.enrolled:filters.tab==='waitlist'?(user.role==='student'?c.waitlistPosition>0:c.waitlistCount>0):true);
  const actions=isAdmin()?btn('配置选课窗口','enrollment-window')+btn('＋ 新建选修课','course-form-elective','',true):btn('查看我的周课表','navigate','timetable');
  const totalSelected=catalog.reduce((s,c)=>s+c.enrolledCount,0), totalWait=catalog.reduce((s,c)=>s+c.waitlistCount,0);
  const stats=user.role==='student'?
    `<span><b>${myEnrolled.length}</b>已选选修</span><span><b>${myWait.length}</b>候补排队</span><span><b>${myEnrolled.reduce((s,c)=>s+Number(c.credits||0),0)}</b>选修学分</span>`:
    `<span><b>${catalog.length}</b>门选修课</span><span><b>${totalSelected}</b>选课人次</span><span><b>${totalWait}</b>候补人次</span>`;
  const cardsHtml=rows.map(c=>{
    const full=c.enrolledCount>=c.capacity;
    const pct=Math.min(100,Math.round(c.enrolledCount/Math.max(1,c.capacity)*100));
    let actionBtn='';
    if(user.role==='student'){
      if(c.enrolled)actionBtn=btn('退选课程','enrollment-drop',c.id,false,'danger');
      else if(c.waitlistPosition>0)actionBtn=btn('取消候补','enrollment-drop',c.id);
      else if(!open)actionBtn=`<button class="btn" disabled>窗口未开放</button>`;
      else if(c.missingPrereqs.length)actionBtn=`<button class="btn" disabled>先修未通过</button>`;
      else if(c.conflicts.length)actionBtn=`<button class="btn" disabled>时间冲突</button>`;
      else if(full)actionBtn=btn('加入候补队列','enrollment-enroll',c.id);
      else actionBtn=btn('立即选课','enrollment-enroll',c.id,true);
    }else if(isAdmin()){
      actionBtn=textBtn('编辑与名单','course-detail',c.id);
    }
    const alerts=[];
    if(c.missingPrereqs.length)alerts.push(badge('缺先修：'+c.missingPrereqs.map(x=>x.name).join('、'),'red'));
    if(c.conflicts.length)alerts.push(badge('冲突：'+c.conflicts.map(x=>`《${x.courseName}》`).join('、'),'orange'));
    if(c.waitlistPosition>0)alerts.push(badge(`候补第 ${c.waitlistPosition} 位`,'purple'));
    if(c.enrolled)alerts.push(badge('已选修','green'));
    const waitListPreview=(isAdmin()&&c.waitlist?.length)?`<div class="notice-info" style="margin:12px 0 0;padding:8px 10px">候补队列（按先入先出递补）：${c.waitlist.map((sid,i)=>`${i+1}. ${E(studentName(sid))}(${E(sid)})`).join('、')}</div>`:'';
    return `<section class="course-card"><div class="course-card-top"><span class="course-card-icon">${icon('enrollment')}</span><div style="display:flex;gap:6px;flex-wrap:wrap">${badge('选修','green')}${badge(full?'已满额':'可选',full?'orange':'')}</div></div><h2>${E(c.name)}</h2><span class="tiny muted">${E(c.id)} · ${c.credits} 学分 · 先修：${c.prerequisiteNames.length?E(c.prerequisiteNames.join('、')):'无'}</span><p class="desc">${E(c.description)}</p><div class="progress-info"><span>容量 ${c.enrolledCount} / ${c.capacity} 人${c.waitlistCount?` · 候补 ${c.waitlistCount} 人`:''}</span><b>${pct}%</b></div><div class="progress"><i style="width:${pct}%"></i></div><div class="course-meta"><span>${icon('clock')}${E(c.schedule)}</span><span>${icon('location')}${E(c.room)}</span><span>${icon('teachers')}${E(c.teacherNames.join(' / '))}</span></div>${alerts.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${alerts.join('')}</div>`:''}${waitListPreview}<div class="course-footer">${actionBtn}</div></section>`;
  }).join('');
  return heading('选课中心','跨专业选修课自主选退，自动校验先修课与课表时间冲突；满额支持加入候补，退课自动按队列递补。',actions)+
    `<div class="notice-info">${icon('clock')} 选课窗口：${badge(open?'开放中':'已关闭',open?'green':'gray')}　${E(win.startAt.replace('T',' '))} 至 ${E(win.endAt.replace('T',' '))}　｜　必修课由行政班统一安排，选修课可在窗口内自主增删。</div>`+
    tabs(tabItems)+`<section class="panel" style="margin-bottom:20px"><div class="stats-inline" style="border:0">${stats}</div></section>`+
    (rows.length?`<div class="cards">${cardsHtml}</div>`:empty('当前分类下暂无选修课程'));
}
function courses(){const rows=mergeSort(state.courses,(a,b)=>a.id.localeCompare(b.id));return heading('课程管理','从课程安排到学习进度，让教学更有条理。',isAdmin()?btn('＋ 新建课程','course-form','',true):'')+`<div class="cards">${rows.map((c,i)=>`<section class="course-card"><div class="course-card-top"><span class="course-card-icon">${icon('book')}</span><div style="display:flex;gap:6px">${badge(c.category||'必修',c.category==='选修'?'green':'')}${badge(c.progress===100?'已结课':'教学进行中',c.progress===100?'green':'')}</div></div><h2>${E(c.name)}</h2><span class="tiny muted">${E(c.id)} · ${E((c.classNames||[]).join("、")||(c.category==='选修'?'跨专业选修':''))} · ${c.credits} 学分</span><p class="desc">${E(c.description)}</p><div class="progress-info"><span>课程教学进度</span><b>${c.progress}%</b></div><div class="progress"><i style="width:${c.progress}%"></i></div><div class="course-meta"><span>${icon('students')}${c.enrollmentCount||c.studentIds.length}${c.category==='选修'&&c.capacity?` / ${c.capacity}`:''} 名学生${c.waitlist?.length?`（候补 ${c.waitlist.length}）`:''} · ${c.teacherIds.length} 名任课教师</span><span>${icon('clock')}${E(c.schedule)}</span><span>${icon('location')}${E(c.room)}</span></div><div class="course-footer"><div class="avatar-stack">${c.teacherIds.map((id,i)=>avatar(teacherName(id),i)).join('')}</div>${textBtn('课程详情 →','course-detail',c.id)}${isAdmin()?textBtn('编辑','course-form',c.id):''}</div></section>`).join('')}</div><div style="margin-top:22px">${panel('课程学习路径',pathway(),'','根据先修课程有向图生成，系统自动检测循环依赖。')}</div>`;}
function pathway(){try{return `<div class="pathway">${topologicalSort(state.courses).map((id,i)=>`${i?icon('arrow'):''}<span class="path-node">${E(courseName(id))}</span>`).join('')}</div>`;}catch{return empty('当前课程关系无法生成学习路径');}}
function tabs(items){return `<div class="tabs">${items.map(([id,label])=>`<button class="tab ${filters.tab===id?'active':''}" data-act="tab" data-id="${id}">${label}</button>`).join('')}</div>`;}
function assignments(){
  const mode=filters.assignMode||'assignments';
  const modeTabs=`<div class="tabs"><button class="tab ${mode==='assignments'?'active':''}" data-act="assign-mode" data-id="assignments">作业列表 ${(state.assignments||[]).length}</button><button class="tab ${mode==='quizzes'?'active':''}" data-act="assign-mode" data-id="quizzes">随堂测验 ${(state.quizzes||[]).length}</button></div>`;
  const head=heading('作业中心',isStaff()?'发布作业、退回重交与批改，并组织客观题随堂测验自动判分。':'提交作业与附件、处理退回重交，并参加随堂测验查看解析。',isStaff()?(mode==='quizzes'?btn('＋ 新建随堂测验','m2-quiz-form','',true):btn('＋ 发布作业','assignment-form','',true)):'');
  if(mode==='quizzes')return head+modeTabs+m2.renderQuizzesPanel();
  const sorted=mergeSort(state.assignments,(a,b)=>b.deadline.localeCompare(a.deadline));
  const rows=sorted.filter(a=>(filters.course==='all'||a.courseId===filters.course)&&(filters.tab==='all'||(filters.tab==='active'&&deadlineDate(a.deadline)>=new Date())||(filters.tab==='closed'&&deadlineDate(a.deadline)<new Date())));
  return head+modeTabs+`<section class="panel"><div class="toolbar"><select data-filter="course" aria-label="作业课程">${option('all','全部课程',filters.course)}${state.courses.map(c=>option(c.id,courseLabel(c),filters.course)).join('')}</select><select data-filter="tab" aria-label="作业状态">${option('all','全部状态',filters.tab)}${option('active','进行中',filters.tab)}${option('closed','已截止',filters.tab)}</select></div>${rows.map(a=>{const subs=state.submissions.filter(s=>s.assignmentId===a.id),course=find('courses',a.courseId),total=course?.enrollmentCount||course?.studentIds.length||0,pending=subs.filter(s=>s.score==null&&s.status!=='需修改').length,returned=subs.filter(s=>s.status==='需修改').length;const own=subs.find(s=>s.studentId===user.id);return `<div class="assignment-row"><div class="square">${icon('assignments')}</div><div class="assignment-info"><h3>${E(a.title)}　${badge(deadlineDate(a.deadline)<new Date()?'已截止':'进行中',deadlineDate(a.deadline)<new Date()?'gray':'green')}</h3><p>${E(courseName(a.courseId))} · ${E(teacherName(a.teacherId))} · 截止 ${E(a.deadline.replace('T',' '))}</p></div><div class="assignment-progress"><p><span>${isStaff()?'已提交':'我的提交'}</span><span>${subs.length} / ${isStaff()?total:1}</span></p><div class="progress"><i style="width:${Math.min(100,total?subs.length/total*100:0)}%"></i></div></div>${isStaff()?`${badge(`${pending} 待批改`,pending?'orange':'gray')}${returned?badge(`${returned} 需修改`,'red'):''}`:badge(own?(own.status==='需修改'?'退回需修改':own.score==null?'待批改':'已批改'):'未提交',own?(own.status==='需修改'?'red':'green'):'orange')}${btn(isStaff()?'查看与批改':'查看作业','assignment-detail',a.id)}</div>`;}).join('')||empty('暂无此状态的作业')}</section>`;
}
function courseSelect(){return `<select data-filter="course" aria-label="选择课程">${state.courses.map(c=>option(c.id,courseLabel(c),filters.course)).join('')}</select>`;}
function attendance(){
  const mode=filters.attMode||'checkin';
  const pend=m3.pendingLeaveCount();
  const modeTabs=`<div class="tabs"><button class="tab ${mode==='checkin'?'active':''}" data-act="att-mode" data-id="checkin">课堂签到与登记</button><button class="tab ${mode==='leaves'?'active':''}" data-act="att-mode" data-id="leaves">请假审批 ${pend?`(${pend} 待办)`:''}</button></div>`;
  const staff=isStaff();
  if(mode==='leaves')return heading(staff?'课堂考勤':'我的考勤',staff?'审批学生请假申请，批准后自动回写对应课次考勤。':'线上提交病假/事假/公假申请，审批通过自动同步考勤。',!staff?btn('＋ 发起请假申请','m3-leave-form','',true):'')+modeTabs+m3.renderLeavesPanel();
  const c=find('courses',filters.course)||state.courses[0];
  if(!c)return empty('暂无可用课程');
  const date=filters.date;
  const session=state.checkins?.find(x=>x.courseId===c.id&&x.date===date);
  const roster=state.students.filter(s=>c.studentIds.includes(s.id));
  const marks=new Map(state.attendance.filter(a=>a.courseId===c.id&&a.date===date).map(a=>[a.studentId,a]));
  const own=marks.get(user.id),isToday=date===today();
  let action='';
  if(isToday && staff)action=btn(session?.open?'结束签到':'发起签到',session?.open?'checkin.close':'checkin.open',c.id,true);
  if(isToday && !staff && session?.open && !own)action=btn('立即签到','checkin.sign',c.id,true);
  const signed=roster.filter(s=>marks.get(s.id)?.signedAt).length;
  const status=session?(session.open&&isToday?'签到进行中':'签到已结束'):'未发起签到';
  const toolbar=`<div class="toolbar">${courseSelect()}<input aria-label="考勤日期" type="date" data-filter="date" value="${E(date)}">${badge(status,session?.open&&isToday?'green':'gray')}${action}</div>`;
  const rows=roster.map(s=>{
    const mark=marks.get(s.id);
    const control=staff?`<select data-attendance="${E(s.id)}" data-original="${E(mark?.status||'')}" aria-label="${E(s.name)}的考勤">${option('','待登记',mark?.status||'')}${['出勤','迟到','请假','缺勤'].map(v=>option(v,v,mark?.status)).join('')}</select>`:badge(mark?.status||'待登记');
    return `<tr><td>${E(s.name)}<small>　${E(s.id)}</small></td><td>${E(s.className)}</td><td>${control}</td><td>${E(mark?.signedAt||(mark?.leaveId?'请假自动同步':'—'))}</td></tr>`;
  }).join('');
  return heading(staff?'课堂考勤':'我的考勤',staff?'按课程发起今日签到，查看签到时间或补登考勤。':'教师发起签到后，可在当天为自己签到。',staff?btn('保存考勤','save-attendance'):'')+modeTabs+`<section class="panel">${toolbar}<div class="stats-inline"><span><b>${roster.length}</b> 人</span><span><b>${signed}</b> 已签到</span>${staff?btn('全部设为出勤','attendance-all'):''}</div><div class="table-wrap"><table><thead><tr><th>学生</th><th>班级</th><th>考勤状态</th><th>签到时间</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function weightSummary(c){
  const w=c?.weights||defaultWeights;
  return '平时 '+w.regular+'% · 期中考试 '+w.midterm+'% · 期末考试 '+w.final+'%';
}
function weightForm(){
  const c=find('courses',filters.course);
  if(!c)return toast('请先选择课程',true);
  const w=c.weights||defaultWeights;
  const presets=[['custom','自定义'],['30,20,50','平时 30% / 期中 20% / 期末 50%'],['40,0,60','平时 40% / 期末考试 60%'],['50,0,50','平时 50% / 期末考试 50%']];
  const fields=[['regular','平时'],['midterm','期中考试'],['final','期末考试']];
  formModal('调整课程成绩权重',`<p class="field full">${E(courseLabel(c))} · 保存后重算本教学班的总评与绩点。</p>`+selectField('评分方案','preset',presets,presets.find(([v])=>v===[w.regular,w.midterm,w.final].join(','))?.[0]||'custom',true)+fields.map(([k,l])=>field(l+'（%）',k,w[k],'number','min="0" max="100" step="1"')).join(''),'weights.save',{courseId:c.id});
  const form=$('#entity-form');
  form.elements.preset.onchange=()=>{const value=form.elements.preset.value;if(value!=='custom')value.split(',').forEach((n,i)=>form.elements[fields[i][0]].value=n);};
  for(const [key] of fields)form.elements[key].oninput=()=>{form.elements.preset.value='custom';};
}
function gradeToolbar(){
  const fields=[['raw','任一原始分'],['regular','平时分'],['midterm','期中分'],['final','期末分'],['total','总评（1 位小数）'],['person','学号或姓名']];
  const person=filters.gradeField==='person';
  return `<div class="toolbar">${courseSelect()}<select data-filter="gradeField" aria-label="成绩查询字段">${fields.map(([v,l])=>option(v,l,filters.gradeField)).join('')}</select>${person?`<select data-filter="mode" aria-label="查询方式">${option('fuzzy','模糊查询',filters.mode)}${option('exact','精确学号',filters.mode)}</select>`:'<span>分数等于</span>'}<label class="searchbox"><input data-filter="q" id="table-search" aria-label="查询关键词" placeholder="${person?'输入姓名或学号':'输入分数，如 88'}" value="${E(filters.q)}"></label><select data-filter="sort" aria-label="排序方式">${[['id','学号升序'],['final','总评降序'],['regular','平时分降序']].map(([v,l])=>option(v,l,filters.sort)).join('')}</select></div>`;
}
function gradeRows(){
  let rows=state.grades.filter(g=>g.courseId===filters.course).map(g=>({...g,name:studentName(g.studentId),id:g.studentId}));
  const query=filters.q.trim(), field=filters.gradeField;
  if(query){
    if(field==='person') rows=queryRows(rows,['id','name']);
    else rows=rows.filter(g=>(field==='raw'?[g.regular,g.midterm,g.final]:[field==='total'?finalScore(g):g[field]]).some(value=>value===Number(query)));
  }
  return mergeSort(rows,(a,b)=>filters.sort==='final'?finalScore(b)-finalScore(a):filters.sort==='regular'?b.regular-a.regular:a.studentId.localeCompare(b.studentId));}
function grades(){
  const mode=filters.gradeMode||'table', pend=m3.pendingAppealCount();
  const modeTabs=`<div class="tabs"><button class="tab ${mode==='table'?'active':''}" data-act="grade-mode" data-id="table">课程成绩册</button><button class="tab ${mode==='appeals'?'active':''}" data-act="grade-mode" data-id="appeals">成绩复核申诉 ${pend?`(${pend} 待办)`:''}</button></div>`;
  if(mode==='appeals')return heading(user.role==='student'?'我的成绩':'成绩管理','线上提交成绩复核，经教师初核与教务终审留痕改分。',user.role==='student'?btn('＋ 发起成绩复核','m3-appeal-form','',true):'')+modeTabs+m3.renderAppealsPanel();
  const all=state.grades.filter(g=>g.courseId===filters.course),avg=all.length?(all.reduce((s,g)=>s+finalScore(g),0)/all.length).toFixed(1):'—';
  return heading(user.role==='student'?'我的成绩':'成绩管理','以清晰的评价体系，记录学习成果与进步。',`${(isStaff()?btn('核算平时分','m2-regular-sync')+btn('调整权重','weight-form')+btn('导入 CSV','import','grades'):'')+btn('导出 CSV','export','grades')}${isStaff()?btn('＋ 录入成绩','grade-form','',true):''}`)+modeTabs+`<section class="panel">${gradeToolbar()}<div class="stats-inline"><span><b>${all.length}</b>条成绩</span><span><b>${avg}</b>平均总评</span><span><b>${all.filter(g=>finalScore(g)>=60).length}</b>及格人数</span><span>${weightSummary(find('courses',filters.course))}</span></div><div id="search-results">${gradeResults()}</div></section>`;
}
function gradeResults(){return paginated(gradeRows(),(g,i)=>`<tr><td><div class="person-cell">${avatar(g.name,i)}<div><strong>${E(g.name)}</strong><small>${E(g.studentId)}</small></div></div></td><td>${E(courseName(g.courseId))}</td><td>${g.regular}</td><td>${g.midterm??"—"}</td><td>${g.final}</td><td><b class="score ${finalScore(g)<60?'low':''}">${finalScore(g).toFixed(1)}</b></td><td>${gpa(finalScore(g)).toFixed(2)}</td><td>${badge(g.retakeResult?(finalScore(g)>=60?'重修通过':'重修未过'):g.examResult?.kind||(g.examStatus&&g.examStatus!=='正常'?g.examStatus:finalScore(g)>=60?'及格':'未及格'),finalScore(g)>=60?'green':'red')}</td>${isStaff()?`<td>${textBtn('编辑','grade-form',g.courseId+':'+g.studentId)}</td>`:''}</tr>`,['学生','课程','平时','期中','期末','总评','绩点','状态',...(isStaff()?['操作']:[])]);}
function recordRows(){return mergeSort(state.records.filter(r=>filters.type==='all'||r.type===filters.type),(a,b)=>filters.sort==='severity'?b.severity-a.severity:b.date.localeCompare(a.date));}
function records(){return heading(user.role==='student'?'我的成长':'成长档案','记录荣誉与参与，关注成长中的每一个转折。',isStaff()?btn('＋ 新增记录','record-form','',true):'')+`<section class="panel"><div class="toolbar"><select data-filter="type" aria-label="记录类型">${['all','获奖','竞赛','学术交流','不良记录'].map(x=>option(x,x==='all'?'全部记录类型':x,filters.type)).join('')}</select><span class="spacer"></span><select data-filter="sort" aria-label="记录排序">${option('id','日期降序',filters.sort)}${option('severity','严重度降序',filters.sort)}</select>${btn('导出 CSV','export','records')}</div>${paginated(recordRows(),(r,i)=>`<tr><td><div class="person-cell">${avatar(studentName(r.studentId),i)}<div><strong>${E(studentName(r.studentId))}</strong><small>${E(r.studentId)}</small></div></div></td><td>${badge(r.type,r.type==='不良记录'?'red':r.type==='获奖'?'orange':'')}</td><td class="record-title">${E(r.title)}<small>${E(r.description)}</small></td><td>${r.severity?badge(['','一般','较重','严重'][r.severity]||r.severity,'orange'):'—'}</td><td>${E(r.date)}</td><td>${isStaff()?textBtn('编辑','record-form',r.id):textBtn('个人档案','student-detail',r.studentId)}</td></tr>`,['学生','类型','记录内容','严重度','日期','操作'])}</section>`;}
function questionRows(){const pending=state.questions.filter(q=>!q.answer),heap=new MinHeap((a,b)=>a.priority-b.priority||a.createdAt.localeCompare(b.createdAt));pending.forEach(q=>heap.push(q));let sorted=[];while(heap.items.length)sorted.push(heap.pop());return filters.tab==='done'?state.questions.filter(q=>q.answer):filters.tab==='pending'?sorted:sorted.concat(state.questions.filter(q=>q.answer));}
function questions(){return heading('答疑辅导','把问题带进交流，让理解发生在每一次反馈中。',btn('＋ 发起提问','question-form','',true))+tabs([['all',`全部问题 ${state.questions.length}`],['pending','待解答'],['done','已解答']])+`<section class="panel">${questionRows().map(q=>`<div class="assignment-row"><div class="square">${icon('questions')}</div><div class="assignment-info"><h3>${E(q.title)}</h3><p>${E(studentName(q.studentId))} · ${E(courseName(q.courseId))} · ${E(q.createdAt)}</p></div>${badge(q.answer?'已解答':['','紧急','普通','低优先级'][q.priority],q.answer?'green':q.priority===1?'orange':'gray')}${btn(q.answer?'查看解答':isStaff()?'解答问题':'查看问题','question-detail',q.id)}</div>`).join('')||empty('暂时没有问题')}</section><div class="notice-info">待解答问题按优先级排列，同优先级按提问时间先后排列。紧急为 1，普通为 2，低优先级为 3。</div>`;}
function notices(){const ds=state.deliveries;return heading('通知中心','教学信息及时同步，通知状态清楚可查。',isStaff()?btn('＋ 发布通知','notice-form','',true):'')+tabs([['all',`教学通知 ${state.notices.length}`],['queue',`投递记录 ${ds.length}`]])+(filters.tab==='queue'?`<section class="panel"><div class="toolbar">${badge(`${ds.filter(x=>x.status==='已送达').length} 已送达`,'green')}${badge(`${ds.filter(x=>x.status==='待配置').length} 待配置`,'orange')}<span class="spacer"></span>${isStaff()?btn('处理邮件队列','queue-process'):''}</div>${paginated(ds,(d,i)=>`<tr><td>${E(d.recipient)}</td><td>${E(find('notices',d.noticeId)?.title||d.noticeId)}</td><td>${badge(d.channel)}</td><td>${badge(d.status,d.status==='已送达'?'green':d.status==='失败'?'red':'orange')}</td><td>${E(d.error||d.createdAt)}${d.acceptedAt?'<br>SMTP '+E(d.acceptedAt):''}${d.receivedAt?'<br>到箱 '+E(d.receivedAt):''}${d.status==='SMTP 已接受'&&d.recipientId===user.id?textBtn('确认到箱','mail-confirm',d.id):''}${backend&&isStaff()&&d.channel==='邮件'&&['失败','待配置','待发送'].includes(d.status)?textBtn('仅发送此条','mail-send',d.id):''}</td></tr>`,['收件人','通知','渠道','状态','时间或原因'])}</section><div class="notice-info">站内通知发布后可直接查看。邮件需要本地后端配置 SMTP 后处理队列；SMTP 接受和收件人核对到箱分别记录，可逐条发送。演示邮箱使用 example.invalid，不会发送真实邮件。</div>`:`<div class="cards">${state.notices.map(n=>`<article class="course-card notice-card" data-act="notice-detail" data-id="${E(n.id)}" tabindex="0" role="button">${badge(n.courseId?courseName(n.courseId):'全校通知')}${badge(n.channel,'gray')}<h2>${E(n.title)}</h2><p>${E(n.content.slice(0,95))}${n.content.length>95?'…':''}</p><footer><span>${E(n.author)}</span><span>${E(n.createdAt)}</span></footer></article>`).join('')}</div>${!state.notices.length?empty('暂无教学通知'):''}`);}
function analytics(){
  const mode=filters.anaMode||'overview', pend=m4.pendingWarningCount();
  const modeTabs=`<div class="tabs"><button class="tab ${mode==='overview'?'active':''}" data-act="ana-mode" data-id="overview">学情总览</button><button class="tab ${mode==='warnings'?'active':''}" data-act="ana-mode" data-id="warnings">学业预警与帮扶 ${pend?`(${pend} 待办)`:''}</button><button class="tab ${mode==='credits'?'active':''}" data-act="ana-mode" data-id="credits">学分修读进度</button></div>`;
  const head=heading('学情分析','让数据转化为教学行动，闭环跟踪预警帮扶与学分达成。',mode==='warnings'&&isAdmin()?btn('＋ 下发学业预警','m4-warn-issue','',true):btn('导出分析','export-summary'))+modeTabs;
  if(mode==='warnings')return head+m4.renderWarningsPanel();
  if(mode==='credits')return head+m4.renderCreditsPanel();
  const gs=state.grades,risks=riskRows(),ranking=mergeSort(state.students,(a,b)=>studentAverage(b.id)-studentAverage(a.id));
  const activeWarn=new Map((state.warningCases||[]).filter(w=>w.stage!=='已解除').map(w=>[w.studentId,w]));
  return head+`<div class="two-col">${panel('课程成绩分布',distribution(gs.filter(g=>g.courseId==='CS201')),badge('数据结构'),'依据当前实际成绩计算')}${panel('加权绩点排行',ranking.slice(0,5).map((s,i)=>`<div class="ranking-row"><span class="rank ${i<3?'top':''}">${String(i+1).padStart(2,'0')}</span>${avatar(s.name,i)}<div class="task-text"><strong>${E(s.name)}</strong><small>${E(s.className)}</small></div><b class="score">${studentAverage(s.id).toFixed(2)}</b></div>`).join(''),badge('归并排序'))}</div>${panel('需要关注的学生',risks.length?`<div class="table-wrap"><table><thead><tr><th>学生</th><th>课程平均分</th><th>缺勤次数</th><th>档案严重度</th><th>预警状态</th><th>建议行动</th></tr></thead><tbody>${risks.map(s=>{const w=activeWarn.get(s.id);return `<tr><td>${E(s.name)}</td><td>${s.avg.toFixed(1)}</td><td>${s.absence}</td><td>${severity(s.id)}</td><td>${w?badge(`${w.level} · ${w.stage}`,'orange'):badge('未下发','gray')}</td><td>${textBtn('查看档案','student-detail',s.id)}${isAdmin()&&!w?textBtn('下发预警','m4-warn-issue',s.id):''}</td></tr>`;}).join('')}</tbody></table></div>`:empty('当前没有触发预警的学生'),badge(`${risks.length} 人`,'orange'),'预警分 = 缺勤次数 × 20 + 不良记录严重度 × 10 + max(0, 65 − 平均分)；可在「学业预警与帮扶」下发并全程跟踪。')}${panel('先修课程与学习路径',pathway(),badge('有向图 · 拓扑排序'))}<div class="algorithm-grid">${[['HashTable','精确查找','链地址法处理冲突，按学生学号或教师工号定位记录。','平均 O(1)'],['KMP','模糊查询','在线性扫描中查找姓名、班级和编号的关键词。','O(n(m+k))'],['MergeSort','稳定排序','按成绩、绩点、课程编号、教学评价或记录严重度有序输出。','O(n log n)'],['LinkedQueue','通知与候补队列','按入队顺序处理站内/邮件投递与选修课满额候补递补。','入队出队 O(1)'],['MinHeap','答疑优先级','优先处理紧急问题，同等级保持先提交先处理。','O(log n)'],['DAG','课程学习路径','根据先修关系生成学习顺序，拒绝循环依赖。','O(V + E)']].map(([a,b,c,d])=>`<section class="algo">${badge(a)}<h3>${b}</h3><p>${c}</p><code>${d}</code></section>`).join('')}</div>`;
}
function settings(){return heading('系统与数据','清楚了解运行状态，保存数据与查看操作记录。')+`<div class="two-col">${panel('运行状态',`<div class="notice-info">${icon('shield')} ${backend?'本地后端已连接':'浏览器演示模式'}<br>${backend?'Python 标准库 HTTP 服务 · SQLite 事务存储<br>登录会话与角色权限由后端校验。':'数据保存在当前浏览器 localStorage；演示登录不提供服务端安全隔离。<br>使用启动脚本可进入后端版本。'}<br>邮件服务：${backend&&smtp?'已配置 SMTP':'未配置 SMTP'}</div><div style="display:flex;gap:10px;flex-wrap:wrap">${btn('导出业务 JSON 快照','backup')}${isAdmin()&&!backend?btn('恢复演示数据','reset'):''}${btn('切换登录账号','logout')}</div>`)}${panel('关于知序',`<p class="prose">智慧教学管理软件系统<br>数据结构课程项目 · v1.0<br>当前可见：${state.students.length} 名学生、${state.teachers.length} 名教师、${state.courses.length} 个教学班次。<br>参考方案：Moodle 教学流程与 RuoYi-Vue 管理布局。<br>核心业务与算法独立实现，所有示例信息均为虚构。</p><a class="tiny" href="https://github.com/moodle/moodle" target="_blank" rel="noopener">Moodle 源码仓库 ↗</a>　<a class="tiny" href="https://github.com/yangzongzhuan/RuoYi-Vue" target="_blank" rel="noopener">RuoYi-Vue 源码仓库 ↗</a>`)}</div>${isAdmin()?`<section class="panel"><div class="panel-head"><h2>操作日志</h2>${badge('最近 500 条')}</div>${paginated(state.audit,(a)=>`<tr><td>${E(a.time)}</td><td>${E(a.actor)}</td><td>${E(a.action)}</td><td class="audit-action">${E(a.detail)}</td></tr>`,['操作时间','操作人','操作','详情'])}</section>`:''}`;}
function render(){if(!user)return loginView();route=location.hash.slice(1)||'dashboard';if(!navItems.some(x=>x[0]===route))route='dashboard';if(user.role==='student'&&route==='teachers')route='dashboard';const allowAll=route==='assignments'||(route==='grades'&&filters.gradeMode==='appeals')||(route==='exams'&&filters.examMode==='retakes');if(!(allowAll&&filters.course==='all')&&!state.courses.some(c=>c.id===filters.course))filters.course=state.courses[0]?.id||'';const pages={dashboard,timetable,enrollment,courses,students,teachers,assignments,attendance,grades,exams,evaluations,records,questions,notices,analytics,settings};document.title=`${navItems.find(x=>x[0]===route)?.[1]} · 知序`;$('#app').innerHTML=shell(pages[route]());$('#global-search').onsubmit=e=>{e.preventDefault();const query=e.target.querySelector('input').value.trim();route=/^T\d/i.test(query)?'teachers':'students';location.hash=route;resetFilters();filters.q=query;render();};}
function modal(title,body,wide=false){lastFocus=document.activeElement;$('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal ${wide?'wide':''}" role="dialog" aria-modal="true" aria-label="${E(title)}"><header class="modal-header"><h2>${E(title)}</h2><button class="icon-btn" data-act="close" aria-label="关闭弹窗">${icon('close')}</button></header><div class="modal-body">${body}</div></section></div>`;document.body.style.overflow='hidden';$('.modal input:not([readonly]),.modal textarea,.modal select,.modal button')?.focus();}
function closeModal(){clearQuizTimer();const focus=lastFocus;$('#modal-root').innerHTML='';document.body.style.overflow='';if(focus?.isConnected)focus.focus();}
function field(label,name,value='',type='text',opts=''){return `<label class="field ${type==='textarea'?'full':''}">${label}${type==='textarea'?`<textarea name="${name}" required ${opts}>${E(value)}</textarea>`:`<input name="${name}" type="${type}" value="${E(value)}" required ${opts}>`}</label>`;}
function selectField(label,name,items,value,full=false){return `<label class="field ${full?'full':''}">${label}<select name="${name}" required>${items.map(([v,l])=>option(v,l,value)).join('')}</select></label>`;}
function checks(label,name,items,selected){return `<div class="field full"><span>${label}</span><div class="check-grid">${items.map(([id,n])=>`<label><input type="checkbox" name="${name}" value="${E(id)}" ${selected.includes(id)?'checked':''}>${E(n)}</label>`).join('')}</div></div>`;}
function formModal(title,html,type,base={},transform=null,wide=false){modal(title,`<form id="entity-form"><div class="form-grid">${html}</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">保存${icon('check')}</button></div></form>`,wide);$('#entity-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('[type="submit"]');submit.disabled=true;try{const f=new FormData(e.target);let payload={...base,...Object.fromEntries(f)};if(transform)payload=transform(payload,f);await mutate(type,payload);closeModal();toast('已保存，数据已更新');}catch(error){const err=e.target.querySelector('.form-error');err.textContent=error.message;err.style.display='block';submit.disabled=false;}};}
function passwordField(id){return production&&!id?field('初始密码（至少 12 位）','password','','password','minlength="12" maxlength="128" autocomplete="new-password"'):'';}
function studentForm(id){const s=find('students',id)||{id:'',name:'',className:'',email:'',phone:'',status:'在读'};formModal(id?'编辑学生信息':'新增学生',field('学号','id',s.id,'text',`maxlength="24" pattern="[A-Za-z0-9_-]+" ${id?'readonly':''}`)+field('姓名','name',s.name,'text','maxlength="30"')+field('行政班','className',s.className,'text','list="class-list" maxlength="40"')+`<datalist id="class-list">${classOptions().map(v=>option(v,v)).join('')}</datalist>`+field('入学年级','year',s.year||'','text','pattern="[0-9]{4}" placeholder="如 2026"')+field('专业','major',s.major||'','text','maxlength="50"')+selectField('学籍状态','status',['在读','休学','毕业'].map(x=>[x,x]),s.status)+field('电子邮箱','email',s.email,'email')+field('联系电话','phone',s.phone,'tel','maxlength="30"')+passwordField(id),'student.save',{intent:id?'update':'create'});const f=$('#entity-form');f.elements.className.oninput=()=>{const peer=state.students.find(x=>x.className===f.elements.className.value);if(peer){f.elements.year.value=peer.year||'';f.elements.major.value=peer.major||'';}};}
function teacherForm(id){const t=find('teachers',id)||{id:'',name:'',title:'讲师',department:'计算机学院',email:'',rating:4.5};formModal(id?'编辑教师信息':'新增教师',field('工号','id',t.id,'text',`maxlength="24" ${id?'readonly':''}`)+field('姓名','name',t.name,'text','maxlength="30"')+selectField('职称','title',['教授','副教授','讲师','助教'].map(x=>[x,x]),t.title)+field('所属院系','department',t.department,'text','maxlength="50"')+field('电子邮箱','email',t.email,'email')+field('教学评价 分','rating',t.rating,'number','min="0" max="5" step="0.1"')+passwordField(id),'teacher.save',{intent:id?'update':'create'});}
function courseForm(id,defaultCategory='必修'){
  const c=find('courses',id)||{id:'',name:'',category:defaultCategory,credits:defaultCategory==='选修'?2:3,capacity:30,progress:0,room:'',schedule:'',slots:[],description:'',teacherIds:[],studentIds:[],classNames:[],prerequisites:[]};
  const selectedSlots=new Set(courseSlots(c).map(s=>`${s.day}:${s.period}`));
  const slotPicker=`<div class="field full"><span>排课时段（勾选后自动同步至课程时间，保存时校验教室/教师/学生三重冲突）</span><div class="slot-grid"><table class="slot-table"><thead><tr><th>节次</th>${DAYS.map(([,n])=>`<th>${E(n)}</th>`).join('')}</tr></thead><tbody>${PERIODS.map(([p,lbl,span])=>`<tr><td><strong>${E(lbl)}</strong><small>${E(span)}</small></td>${DAYS.map(([d])=>`<td><label class="slot-opt"><input type="checkbox" name="slot" value="${d}:${p}" ${selectedSlots.has(`${d}:${p}`)?'checked':''}></label></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  formModal(id?'编辑课程':(defaultCategory==='选修'?'新建选修课':'新建课程'),
    field('课程编号','id',c.id,'text',`maxlength="24" ${id?'readonly':''}`)+
    field('课程名称','name',c.name,'text','maxlength="60"')+
    selectField('课程类别','category',[['必修','必修（行政班排课，至少 20 人）'],['选修','选修（选课中心开放，设容量上限）']],c.category||'必修')+
    field('选修容量上限（20–200）','capacity',c.capacity||30,'number','min="20" max="200" step="1"')+
    field('学分','credits',c.credits,'number','min="0.5" max="10" step="0.5"')+
    field('教学进度 百分比','progress',c.progress,'number','min="0" max="100"')+
    field('上课教室','room',c.room,'text','maxlength="60"')+
    field('课程时间','schedule',c.schedule,'text','placeholder="周二 08:00–09:40" maxlength="60"')+
    slotPicker+
    field('课程简介','description',c.description,'textarea','maxlength="3000"')+
    checks('任课教师 至少 3 人','teacherIds',state.teachers.map(t=>[t.id,t.name+' · '+t.id]),c.teacherIds)+
    checks('授课班级（必修整班选课）','classNames',classOptions().map(label=>[label,label]),c.classNames||[])+
    `<label class="field full">单独选课学号（选填，以空格或逗号分隔）<textarea name="roster">${E((c.individualIds??c.studentIds.filter(sid=>!c.classNames?.includes(find('students',sid)?.className))).join(' '))}</textarea></label>`+
    checks('先修课程 可不选','prerequisites',state.courses.filter(x=>x.id!==id).map(x=>[x.id,courseLabel(x)]),c.prerequisites),
    'course.save',{intent:id?'update':'create'},
    (p,f)=>{
      const chosenSlots=f.getAll('slot').map(v=>{const [day,period]=v.split(':').map(Number);return {day,period};});
      return {...p,slots:chosenSlots.length?chosenSlots:undefined,schedule:chosenSlots.length?formatSlots(chosenSlots):p.schedule,teacherIds:f.getAll('teacherIds'),classNames:f.getAll('classNames'),studentIds:[],individualIds:p.roster.trim().split(/[\s,，]+/).filter(Boolean),prerequisites:f.getAll('prerequisites')};
    },true);
  const form=$('#entity-form');
  const syncCap=()=>{form.elements.capacity.disabled=form.elements.category.value!=='选修';};
  form.elements.category.onchange=syncCap;syncCap();
  form.querySelectorAll('input[name="slot"]').forEach(cb=>{cb.onchange=()=>{const chosen=[...form.querySelectorAll('input[name="slot"]:checked')].map(x=>{const [day,period]=x.value.split(':').map(Number);return {day,period};});if(chosen.length)form.elements.schedule.value=formatSlots(chosen);};});
}
function assignmentForm(id){const a=find('assignments',id)||{courseId:filters.course,title:'',description:'',deadline:today()+'T23:59'};formModal(id?'编辑作业':'发布作业',field('作业标题','title',a.title,'text','maxlength="100"')+selectField('所属课程','courseId',state.courses.map(c=>[c.id,courseLabel(c)]),a.courseId)+field('截止时间','deadline',a.deadline,'datetime-local')+`<div class="field"><span>作业满分</span><input value="100 分" readonly></div>`+field('作业要求','description',a.description,'textarea','maxlength="3000"'),'assignment.save',id?{id}:{});}
function gradeForm(id){
  const g=find('grades',id)||{courseId:filters.course,regular:0,midterm:0,final:0};
  const c=find('courses',g.courseId);
  if(!c)return toast('请先选择课程',true);
  const w=c.weights||defaultWeights;
  const fields=[['regular','平时分'],['midterm','期中考试'],['final','期末考试']];
  const inputs=fields.map(([key,label])=>w[key]?field(`${label}（${w[key]}%）`,key,g[key],'number','min="0" max="100" step="0.1"'):`<input type="hidden" name="${key}" value="${E(g[key])}">`).join('');
  const roster=state.students.filter(s=>c.studentIds.includes(s.id)).map(s=>[s.id,s.name+' · '+s.id]);
  formModal(id?'编辑课程成绩':'录入课程成绩',`<div class="field full">${E(courseLabel(c))}</div>`+selectField('学生','studentId',id?roster.filter(([sid])=>sid===g.studentId):roster,g.studentId)+inputs+selectField('正考状态','examStatus',['正常','缺课','缺考','违纪'].map(x=>[x,x]),g.examStatus||'正常'),'grade.save',{courseId:c.id});
}
function recordForm(id){const r=find('records',id)||{studentId:state.students[0]?.id,type:'获奖',title:'',date:today(),severity:1,description:''};formModal(id?'编辑成长记录':'新增成长记录',selectField('学生','studentId',state.students.map(s=>[s.id,s.name]),r.studentId)+selectField('记录类型','type',['获奖','竞赛','学术交流','不良记录'].map(x=>[x,x]),r.type)+field('记录标题','title',r.title,'text','maxlength="100"')+field('记录日期','date',r.date,'date')+selectField('不良记录严重度','severity',[[1,'一般 1'],[2,'较重 2'],[3,'严重 3']],r.severity||1)+`<div class="field"><span>说明</span><small>严重度只对不良记录生效，其余类型自动记为 0。</small></div>`+field('记录说明','description',r.description,'textarea','maxlength="2000"'),'record.save',id?{id}:{});}
function questionForm(){formModal('发起课程提问',(isStaff()?selectField('提问学生','studentId',state.students.map(s=>[s.id,s.name]),state.students[0]?.id):'')+selectField('所属课程','courseId',state.courses.map(c=>[c.id,courseLabel(c)]),filters.course)+field('问题标题','title','','text','maxlength="100"')+selectField('优先级','priority',[[1,'紧急'],[2,'普通'],[3,'低优先级']],2)+field('详细描述','content','','textarea','maxlength="3000"'),'question.save');}
function noticeForm(){formModal('发布教学通知',field('通知标题','title','','text','maxlength="100"')+selectField('通知范围','courseId',[...(isAdmin()?[['','全校教师与学生']]:[]),...state.courses.map(c=>[c.id,courseLabel(c)])],filters.course)+selectField('通知渠道','channel',[['站内','站内通知'],['邮件','邮件通知'],['站内+邮件','站内通知 + 邮件']],'站内')+`<div class="field"><span>渠道状态</span><small>${backend&&smtp?'SMTP 已配置，发布后可在投递记录处理队列。':'邮件服务尚未配置，邮件任务将标记为待配置。站内通知可立即查看。'}</small></div>`+field('通知内容','content','','textarea','maxlength="5000"'),'notice.save');}
function studentDetail(id){const s=find('students',id);if(!s)return toast('学生不存在或无权查看',true);const grades=state.grades.filter(g=>g.studentId===id),att=state.attendance.filter(x=>x.studentId===id),records=state.records.filter(x=>x.studentId===id);modal('学生成长档案',`<div class="detail-head">${avatar(s.name,0,true)}<div><h3>${E(s.name)} ${badge(s.status,'green')}</h3><p>${E(s.id)} · ${E(s.year||"—")} 级 · ${E(s.major||"—")} · ${E(s.className)}<br>${E(s.email)} · ${E(s.phone)}</p></div><div style="margin-left:auto">${isAdmin()?btn('编辑','student-form',id):''}</div></div><div class="stats-inline" style="border-radius:8px"><span>加权绩点 <b>${studentAverage(id).toFixed(2)}</b></span><span>考勤 <b>${att.length}</b> 次</span><span>缺勤 <b>${att.filter(x=>x.status==='缺勤').length}</b> 次</span></div>${m4.renderStudentProfileExtras(id)}<h3 class="detail-section">课程成绩</h3><div class="table-wrap"><table><thead><tr><th>课程</th><th>平时</th><th>期中</th><th>期末</th><th>总评</th></tr></thead><tbody>${grades.map(g=>`<tr><td>${E(courseName(g.courseId))}</td><td>${g.regular}</td><td>${g.midterm??"—"}</td><td>${g.final}</td><td class="score">${finalScore(g).toFixed(1)}</td></tr>`).join('')}</tbody></table>${!grades.length?empty('暂无成绩'):''}</div><h3 class="detail-section">成长记录</h3>${records.map(r=>`<div class="notice-row">${badge(r.type,r.type==='不良记录'?'red':'green')}<strong>${E(r.title)}</strong><p>${E(r.description)} · ${E(r.date)}</p></div>`).join('')||empty('尚无成长记录')}<h3 class="detail-section">课堂考勤</h3><div class="table-wrap"><table><thead><tr><th>日期</th><th>课程</th><th>状态</th></tr></thead><tbody>${att.map(a=>`<tr><td>${E(a.date)}</td><td>${E(courseName(a.courseId))}</td><td>${badge(a.status,a.status==='缺勤'?'orange':'green')}</td></tr>`).join('')}</tbody></table></div>${isAdmin()?`<div class="form-footer">${btn('删除学生','delete-student',id,false,'danger')}</div>`:''}`,true);}
function teacherDetail(id){const t=find('teachers',id);if(!t)return;modal('教师任教详情',`<div class="detail-head">${avatar(t.name,1,true)}<div><h3>${E(t.name)} ${badge(t.title)}</h3><p>${E(t.department)} · ${E(t.id)}<br>${E(t.email)}</p></div></div><div class="notice-info">教学效果评价 ${Number(t.rating).toFixed(1)} / 5.0 · 当前为演示评价数据。</div><h3 class="detail-section">任教课程</h3>${state.courses.filter(c=>c.teacherIds.includes(id)).map(c=>`<div class="task-row"><span class="square">${icon('book')}</span><div class="task-text"><strong>${E(c.name)}</strong><small>${E(c.schedule)} · ${E(c.room)}</small></div>${textBtn('详情','course-detail',c.id)}</div>`).join('')||empty('尚未关联课程')}${isAdmin()?`<div class="form-footer">${btn('编辑信息','teacher-form',id)}${btn('删除教师','delete-teacher',id,false,'danger')}</div>`:''}`);}
function lessonForm(id){
  const c=find('courses',id);
  const teacher=isAdmin()?selectField('授课教师','teacherId',c.teacherIds.map(t=>[t,teacherName(t)]),c.teacherIds[0]):'';
  formModal('登记授课课次',field('授课日期','date',today(),'date')+teacher+field('授课主题','topic','','text','maxlength="200"'),'lesson.create',{courseId:id});
}
function lessonList(id){
  const rows=(state.lessons||[]).filter(l=>l.courseId===id).sort((a,b)=>b.date.localeCompare(a.date));
  return `<h3 class="detail-section">授课记录</h3>${rows.map(l=>`<p>${E(l.date)} · ${E(teacherName(l.teacherId))} · ${E(l.topic)}</p>`).join('')||empty('尚无授课记录')}${isStaff()?btn('登记课次','lesson-form',id):''}`;
}
function courseDetail(id,activeTab='overview'){
  const c=find('courses',id);if(!c)return;
  const resCount=(state.resources||[]).filter(r=>r.courseId===id).length;
  const lessonCount=(state.lessons||[]).filter(l=>l.courseId===id).length;
  const tabBar=`<div class="tabs" style="margin:0 0 18px"><button class="tab ${activeTab==='overview'?'active':''}" data-act="course-detail-tab" data-id="${E(id)}|overview">课程概览</button><button class="tab ${activeTab==='resources'?'active':''}" data-act="course-detail-tab" data-id="${E(id)}|resources">课件与资料 ${resCount}</button><button class="tab ${activeTab==='lessons'?'active':''}" data-act="course-detail-tab" data-id="${E(id)}|lessons">授课记录 ${lessonCount}</button></div>`;
  const waitHtml=isStaff()&&c.waitlist?.length?`<h3 class="detail-section">候补队列（${c.waitlist.length} 人 · FIFO 递补）</h3><div style="display:flex;flex-wrap:wrap;gap:8px">${c.waitlist.map((sid,i)=>badge(`${i+1}. ${studentName(sid)} (${sid})`,'purple')).join('')}</div>`:'';
  let bodyHtml='';
  if(activeTab==='resources')bodyHtml=m2.renderCourseResources(id);
  else if(activeTab==='lessons')bodyHtml=lessonList(id);
  else bodyHtml=`<p class="prose">${E(c.description)}</p><div class="notice-info">${E(c.schedule)}　·　${E(c.room)}<br>先修课程：${c.prerequisites.map(courseName).map(E).join('、')||'无'}</div><h3 class="detail-section">任课团队</h3>${c.teacherIds.map((tid,i)=>`<div class="task-row">${avatar(teacherName(tid),i)}<div class="task-text"><strong>${E(teacherName(tid))}</strong><small>${E(find('teachers',tid)?.title)}</small></div>${textBtn('教师详情','teacher-detail',tid)}</div>`).join('')}<h3 class="detail-section">${isStaff()?'选课学生':'我的选课信息'}</h3><div style="display:flex;flex-wrap:wrap;gap:8px">${c.studentIds.filter(sid=>find('students',sid)).map(sid=>badge(studentName(sid),'gray')).join('')}</div>${waitHtml}`;
  modal('课程详情',`<div class="detail-head"><span class="course-card-icon">${icon('book')}</span><div><h3>${E(c.name)} ${badge(c.category||'必修',c.category==='选修'?'green':'')}</h3><p>${E(c.id)} · ${E((c.classNames||[]).join("、")||(c.category==='选修'?'跨专业选修':''))} · ${c.credits} 学分 · ${c.enrollmentCount||c.studentIds.length}${c.category==='选修'&&c.capacity?` / ${c.capacity}`:''} 名学生</p></div></div>${tabBar}${bodyHtml}<div class="form-footer">${btn('查看课程作业','course-assignments',id)}${isAdmin()?btn('编辑课程','course-form',id):''}</div>`,true);
}
function submissionMetaHtml(sub){
  const parts=[];
  if(sub.link)parts.push(`<a class="btn small" href="${E(sub.link)}" target="_blank" rel="noopener noreferrer">打开提交链接 ↗</a>`);
  if(sub.attachment)parts.push(btn(`预览附件：${sub.attachment.name}`,'m2-att-preview','sub|'+sub.id,false,'small')+btn('下载附件','m2-att-download','sub|'+sub.id,false,'small'));
  return parts.length?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">${parts.join('')}</div>`:'';
}
function submissionHistoryHtml(sub){
  if(!sub?.history?.length)return '';
  return `<h4 class="detail-section">历史提交与退回记录（${sub.history.length} 条）</h4>`+sub.history.map((h,i)=>`<div class="notice-row">${badge(`第 ${h.revision||i+1} 版`,'gray')}${badge(h.status||'历史','orange')} <small class="muted">提交 ${E(h.submittedAt)}${h.returnedAt?` · ${E(h.returnedBy||'教师')}退回于 ${E(h.returnedAt)}`:''}</small><p style="margin-top:6px">${E((h.content||'').slice(0,180))}${(h.content||'').length>180?'…':''}</p>${h.feedback?`<p style="color:#c45d68">退回意见：${E(h.feedback)}</p>`:''}${h.attachment?`<div style="margin-top:6px">${btn(`历史附件：${h.attachment.name}`,'m2-att-download',`hist|${sub.id}|${i}`,false,'small')}</div>`:''}</div>`).join('');
}
function assignmentDetail(id){
  const a=find('assignments',id);if(!a)return;
  const subs=mergeSort(state.submissions.filter(s=>s.assignmentId===id),(x,y)=>x.studentId.localeCompare(y.studentId));
  const own=subs.find(s=>s.studentId===user.id);
  const limit=own?.graceUntil&&own.graceUntil>a.deadline?own.graceUntil:a.deadline;
  const canSubmit=deadlineDate(limit)>=new Date()&&(own?.score==null||own?.status==='需修改');
  modal('作业详情',`<div class="detail-head"><span class="course-card-icon">${icon('assignments')}</span><div><h3>${E(a.title)}</h3><p>${E(courseName(a.courseId))} · 截止 ${E(a.deadline.replace('T',' '))} · 满分 100</p></div></div><p class="prose">${E(a.description)}</p>${isStaff()?`<h3 class="detail-section">提交记录 ${subs.length} 份</h3><div class="table-wrap"><table><thead><tr><th>学生</th><th>版本 / 附件</th><th>提交时间</th><th>状态 / 成绩</th><th>操作</th></tr></thead><tbody>${subs.map(s=>`<tr><td>${E(studentName(s.studentId))}</td><td>${badge(`第 ${s.revision||1} 版`,'gray')}${s.attachment?badge('附件','green'):''}${s.link?badge('外链','purple'):''}</td><td>${E(s.submittedAt)}</td><td>${s.status==='需修改'?badge('需修改','red'):s.score==null?badge('待批改','orange'):badge(`${s.score} 分`,'green')}</td><td>${textBtn(s.score==null?'批改':'查看与修改','submission-grade',s.id)}${textBtn('退回重交','m2-sub-return',s.id)}</td></tr>`).join('')}</tbody></table>${!subs.length?empty('暂无学生提交'):''}</div><div class="form-footer">${btn('编辑作业','assignment-form',id)}${isAdmin()?btn('删除作业','delete-assignment',id,false,'danger'):''}</div>`:`<h3 class="detail-section">我的提交${own?` · 第 ${own.revision||1} 版`:''}</h3>${own?`${own.status==='需修改'?`<div class="form-error" style="display:block;margin:0 0 12px">作业已被退回重交：${E(own.feedback)}${own.graceUntil?`（宽限截止：${E(own.graceUntil.replace('T',' '))}）`:''}</div>`:''}<div class="submission-text">${E(own.content)}</div>${submissionMetaHtml(own)}<p class="tiny muted">提交于 ${E(own.submittedAt)}</p>${own.score!=null?`<div class="answer">成绩 ${own.score} / 100<br>教师反馈：${E(own.feedback)}</div>`:own.status==='需修改'?badge('等待修改重交','red'):badge('等待教师批改','orange')}${submissionHistoryHtml(own)}`:empty('你还没有提交这份作业')}<div class="form-footer">${canSubmit?btn(own?(own.status==='需修改'?'修改并重新提交':'修改提交'):'提交作业','submission-form',id,true):badge(deadlineDate(limit)<new Date()?'已超过提交时间':'已完成批改','gray')}</div>`}`,true);
}
function submissionForm(id){
  const a=find('assignments',id),old=state.submissions.find(s=>s.assignmentId===id&&s.studentId===user.id);
  const limit=old?.graceUntil&&old.graceUntil>a.deadline?old.graceUntil:a.deadline;
  const html=`<form id="sub-upload-form"><div class="form-grid">`+
    `<div class="field full"><span>${E(a.title)}</span><small>有效截止 ${E(limit.replace('T',' '))}，提交后可在批改前修改；被退回重交时会自动保留历史版本。</small>${old?.status==='需修改'?`<div class="form-error" style="display:block;margin-top:6px">教师退回意见：${E(old.feedback)}</div>`:''}</div>`+
    field('作业内容与解题说明','content',old?.content||'','textarea','maxlength="10000" style="min-height:190px"')+
    `<label class="field full">代码仓库或外部文档链接（选填，http:// 或 https://）<input name="link" type="url" value="${E(old?.link||'')}" placeholder="https://github.com/..."></label>`+
    `<div class="field full"><span>上传作业附件（选填，≤1 MB，支持 PDF/图片/代码/文档/压缩包）</span><input type="file" id="sub-file"><small id="sub-file-note">${old?.attachment?`当前附件：${E(old.attachment.name)} (${m2.formatBytes(old.attachment.size)}) <label style="margin-left:10px"><input type="checkbox" name="clearAtt" style="width:auto"> 移除原附件</label>`:'前端演示存入 IndexedDB，本地后端存入 data/uploads/。'}</small></div>`+
    `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交作业${icon('check')}</button></div></form>`;
  modal(old?.status==='需修改'?'修改并重新提交作业':'提交作业',html,true);
  const form=$('#sub-upload-form');
  form.onsubmit=async e=>{
    e.preventDefault();
    const submit=form.querySelector('[type="submit"]');submit.disabled=true;
    try{
      const file=$('#sub-file').files[0];
      let attachment=old?.attachment||null;
      if(form.elements.clearAtt?.checked)attachment=null;
      if(file)attachment=await m2.uploadFile(file,a.courseId,{backend,csrf});
      await mutate('submission.save',{assignmentId:id,content:form.elements.content.value,link:form.elements.link.value,attachment});
      closeModal();toast('作业已提交');
    }catch(err){
      const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
    }
  };
}
function submissionGrade(id){
  const s=find('submissions',id);
  formModal('批改学生作业',`<div class="field full"><span>${E(studentName(s.studentId))} · ${E(find('assignments',s.assignmentId)?.title)} · 第 ${s.revision||1} 版</span><div class="submission-text">${E(s.content)}</div>${submissionMetaHtml(s)}${submissionHistoryHtml(s)}</div>`+field('作业成绩','score',s.score??'','number','min="0" max="100" step="0.1"')+`<div class="field"><span>评价说明</span><small>作业成绩可与随堂测验、考勤一起在「成绩管理 → 核算平时分」中一键回填。</small></div>`+field('教师反馈','feedback',s.feedback||'','textarea','maxlength="2000"'),'submission.grade',{id},null,true);
}
function questionDetail(id){const q=find('questions',id);modal('课程答疑',`<div class="detail-head"><span class="square">${icon('questions')}</span><div><h3>${E(q.title)}</h3><p>${E(studentName(q.studentId))} · ${E(courseName(q.courseId))} · ${E(q.createdAt)}</p></div></div><p class="prose">${E(q.content)}</p>${q.answer?`<div class="answer">${E(teacherName(q.teacherId))} 的解答<br>${E(q.answer)}</div>`:empty('等待任课教师解答')}${isStaff()?`<div class="form-footer">${btn(q.answer?'修改解答':'回答问题','answer-form',id,true)}</div>`:''}`,true);}
function noticeDetail(id){const n=find('notices',id),ds=state.deliveries.filter(x=>x.noticeId===id);modal('教学通知',`<div class="detail-head"><span class="square">${icon('notices')}</span><div><h3>${E(n.title)}</h3><p>${E(n.author)} · ${E(n.createdAt)}<br>${n.courseId?E(courseName(n.courseId)):'全校教师与学生'} · ${E(n.channel)}</p></div></div><p class="prose">${E(n.content)}</p>${ds.length?`<h3 class="detail-section">投递记录 ${ds.length} 条</h3><div class="delivery-list"><div class="table-wrap"><table><thead><tr><th>收件人</th><th>渠道</th><th>状态</th></tr></thead><tbody>${ds.map(d=>`<tr><td>${E(d.recipient)}</td><td>${E(d.channel)}</td><td>${badge(d.status,d.status==='已送达'?'green':'orange')}</td></tr>`).join('')}</tbody></table></div></div>`:''}`,true);}
function confirmAction(title,message,callback){modal(title,`<p class="prose">${E(message)}</p><div class="form-footer">${btn('取消','close')}<button class="btn danger" id="confirm-action">确认${E(title)}</button></div>`);$('#confirm-action').onclick=async e=>{e.target.disabled=true;try{await callback();closeModal();toast('操作已完成');}catch(err){e.target.disabled=false;toast(err.message,true);}};}
function download(content,name,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('导出文件已生成');}
function csv(rows,name){const cell=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};download('\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),name,'text/csv;charset=utf-8');}
function exportData(kind){if(kind==='students')csv([['学号','姓名','年级','专业','班级','邮箱','状态','加权绩点','记录严重度'],...studentRows().map(s=>[s.id,s.name,s.year,s.major,s.className,s.email,s.status,studentAverage(s.id).toFixed(2),severity(s.id)])],'学生信息.csv');if(kind==='grades')csv([['学号','姓名','课程','平时','期中','期末','总评','绩点','考试记录','补缓考记载分'],...gradeRows().map(g=>[g.studentId,g.name,courseName(g.courseId),g.regular,g.midterm,g.final,finalScore(g),gpa(finalScore(g)).toFixed(2),g.examResult?.kind||g.examStatus||'正常',g.examResult?.recorded??''])],'课程成绩.csv');if(kind==='records')csv([['学号','姓名','类型','标题','说明','严重度','日期'],...recordRows().map(r=>[r.studentId,studentName(r.studentId),r.type,r.title,r.description,r.severity,r.date])],'成长档案.csv');}
function importForm(kind){const sample=kind==='students'?'id,name,className,year,major,email,phone,status\n20240031,演示同学,计算机2401,2024,计算机科学与技术,student31@example.invalid,13800000031,在读':'studentId,courseId,regular,midterm,final\n20240001,CS201,80,85,90';formModal(kind==='students'?'批量导入学生':'批量导入成绩',`<div class="field full"><span>选择 UTF-8 CSV 文件</span><input type="file" id="import-file" accept=".csv,text/csv"><small>选择文件后会显示内容。可先检查并修改，再点击保存。学生导入仅新增，重复编号整批取消；成绩按课程和学号更新。${production&&kind==='students'?'正式库需增加 password 列，为每人设置初始密码。':''}</small></div>`+field('CSV 内容 保留英文表头','csv',sample,'textarea','style="min-height:180px"')+`<div class="field full"><small>本窗口示例可直接复制到 UTF-8 CSV 文件。每次最多 1000 行。成绩导入须使用已存在且已选课的学生。</small></div>`,'batch.import',{},p=>({kind,rows:parseCSV(p.csv)}),true);$('#import-file').onchange=async e=>{const f=e.target.files[0];if(f){if(f.size>1_000_000)return toast('文件应小于 1 MB',true);$('#entity-form textarea').value=await f.text();}};}
const m2=createM2UI({getState:()=>state,getUser:()=>user,isStaff,isAdmin,isBackend:()=>backend,getCsrf:()=>csrf,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,field,selectField,today,deadlineDate,getFilters:()=>filters,openCourseDetail:courseDetail});
const m3=createM3UI({getState:()=>state,getUser:()=>user,isAdmin,isBackend:()=>backend,getCsrf:()=>csrf,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,field,selectField,today,getFilters:()=>filters});
const m4=createM4UI({getState:()=>state,getUser:()=>user,isAdmin,isStaff,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,teacherName,field,selectField,now,getFilters:()=>filters,paginated});
async function handleAction(action,id){try{if(action.startsWith('exam-'))return examAction(action,id);if(action.startsWith('m2-'))return await m2.handleAction(action,id);if(action.startsWith('m3-'))return await m3.handleAction(action,id);if(action.startsWith('m4-'))return await m4.handleAction(action,id);switch(action){case'quick-login':return login(id,'Demo@123');case'menu':return document.body.classList.toggle('menu-open');case'close':return closeModal();case'navigate':closeModal();location.hash=id;if(route===id)render();return;case'page':filters.page+=Number(id);render();return;case'tab':filters.tab=id;filters.page=1;render();return;case'assign-mode':filters.assignMode=id;filters.page=1;render();return;case'att-mode':filters.attMode=id;filters.m3Stage='all';render();return;case'grade-mode':filters.gradeMode=id;filters.m3Stage='all';if(id==='appeals')filters.course='all';else if(filters.course==='all')filters.course=state.courses[0]?.id||'';render();return;case'exam-mode':filters.examMode=id;if(id==='retakes')filters.course='all';else if(filters.course==='all')filters.course=state.courses[0]?.id||'';render();return;case'ana-mode':filters.anaMode=id;filters.m4Stage='all';filters.page=1;render();return;case'course-detail-tab':{const [cid,t]=id.split('|');return courseDetail(cid,t);}case'account':modal('当前账号',`<div class="detail-head">${avatar(user.name,0,true)}<div><h3>${E(user.name)}</h3><p>${roles[user.role]} · ${E(user.id)}</p></div></div><div class="notice-info">${backend?'后端会话有效期 8 小时，退出登录立即失效。':'浏览器演示身份，数据保存在本机。'}</div><div class="form-footer">${btn('退出登录','logout','',true)}</div>`);return;case'logout':if(backend)await request('/api/logout',{});user=null;csrf='';sessionStorage.removeItem('zhixu-user');closeModal();loginView();return;case'student-form':studentForm(id);return;case'teacher-form':teacherForm(id);return;case'course-form':courseForm(id);return;case'course-form-elective':courseForm('','选修');return;case'enrollment-window':enrollmentWindowForm();return;case'enrollment-enroll':{const item=(state.electiveCatalog||[]).find(x=>x.id===id);const full=item&&item.enrolledCount>=item.capacity;await mutate('enrollment.enroll',{courseId:id});toast(full?'课程已满，已加入候补队列':'选课成功，已同步至个人周课表');return;}case'enrollment-drop':{const item=(state.electiveCatalog||[]).find(x=>x.id===id);const isWait=item?.waitlistPosition>0;confirmAction(isWait?'取消候补':'退选课程',isWait?`确认取消《${item?.name||id}》的候补排队吗？`:`确认退选《${item?.name||id}》吗？若有候补学生，系统将自动按队列递补。`,async()=>{await mutate('enrollment.drop',{courseId:id});toast(isWait?'已取消候补':'退课成功');});return;}case'assignment-form':assignmentForm(id);return;case'evaluation-form':return evaluationForm(id);case'evaluation-window':await mutate('evaluation.window',{courseId:id,open:find('courses',id).evaluationOpen===false});return;case'weight-form':return weightForm();case'grade-form':gradeForm(id);return;case'record-form':recordForm(id);return;case'question-form':questionForm();return;case'notice-form':noticeForm();return;case'student-detail':studentDetail(id);return;case'teacher-detail':teacherDetail(id);return;case'lesson-form':return lessonForm(id);case'course-detail':courseDetail(id);return;case'assignment-detail':assignmentDetail(id);return;case'submission-form':submissionForm(id);return;case'submission-grade':submissionGrade(id);return;case'question-detail':questionDetail(id);return;case'notice-detail':noticeDetail(id);return;case'answer-form':formModal('回答课程问题',field('教师解答','answer',find('questions',id).answer,'textarea','maxlength="5000" style="min-height:200px"'),'answer.save',{id});return;case'course-assignments':closeModal();route='assignments';location.hash=route;resetFilters();filters.course=id;render();return;case'checkin.open':case'checkin.close':case'checkin.sign':await mutate(action,{courseId:id});toast(action==='checkin.sign'?'签到成功':action==='checkin.open'?'已开放今日签到':'签到已结束');return;case'attendance-all':document.querySelectorAll('[data-attendance]').forEach(s=>s.value='出勤');toast('已设为出勤，请点击保存考勤');return;case'save-attendance':{const entries=[...document.querySelectorAll('[data-attendance]')].filter(s=>s.value&&s.value!==s.dataset.original).map(s=>({studentId:s.dataset.attendance,status:s.value}));if(!entries.length)return toast('没有待保存的考勤变更');await mutate('attendance.save',{courseId:filters.course,date:filters.date,entries});toast('考勤已保存');return;}case'mail-confirm':return formModal('本人核对邮件正文后登记',field('邮件显示的到箱时间（北京时间）','receivedAt','','datetime-local'),'mail.confirm',{id});case'mail-send':await mutate('queue.process',{id});toast('请查看该邮件的处理结果');return;case'queue-process':await mutate('queue.process',{});toast(backend&&smtp?'邮件队列已处理，请查看状态':'邮件未配置，任务已保留为待配置');return;case'import':importForm(id);return;case'export':exportData(id);return;case'export-summary':csv([['课程编号','课程','教师数','选课人数','进度','平均成绩'],...state.courses.map(c=>{const gs=state.grades.filter(g=>g.courseId===c.id);return[c.id,c.name,c.teacherIds.length,c.enrollmentCount||c.studentIds.length,c.progress+'%',gs.length?(gs.reduce((s,g)=>s+finalScore(g),0)/gs.length).toFixed(2):'无成绩'];})],'教学数据汇总.csv');return;case'backup':download(JSON.stringify(state,null,2),'知序教学业务快照.json','application/json');return;case'reset':confirmAction('恢复演示数据','当前浏览器保存的修改将被演示数据替换。建议先导出 JSON 备份。',async()=>{fullState=await loadDemoState();localStorage.setItem(KEY,JSON.stringify(fullState));state=visibleState(fullState,user);render();});return;default:if(action.startsWith('delete-')){const kinds={'delete-student':'students','delete-teacher':'teachers','delete-assignment':'assignments'};return confirmAction('删除记录','删除将同时移除相关业务记录。系统会校验课程关联与最低人数要求。',()=>mutate('delete',{collection:kinds[action],id}));}}}catch(error){toast(error.message,true);}}
document.addEventListener('click',e=>{const target=e.target.closest('[data-act]');if(target){e.preventDefault();handleAction(target.dataset.act,target.dataset.id||'');}else if(e.target.classList.contains('modal-backdrop'))closeModal();});
document.addEventListener('change',e=>{
  const field=e.target.dataset.filter;
  if(field && field!=='q'){filters[field]=e.target.value;filters.page=1;render();}
});
const searchResults={students:studentResults,teachers:teacherResults,grades:gradeResults};
function updateSearch(e){
  if(!e.target.matches('#table-search') || e.isComposing || filters.q===e.target.value)return;
  filters.q=e.target.value;
  filters.page=1;
  $('#search-results').innerHTML=searchResults[route]();
}
document.addEventListener('input',updateSearch);
document.addEventListener('compositionend',updateSearch);
document.addEventListener('keydown',e=>{if($('.modal')){if(e.key==='Escape')closeModal();if(e.key==='Tab'){const focusables=[...document.querySelectorAll('.modal button:not([disabled]),.modal input,.modal select,.modal textarea,.modal a')].filter(el=>!el.classList.contains('hidden'));const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}else if(e.key==='Enter'&&e.target.matches('[role="button"][data-act]'))handleAction(e.target.dataset.act,e.target.dataset.id);});
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1)||'dashboard';if(next!==route)resetFilters();document.body.classList.remove('menu-open');closeModal();if(user)render();window.scrollTo(0,0);});
let refreshing=false;
function editingView(){
  return !!$('.modal')||document.activeElement?.matches('input,textarea,select')||
    [...document.querySelectorAll('[data-attendance]')].some(x=>x.dataset.original!==x.value);
}
async function refreshSharedState(){
  if(!user||refreshing||document.hidden||editingView())return;
  const previous=state,account=user;
  refreshing=true;
  try{
    let next;
    if(backend){
      const {revision}=await request('/api/revision');
      if(revision===previous.revision)return;
      next=await request('/api/state');
    }else{
      const saved=localStorage.getItem(KEY);
      if(!saved||saved===JSON.stringify(fullState))return;
      const shared=await loadDemoState(JSON.parse(saved));
      if(user!==account||state!==previous||editingView())return;
      fullState=shared;
      next=visibleState(shared,account);
    }
    if(user===account&&state===previous&&!editingView()){state=next;render();}
  }catch{}finally{refreshing=false;}
}
window.addEventListener('focus',refreshSharedState);
window.addEventListener('storage',e=>{if(e.key===KEY)refreshSharedState();});
document.addEventListener('visibilitychange',refreshSharedState);
setInterval(refreshSharedState,5000);
initialize().catch(error=>{$('#app').innerHTML=`<div class="empty">数据加载失败，请通过启动脚本访问网站。<br>${E(error.message)}</div>`;});
