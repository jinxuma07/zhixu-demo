import {studentTimeConflicts, effectiveTotal} from './scheduling.mjs';

export const WARNING_LEVELS = ['黄色关注','橙色预警','红色重点帮扶'];
export const FOLLOWUP_METHODS = ['面对面约谈','线上辅导','作业督导','家校沟通'];
export const RETAKE_MODES = ['跟班重修','重修班'];

export const PROGRAM_PLANS = {
  '计算机科学与技术': {requiredTarget:10,electiveTarget:4,totalTarget:14},
  '软件工程': {requiredTarget:10,electiveTarget:4,totalTarget:14},
  '人工智能': {requiredTarget:10,electiveTarget:4,totalTarget:14},
  '数据科学与大数据技术': {requiredTarget:10,electiveTarget:4,totalTarget:14},
  '网络工程': {requiredTarget:10,electiveTarget:4,totalTarget:14},
};
const DEFAULT_PLAN = {requiredTarget:10,electiveTarget:4,totalTarget:14};

function check(ok, msg){if(!ok)throw Error(msg);}
function cleanText(v, max=500, label='内容'){
  check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=max,`${label}长度应为 1 至 ${max} 字`);
  return v.trim();
}
function scoreVal(v){
  check(v!==null&&v!==undefined&&v!=='','请输入分数');
  const n=Number(v);
  check(Number.isFinite(n)&&n>=0&&n<=100,'分数须在 0 至 100 之间');
  return n;
}
function notify(state, recipients, courseId, title, content, nowStr, uidFn, author){
  const nid=uidFn('N');
  state.notices.unshift({id:nid,title,content,courseId:courseId||'',channel:'站内',createdAt:nowStr,author});
  for(const person of recipients){
    if(!person)continue;
    state.deliveries.push({id:uidFn('D'),noticeId:nid,recipientId:person.id,recipient:person.name,email:person.email||'',channel:'站内',status:'已送达',createdAt:nowStr});
  }
}

export function computeRiskScore(state, studentId){
  const cMap=new Map((state.courses||[]).map(c=>[c.id,c]));
  const gs=(state.grades||[]).filter(g=>g.studentId===studentId&&cMap.has(g.courseId));
  const avg=gs.length?gs.reduce((s,g)=>s+effectiveTotal(g,cMap.get(g.courseId)),0)/gs.length:0;
  const absence=(state.attendance||[]).filter(a=>a.studentId===studentId&&a.status==='缺勤').length;
  const sev=(state.records||[]).filter(r=>r.studentId===studentId&&r.type==='不良记录').reduce((s,r)=>s+Number(r.severity||0),0);
  const val=absence*20+sev*10+(gs.length?Math.max(0,65-avg):0);
  return Math.round(val*10)/10;
}

export function retakeReason(state, grade, course, nowStr){
  if(!grade||!course)return '';
  if(grade.retakeResult&&grade.retakeResult.effective>=60)return '';
  if(effectiveTotal(grade,course)>=60)return '';
  const status=grade.examStatus||'正常';
  if(status!=='正常')return `正考${status}（须重修）`;
  const key=`${course.id}:${grade.studentId}`;
  const ec=(state.examCases||[]).find(x=>x.id===key);
  if(ec){
    if(ec.stage==='已放弃')return '已放弃补考资格（须重修）';
    if(ec.stage==='已发布'&&Number(ec.effective||0)<60)return `补考未通过（记载 ${ec.recorded??0} 分）`;
  }
  const plan=(state.examPlans||[]).find(p=>p.courseId===course.id);
  const moment=nowStr.replace(' ','T');
  if(plan&&moment>=plan.confirmUntil&&(!ec||['待确认','已驳回'].includes(ec.stage)))return '逾期未确认补考（须重修）';
  return '';
}

export function computeCreditProgress(state, studentId){
  const stu=(state.students||[]).find(s=>s.id===studentId);
  if(!stu)return null;
  const plan=PROGRAM_PLANS[stu.major||'']||DEFAULT_PLAN;
  const cMap=new Map((state.courses||[]).map(c=>[c.id,c]));
  const gMap=new Map((state.grades||[]).filter(g=>g.studentId===studentId).map(g=>[g.courseId,g]));
  const enrolled=(state.courses||[]).filter(c=>(c.studentIds||[]).includes(studentId));
  let earnedReq=0, earnedElec=0, inProg=0, failed=0;
  const items=[];
  for(const c of enrolled){
    const cr=Number(c.credits||0), cat=c.category||'必修', g=gMap.get(c.id);
    let eff=null, status='在修中';
    if(g){
      eff=effectiveTotal(g,c);
      if(eff>=60){status='已获学分';if(cat==='选修')earnedElec+=cr;else earnedReq+=cr;}
      else{status='欠修（不及格）';failed+=cr;}
    }else inProg+=cr;
    const prereqs=c.prerequisites||[];
    const prereqsMet=prereqs.every(pid=>gMap.has(pid)&&cMap.has(pid)&&effectiveTotal(gMap.get(pid),cMap.get(pid))>=60);
    items.push({courseId:c.id,name:c.name,category:cat,credits:cr,score:eff,status,prerequisites:prereqs,prereqsMet});
  }
  const earnedTotal=Math.round((earnedReq+earnedElec)*10)/10;
  const rate=Math.min(100,Math.round(earnedTotal/Math.max(1,plan.totalTarget)*1000)/10);
  return {studentId:stu.id,studentName:stu.name,major:stu.major||'',className:stu.className||'',plan,earnedRequired:Math.round(earnedReq*10)/10,earnedElective:Math.round(earnedElec*10)/10,earnedTotal,inProgressCredits:Math.round(inProg*10)/10,failedCredits:Math.round(failed*10)/10,completionRate:rate,courses:items};
}

export function applySupport(state, user, action, p, nowStr, uidFn){
  const role=user.role;
  state.warningCases??=[];
  state.retakeCases??=[];

  if(action==='warning.issue'){
    check(role==='admin','仅教务管理员可下发学业预警');
    const sid=String(p.studentId||'').trim();
    const stu=state.students.find(s=>s.id===sid);check(stu,'学生不存在');
    check(!state.warningCases.some(w=>w.studentId===sid&&w.stage!=='已解除'),'该生已有进行中的学业预警，请持续跟踪而非重复下发');
    const level=p.level;check(WARNING_LEVELS.includes(level),'请选择有效的预警等级');
    const mid=String(p.mentorId||'').trim();
    const mentor=state.teachers.find(t=>t.id===mid);check(mentor,'请选择有效的帮扶教师');
    const reason=cleanText(p.reason||'',500,'预警原因与帮扶建议');
    const riskScore=computeRiskScore(state,sid);
    state.warningCases.unshift({id:uidFn('WRN'),studentId:sid,level,riskScore,reason,mentorId:mid,stage:'待签收',issuedBy:user.name,issuedAt:nowStr,ackAt:'',ackNote:'',logs:[],resolveRequestedAt:'',resolveRequestNote:'',resolvedAt:'',resolveNote:''});
    notify(state,[stu,mentor],'',`学业预警通知（${level}）：${stu.name}`,`教务已对 ${stu.name}（${sid}）下发「${level}」，指派帮扶教师：${mentor.name}。说明：${reason}。请学生及时登录系统确认知情签收。`,nowStr,uidFn,user.name);
    return `${stu.name} ${level}`;
  }

  if(action==='warning.ack'){
    check(role==='student','仅学生本人可签收学业预警');
    const row=state.warningCases.find(w=>w.id===p.id);
    check(row&&row.studentId===user.id,'预警单不存在');
    check(row.stage==='待签收','该预警单已完成签收');
    const note=String(p.note||'').trim().slice(0,500);
    Object.assign(row,{stage:'帮扶中',ackAt:nowStr,ackNote:note||'已知情，配合帮扶教师改进学习计划。'});
    return `${row.id} 已签收`;
  }

  if(action==='warning.log'){
    const row=state.warningCases.find(w=>w.id===p.id);check(row,'预警单不存在');
    check(role==='admin'||(role==='teacher'&&row.mentorId===user.id),'仅教务或指派的帮扶教师可登记约谈跟进');
    check(row.stage!=='已解除','该预警已解除归档，不能追加跟进');
    const method=p.method||'面对面约谈';check(FOLLOWUP_METHODS.includes(method),'请选择有效的帮扶方式');
    const summary=cleanText(p.summary||'',500,'约谈/跟进摘要');
    const plan=cleanText(p.plan||'',500,'下阶段改进措施');
    (row.logs??=[]).push({time:nowStr,by:user.id,byName:user.name,method,summary,plan});
    return `${row.id} 跟进记录`;
  }

  if(action==='warning.request_resolve'){
    const row=state.warningCases.find(w=>w.id===p.id);check(row,'预警单不存在');
    check(role==='teacher'&&row.mentorId===user.id,'仅指派的帮扶教师可发起解除申请');
    check(row.stage==='帮扶中','须在学生签收并进入帮扶中后方可申请解除');
    check((row.logs||[]).length>=1,'请至少登记 1 次约谈或帮扶跟进记录后再申请解除');
    const note=cleanText(p.note||'',500,'申请解除评估说明');
    Object.assign(row,{stage:'待核准解除',resolveRequestedAt:nowStr,resolveRequestNote:note});
    return `${row.id} 申请解除`;
  }

  if(action==='warning.resolve'){
    check(role==='admin','仅教务管理员可核准解除预警');
    const row=state.warningCases.find(w=>w.id===p.id);
    check(row&&['帮扶中','待核准解除'].includes(row.stage),'当前状态不可执行解除核准');
    const decision=p.decision||'核准解除';check(['核准解除','继续帮扶'].includes(decision),'请选择核准结论');
    const note=cleanText(p.note||'',500,'核准评估意见');
    const stu=state.students.find(s=>s.id===row.studentId);
    const mentor=state.teachers.find(t=>t.id===row.mentorId);
    if(decision==='核准解除'){
      Object.assign(row,{stage:'已解除',resolvedAt:nowStr,resolveNote:note});
      if(stu)notify(state,[stu,mentor],'',`学业预警已解除：${stu.name}`,`${stu.name} 的「${row.level}」经教务评估核准解除并归档至成长档案。意见：${note}`,nowStr,uidFn,user.name);
    }else Object.assign(row,{stage:'帮扶中',resolveNote:note});
    return `${row.id} ${row.stage}`;
  }

  if(action==='retake.apply'){
    check(role==='student','仅学生本人可报名重修');
    const sid=user.id, cid=String(p.courseId||'').trim();
    const course=state.courses.find(c=>c.id===cid);check(course&&course.studentIds.includes(sid),'未选修该课程');
    const grade=state.grades.find(g=>g.courseId===cid&&g.studentId===sid);
    const reason=retakeReason(state,grade,course,nowStr);
    check(Boolean(reason),'当前不具备该课程的重修报名资格');
    const key=`${cid}:${sid}`;
    const existing=state.retakeCases.find(x=>x.id===key);
    check(!existing||existing.stage==='已驳回','该课程已有重修办理记录');
    const mode=p.mode||'重修班';check(RETAKE_MODES.includes(mode),'请选择有效的重修方式');
    let targetCourseId='';
    if(mode==='跟班重修'){
      targetCourseId=String(p.targetCourseId||'').trim();
      const target=state.courses.find(c=>c.id===targetCourseId);
      check(target&&target.id!==cid&&target.name===course.name,'请选择同一课程的其他教学班次跟班重修');
      const conflicts=studentTimeConflicts(state,sid,target);
      check(!conflicts.length,'跟班重修班次与现有周课表时间冲突：'+conflicts.map(x=>`《${x.courseName}》(${x.slot})`).join('；'));
    }
    const row={id:key,courseId:cid,studentId:sid,reason,mode,targetCourseId,stage:'待审核',appliedAt:nowStr,reviews:[...(existing?.reviews||[])],attendance:'',regular:null,paper:null,recorded:null,effective:null,gradedBy:'',publishedAt:''};
    state.retakeCases=state.retakeCases.filter(x=>x.id!==key);
    state.retakeCases.unshift(row);
    return `${course.name} ${mode}`;
  }

  if(action==='retake.review'){
    check(role==='admin','仅教务管理员可审核重修报名');
    const row=state.retakeCases.find(x=>x.id===p.id);check(row&&row.stage==='待审核','该重修单不在待审核状态');
    const decision=p.decision;check(['通过','驳回'].includes(decision),'请选择审核结论');
    const opinion=cleanText(p.opinion||'',500,'审核意见');
    (row.reviews??=[]).push({by:user.id,byName:user.name,time:nowStr,decision,opinion});
    row.stage=decision==='通过'?'已批准':'已驳回';
    const stu=state.students.find(s=>s.id===row.studentId), c=state.courses.find(x=>x.id===row.courseId);
    if(stu&&c)notify(state,[stu],c.id,`重修报名${row.stage}：${c.name}`,`你的《${c.name}》${row.mode}报名已${row.stage}。意见：${opinion}`,nowStr,uidFn,user.name);
    return `${row.id} ${row.stage}`;
  }

  if(action==='retake.score'){
    check(role==='teacher','仅任课教师可登记重修成绩');
    const row=state.retakeCases.find(x=>x.id===p.id);check(row&&['已批准','待发布'].includes(row.stage),'当前状态不可登记重修成绩');
    const origC=state.courses.find(x=>x.id===row.courseId);
    const targetC=state.courses.find(x=>x.id===row.targetCourseId);
    const allowed=new Set([...(origC?.teacherIds||[]),...(targetC?.teacherIds||[])]);
    check(allowed.has(user.id),'无权登记非本人任教课程的重修成绩');
    const att=p.attendance;check(['到考','缺考'].includes(att),'请选择到考情况');
    let regular=0, paper=0, recorded=0;
    if(att==='到考'){
      regular=scoreVal(p.regular);paper=scoreVal(p.paper);
      const w=origC?.weights?.regular??30;
      recorded=Math.floor((regular*w+paper*(100-w))/10+0.5)/10;
    }
    Object.assign(row,{stage:'待发布',attendance:att,regular,paper,recorded,gradedBy:user.id});
    return `${row.id} 重修记分 ${recorded}`;
  }

  if(action==='retake.publish'){
    check(role==='admin','仅教务管理员可发布重修成绩');
    const row=state.retakeCases.find(x=>x.id===p.id);check(row&&row.stage==='待发布','重修单不在待发布状态');
    const course=state.courses.find(x=>x.id===row.courseId);
    const grade=state.grades.find(g=>g.id===row.id);
    check(course&&grade,'关联课程或原成绩记录不存在');
    const prevEff=effectiveTotal(grade,course);
    const eff=Math.max(prevEff,Number(row.recorded));
    grade.retakeResult={mode:row.mode,regular:row.regular,paper:row.paper,recorded:row.recorded,effective:eff};
    Object.assign(row,{stage:'已发布',effective:eff,publishedAt:nowStr});
    const stu=state.students.find(s=>s.id===row.studentId);
    if(stu)notify(state,[stu],course.id,`重修成绩已发布：${course.name}`,`《${course.name}》重修成绩已发布（记载 ${row.recorded} 分，有效总评 ${eff.toFixed(1)} 分）${eff>=60?'，已补回课程学分！':'，仍未达到及格线。'}`,nowStr,uidFn,user.name);
    return `${row.id} 重修发布 ${eff}`;
  }

  throw Error('未知学业支持操作');
}
