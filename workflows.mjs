import {courseSlots, effectiveTotal} from './scheduling.mjs';
import {cleanAttachment} from './coursework.mjs';
import {finalScore} from './algorithms.mjs';

export const LEAVE_TYPES = ['病假','事假','公假'];
export const APPEAL_FIELDS = ['regular','midterm','final','examPaper'];
export const APPEAL_FIELD_LABELS = {regular:'平时分',midterm:'期中分',final:'期末分',examPaper:'补缓考卷面分'};

function check(ok, msg){if(!ok)throw Error(msg);}
function cleanText(v, max=500, label='内容'){
  check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=max,`${label}长度应为 1 至 ${max} 字`);
  return v.trim();
}
function parseDate(s){
  check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s.trim()),'日期格式应为 YYYY-MM-DD');
  const [y,m,d]=s.trim().split('-').map(Number);
  const dt=new Date(Date.UTC(y,m-1,d));
  check(dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d,'日期无效');
  return dt;
}
function formatDate(dt){return dt.toISOString().slice(0,10);}
function regularTotal(grade, course){
  if(grade.examStatus&&grade.examStatus!=='正常')return 0;
  return finalScore(grade, course?.weights);
}
function notify(state, student, courseId, title, content, nowStr, uidFn, author){
  const nid=uidFn('N');
  state.notices.unshift({id:nid,title,content,courseId:courseId||'',channel:'站内',createdAt:nowStr,author});
  state.deliveries.push({id:uidFn('D'),noticeId:nid,recipientId:student.id,recipient:student.name,email:student.email||'',channel:'站内',status:'已送达',createdAt:nowStr});
}

export function resolveLeaveSessions(state, studentId, mode, courseId, startStr, endStr){
  const startD=parseDate(startStr), endD=parseDate(endStr);
  check(startD<=endD,'请假开始日期不能晚于结束日期');
  const days=Math.round((endD-startD)/86400000)+1;
  check(days>=1&&days<=30,'单次请假天数须在 1 至 30 天之间');
  const enrolled=(state.courses||[]).filter(c=>(c.studentIds||[]).includes(studentId));
  if(mode==='course'){
    const c=enrolled.find(x=>x.id===courseId);
    check(c,'学生未选修该课程');
    return {sessions:[[c.id,formatDate(startD)]],courseIds:[c.id],days:1};
  }
  check(mode==='range','请假方式无效');
  const sessions=[], seen=new Set(), courseIds=[];
  for(let t=startD.getTime();t<=endD.getTime();t+=86400000){
    const cur=new Date(t);
    const wd=cur.getUTCDay()===0?7:cur.getUTCDay();
    const dStr=formatDate(cur);
    for(const c of enrolled){
      if(courseSlots(c).some(slot=>slot.day===wd)){
        const key=`${c.id}|${dStr}`;
        if(!seen.has(key)){
          seen.add(key);
          sessions.push([c.id,dStr]);
          if(!courseIds.includes(c.id))courseIds.push(c.id);
        }
      }
    }
  }
  check(sessions.length>0,'所选日期区间内没有已排课的课程');
  return {sessions,courseIds,days};
}

function applyLeaveAttendance(state, req){
  const {sessions}=resolveLeaveSessions(state,req.studentId,req.mode,req.courseId||'',req.startDate,req.endDate);
  const attMap=new Map(state.attendance.map(a=>[a.id,a]));
  const affected=[];
  let fixed=0;
  for(const [cid,dStr] of sessions){
    const rid=`${cid}:${dStr}:${req.studentId}`;
    const old=attMap.get(rid);
    const prev=old?.status||'';
    if(prev==='缺勤')fixed++;
    const row={...(old||{}),id:rid,studentId:req.studentId,courseId:cid,date:dStr,status:'请假',leaveId:req.id};
    state.attendance=state.attendance.filter(x=>x.id!==rid);
    state.attendance.push(row);
    attMap.set(rid,row);
    affected.push({courseId:cid,date:dStr,previousStatus:prev,newStatus:'请假'});
  }
  req.affectedRecords=affected;
  return {count:affected.length,fixed};
}

export function applyWorkflow(state, user, action, p, nowStr, uidFn){
  const role=user.role;
  state.leaveRequests??=[];
  state.gradeAppeals??=[];

  if(action==='leave.submit'){
    check(role==='student','仅学生可提交本人请假申请');
    const sid=user.id;
    const stu=state.students.find(s=>s.id===sid);check(stu,'学生不存在');
    const mode=p.mode||'course', ltype=p.type||'事假';
    check(LEAVE_TYPES.includes(ltype),'请选择有效的请假类型');
    const startDate=String(p.startDate||'').trim();
    const endDate=mode==='course'?startDate:String(p.endDate||'').trim();
    const courseId=mode==='course'?String(p.courseId||'').trim():'';
    const {sessions,courseIds,days}=resolveLeaveSessions(state,sid,mode,courseId,startDate,endDate);
    const reason=cleanText(p.reason||'',500,'请假事由');
    const material=String(p.material||'').trim().slice(0,500);
    const attachment=p.attachment?cleanAttachment(p.attachment):null;
    const req={id:uidFn('LV'),studentId:sid,mode,courseId,courseIds,startDate,endDate,days,sessionCount:sessions.length,type:ltype,reason,material,attachment,stage:'待教师审批',createdAt:nowStr,reviews:[],affectedRecords:[]};
    state.leaveRequests.unshift(req);
    return `${ltype} ${days} 天（${sessions.length} 次课）`;
  }

  if(action==='leave.cancel'){
    check(role==='student','仅学生可撤回本人请假申请');
    const req=state.leaveRequests.find(x=>x.id===p.id);
    check(req&&req.studentId===user.id,'请假记录不存在');
    check(['待教师审批','待教务终审'].includes(req.stage),'仅可撤回审批中的请假申请');
    req.stage='已撤回';req.cancelledAt=nowStr;
    return req.id;
  }

  if(action==='leave.review'){
    const req=state.leaveRequests.find(x=>x.id===p.id);check(req,'请假申请不存在');
    const decision=p.decision;check(['通过','驳回'].includes(decision),'请选择审批结论');
    const opinion=cleanText(p.opinion||'',500,'审批意见');
    const stu=state.students.find(s=>s.id===req.studentId);
    const primaryCourse=req.courseId||req.courseIds?.[0]||'';
    if(req.stage==='待教师审批'){
      check(role==='teacher','当前环节须由任课教师审批');
      const taught=new Set(state.courses.filter(c=>c.teacherIds.includes(user.id)).map(c=>c.id));
      check((req.courseIds||[]).some(cid=>taught.has(cid)),'无权审批非本人任教课程的请假单');
      (req.reviews??=[]).push({by:user.id,byName:user.name,role:'teacher',time:nowStr,decision,opinion});
      if(decision==='驳回'){
        req.stage='已驳回';
        if(stu)notify(state,stu,primaryCourse,'请假申请已驳回',`你提交的 ${req.type}（${req.startDate} 至 ${req.endDate}）已被 ${user.name} 驳回。意见：${opinion}`,nowStr,uidFn,user.name);
      }else if(req.mode==='course'||req.days<=2){
        req.stage='已通过';
        const {count,fixed}=applyLeaveAttendance(state,req);
        if(stu)notify(state,stu,primaryCourse,'请假申请已通过（考勤已同步）',`你提交的 ${req.type}（${req.startDate} 至 ${req.endDate}）已获 ${user.name} 批准，系统已自动写入 ${count} 条「请假」考勤${fixed?`（其中更正原缺勤 ${fixed} 条）`:''}。`,nowStr,uidFn,user.name);
      }else{
        req.stage='待教务终审';
      }
      return `${req.id} ${req.stage}`;
    }
    if(req.stage==='待教务终审'){
      check(role==='admin','长假终审须由教务管理员处理');
      (req.reviews??=[]).push({by:user.id,byName:user.name,role:'admin',time:nowStr,decision,opinion});
      if(decision==='驳回'){
        req.stage='已驳回';
        if(stu)notify(state,stu,primaryCourse,'长假终审已驳回',`你提交的 ${req.days} 天 ${req.type}（${req.startDate} 至 ${req.endDate}）未通过教务终审。意见：${opinion}`,nowStr,uidFn,user.name);
      }else{
        req.stage='已通过';
        const {count,fixed}=applyLeaveAttendance(state,req);
        if(stu)notify(state,stu,primaryCourse,'长假终审已通过（考勤已同步）',`你提交的 ${req.days} 天 ${req.type}（${req.startDate} 至 ${req.endDate}）已通过教务终审，系统已自动同步 ${count} 条「请假」考勤${fixed?`（其中更正原缺勤 ${fixed} 条）`:''}。`,nowStr,uidFn,user.name);
      }
      return `${req.id} ${req.stage}`;
    }
    throw Error('该请假申请已办结，不可重复审批');
  }

  if(action==='appeal.submit'){
    check(role==='student','仅学生可发起本人成绩复核申诉');
    const sid=user.id, cid=String(p.courseId||'').trim();
    const course=state.courses.find(c=>c.id===cid);check(course&&course.studentIds.includes(sid),'未选修该课程');
    const field=p.field;check(APPEAL_FIELDS.includes(field),'请选择有效的复核分项');
    const grade=state.grades.find(g=>g.courseId===cid&&g.studentId===sid);check(grade,'该课程暂无成绩记录，无法发起复核');
    check(!state.gradeAppeals.some(a=>a.courseId===cid&&a.studentId===sid&&['待教师核查','待教务终审'].includes(a.stage)),'该课程已有进行中的成绩复核申诉，请等待办结');
    let oldScore;
    if(field==='examPaper'){
      check(Boolean(grade.examResult),'该课程尚未发布补缓考成绩');
      oldScore=Number(grade.examResult.paper);
    }else{
      check(grade[field]!==null&&grade[field]!==undefined,`该课程没有可复核的${APPEAL_FIELD_LABELS[field]}`);
      oldScore=Number(grade[field]);
    }
    const reason=cleanText(p.reason||'',500,'复核理由');
    state.gradeAppeals.unshift({id:uidFn('GA'),courseId:cid,studentId:sid,field,oldScore,proposedScore:null,reason,stage:'待教师核查',createdAt:nowStr,reviews:[]});
    return `${course.name} ${APPEAL_FIELD_LABELS[field]} 复核`;
  }

  if(action==='appeal.cancel'){
    check(role==='student','仅学生可撤回本人申诉');
    const row=state.gradeAppeals.find(x=>x.id===p.id);check(row&&row.studentId===user.id,'申诉单不存在');
    check(row.stage==='待教师核查','仅可在教师核查前撤回申诉');
    row.stage='已撤回';row.cancelledAt=nowStr;
    return row.id;
  }

  if(action==='appeal.review'){
    const row=state.gradeAppeals.find(x=>x.id===p.id);check(row,'成绩复核申诉单不存在');
    const course=state.courses.find(c=>c.id===row.courseId);check(course,'关联课程不存在');
    const stu=state.students.find(s=>s.id===row.studentId);
    const opinion=cleanText(p.opinion||'',500,'复核意见');
    const label=APPEAL_FIELD_LABELS[row.field]||row.field;
    if(row.stage==='待教师核查'){
      check(role==='teacher'&&course.teacherIds.includes(user.id),'仅任课教师可进行成绩初核');
      const decision=p.decision;check(['维持原分','建议改分'].includes(decision),'请选择核查结论');
      if(decision==='维持原分'){
        (row.reviews??=[]).push({by:user.id,byName:user.name,role:'teacher',time:nowStr,decision,opinion});
        row.stage='维持原分';row.resolvedAt=nowStr;
        if(stu)notify(state,stu,course.id,`成绩复核结果：${course.name}`,`你对《${course.name}》${label}（${row.oldScore} 分）的复核申请已由 ${user.name} 核查，结论为「维持原分」。说明：${opinion}`,nowStr,uidFn,user.name);
      }else{
        check(p.proposedScore!==null&&p.proposedScore!==undefined&&p.proposedScore!=='','请填写建议修改后的分数');
        let proposed=Number(p.proposedScore);
        check(Number.isFinite(proposed)&&proposed>=0&&proposed<=100&&proposed!==Number(row.oldScore),'建议新分须在 0 至 100 之间且与原分不同');
        proposed=Math.floor(proposed*10+0.5)/10;
        row.proposedScore=proposed;
        (row.reviews??=[]).push({by:user.id,byName:user.name,role:'teacher',time:nowStr,decision,opinion,proposedScore:proposed});
        row.stage='待教务终审';
      }
      return `${row.id} ${row.stage}`;
    }
    if(row.stage==='待教务终审'){
      check(role==='admin','仅教务管理员可终审改分');
      const decision=p.decision;check(['批准改分','驳回'].includes(decision),'请选择终审结论');
      (row.reviews??=[]).push({by:user.id,byName:user.name,role:'admin',time:nowStr,decision,opinion});
      if(decision==='驳回'){
        row.stage='已驳回';row.resolvedAt=nowStr;
        if(stu)notify(state,stu,course.id,`成绩复核终审结果：${course.name}`,`你对《${course.name}》${label}的改分建议未获教务终审批准，维持原分 ${row.oldScore}。意见：${opinion}`,nowStr,uidFn,user.name);
      }else{
        const grade=state.grades.find(g=>g.courseId===row.courseId&&g.studentId===row.studentId);check(grade,'原成绩记录不存在');
        const newScore=Number(row.proposedScore);
        if(row.field==='examPaper'){
          check(Boolean(grade.examResult),'补缓考成绩记录缺失');
          const er=grade.examResult;
          er.paper=newScore;
          if(er.kind==='补考'){
            er.recorded=Math.min(60,newScore);
            er.effective=Math.max(regularTotal(grade,course),er.recorded);
          }else{
            const w=course.weights?.regular??30;
            er.recorded=Math.floor((grade.regular*w+newScore*(100-w))/10+0.5)/10;
            er.effective=er.recorded;
          }
          const ec=(state.examCases||[]).find(x=>x.id===grade.id);
          if(ec)Object.assign(ec,{paper:newScore,recorded:er.recorded,effective:er.effective});
        }else{
          grade[row.field]=newScore;
          if(grade.examResult?.kind==='补考')grade.examResult.effective=Math.max(regularTotal(grade,course),grade.examResult.recorded);
          const ec=(state.examCases||[]).find(x=>x.id===grade.id&&x.kind==='补考');
          if(ec&&ec.stage==='待确认'){
            const newReg=regularTotal(grade,course);
            ec.original=newReg;
            if(newReg>=60){ec.stage='已驳回';ec.opinion='成绩复核改分后已及格，无需补考';}
          }
        }
        const newEff=effectiveTotal(grade,course);
        row.stage='已改分';row.resolvedAt=nowStr;row.newEffective=newEff;
        if(stu)notify(state,stu,course.id,`成绩复核改分生效：${course.name}`,`《${course.name}》${label}已由 ${row.oldScore} 更正为 ${newScore}，最新有效总评为 ${newEff.toFixed(1)} 分。意见：${opinion}`,nowStr,uidFn,user.name);
      }
      return `${row.id} ${row.stage}`;
    }
    throw Error('该成绩复核单已办结');
  }

  throw Error('未知审批操作');
}
