import {Queue, finalScore} from './algorithms.mjs';

export const DAYS = [[1,'周一'],[2,'周二'],[3,'周三'],[4,'周四'],[5,'周五']];
export const DAY_NAME = Object.fromEntries(DAYS);
const NAME_DAY = Object.fromEntries(DAYS.map(([d,n])=>[n,d]));

export const PERIODS = [
  [1,'第 1–2 节','08:00–09:40'],
  [2,'第 3–4 节','10:00–11:40'],
  [3,'第 5–6 节','14:00–15:40'],
  [4,'第 7–8 节','16:00–17:40'],
  [5,'第 9–10 节','19:00–20:40'],
];
export const PERIOD_TIME = Object.fromEntries(PERIODS.map(([p,,t])=>[p,t]));
export const PERIOD_LABEL = Object.fromEntries(PERIODS.map(([p,l])=>[p,l]));
const TIME_PERIOD = Object.fromEntries(PERIODS.flatMap(([p,,t])=>[[t,p],[t.replace('–','-'),p]]));

export const DEFAULT_WINDOW = {
  id: 'default',
  open: true,
  startAt: '2026-09-01T08:00',
  endAt: '2027-02-28T23:59',
};

function check(ok, message){if(!ok)throw Error(message);}

export function parseSchedule(schedule){
  if(typeof schedule!=='string'||!schedule.trim())return [];
  const seen=new Set(), slots=[];
  for(const part of schedule.trim().split(/[/,，;；]+/)){
    const m=part.match(/(周[一二三四五])\s*(\d{2}:\d{2}\s*[–\-]\s*\d{2}:\d{2})/);
    if(!m)continue;
    const day=NAME_DAY[m[1]];
    const span=m[2].replace(/\s+/g,'').replace('-','–');
    const period=TIME_PERIOD[span];
    const key=`${day}:${period}`;
    if(day&&period&&!seen.has(key)){seen.add(key);slots.push({day,period});}
  }
  return slots.sort((a,b)=>a.day-b.day||a.period-b.period);
}

export function formatSlots(slots){
  const seen=new Set(), list=[];
  for(const x of slots||[]){
    const d=Number(x.day), p=Number(x.period), k=`${d}:${p}`;
    if(DAY_NAME[d]&&PERIOD_TIME[p]&&!seen.has(k)){seen.add(k);list.push([d,p]);}
  }
  list.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return list.map(([d,p])=>`${DAY_NAME[d]} ${PERIOD_TIME[p]}`).join(' / ');
}

export function slotLabel(slot){return `${DAY_NAME[slot.day]||''} ${PERIOD_TIME[slot.period]||''}`.trim();}

export function normalizeSlots(slots, schedule=''){
  const raw=(Array.isArray(slots)&&slots.length)?slots:parseSchedule(schedule);
  if(!raw.length)return [];
  const seen=new Set(), out=[];
  for(const item of raw){
    check(item&&typeof item==='object','排课时段格式无效');
    const day=Number(item.day), period=Number(item.period);
    check(Boolean(DAY_NAME[day]&&PERIOD_TIME[period]),'排课星期或节次超出范围');
    const k=`${day}:${period}`;
    if(!seen.has(k)){seen.add(k);out.push({day,period});}
  }
  return out.sort((a,b)=>a.day-b.day||a.period-b.period);
}

export function courseSlots(course){return normalizeSlots(course?.slots, course?.schedule||'');}

export function overlappingSlots(a,b){
  const set=new Set(b.map(x=>`${x.day}:${x.period}`));
  return a.filter(x=>set.has(`${x.day}:${x.period}`));
}

export function effectiveTotal(grade, course){
  if(grade?.retakeResult)return grade.retakeResult.effective;
  if(grade?.examResult)return grade.examResult.effective;
  if(grade?.examStatus&&grade.examStatus!=='正常')return 0;
  return finalScore(grade, course?.weights);
}

export function detectCourseConflicts(state, candidate){
  const candSlots=courseSlots(candidate);
  if(!candSlots.length)return [];
  const candTeachers=new Set(candidate.teacherIds||[]);
  const candStudents=new Set(candidate.studentIds||[]);
  const candRoom=String(candidate.room||'').trim();
  const teacherNames=new Map((state.teachers||[]).map(t=>[t.id,t.name]));
  const studentNames=new Map((state.students||[]).map(s=>[s.id,s.name]));
  const conflicts=[];
  for(const other of state.courses||[]){
    if(other.id===candidate.id)continue;
    const overlap=overlappingSlots(candSlots, courseSlots(other));
    if(!overlap.length)continue;
    const slotText=overlap.map(slotLabel).join('、');
    if(candRoom&&String(other.room||'').trim()===candRoom){
      conflicts.push({kind:'教室冲突',courseId:other.id,courseName:other.name,slot:slotText,detail:`教室 ${candRoom} 在 ${slotText} 已被《${other.name}》(${other.id}) 占用`});
    }
    const sharedTeachers=(other.teacherIds||[]).filter(id=>candTeachers.has(id)).sort();
    if(sharedTeachers.length){
      const names=sharedTeachers.slice(0,3).map(id=>teacherNames.get(id)||id).join('、');
      conflicts.push({kind:'教师冲突',courseId:other.id,courseName:other.name,slot:slotText,detail:`任课教师 ${names} 在 ${slotText} 与《${other.name}》(${other.id}) 时间冲突`});
    }
    const sharedStudents=(other.studentIds||[]).filter(id=>candStudents.has(id)).sort();
    if(sharedStudents.length){
      const sample=sharedStudents.slice(0,3).map(id=>studentNames.get(id)||id).join('、');
      const suffix=sharedStudents.length>3?`等 ${sharedStudents.length} 人`:'';
      conflicts.push({kind:'学生冲突',courseId:other.id,courseName:other.name,slot:slotText,detail:`学生 ${sample}${suffix} 在 ${slotText} 与《${other.name}》(${other.id}) 上课时间冲突`});
    }
  }
  return conflicts;
}

export function studentTimeConflicts(state, studentId, targetCourse){
  const targetSlots=courseSlots(targetCourse);
  if(!targetSlots.length)return [];
  const hits=[];
  for(const c of state.courses||[]){
    if(c.id===targetCourse.id||!(c.studentIds||[]).includes(studentId))continue;
    const overlap=overlappingSlots(targetSlots, courseSlots(c));
    if(overlap.length)hits.push({courseId:c.id,courseName:c.name,slot:overlap.map(slotLabel).join('、')});
  }
  return hits;
}

export function missingPrerequisites(state, studentId, targetCourse){
  const prereqs=targetCourse.prerequisites||[];
  if(!prereqs.length)return [];
  const coursesById=new Map((state.courses||[]).map(c=>[c.id,c]));
  const gradesByCid=new Map((state.grades||[]).filter(g=>g.studentId===studentId).map(g=>[g.courseId,g]));
  const missing=[];
  for(const cid of prereqs){
    const course=coursesById.get(cid), grade=gradesByCid.get(cid);
    if(!course||!grade||effectiveTotal(grade,course)<60)missing.push({id:cid,name:course?.name||cid});
  }
  return missing;
}

export function getEnrollmentWindow(state){
  const row=(state.enrollmentWindows||[]).find(x=>x.id==='default');
  return {...DEFAULT_WINDOW,...(row||{})};
}

export function isWindowOpen(win, nowStr){
  if(!win?.open)return false;
  const moment=nowStr.replace(' ','T');
  return win.startAt<=moment&&moment<=win.endAt;
}

export function buildElectiveCatalog(state, user){
  const teacherNames=new Map((state.teachers||[]).map(t=>[t.id,t.name]));
  const courseNames=new Map((state.courses||[]).map(c=>[c.id,c.name]));
  const own=user.id, role=user.role;
  const catalog=[];
  for(const c of state.courses||[]){
    if((c.category||'必修')!=='选修')continue;
    const waitlist=[...(c.waitlist||[])];
    const enrolled=(c.studentIds||[]).includes(own);
    const item={
      id:c.id,name:c.name,category:'选修',credits:c.credits,room:c.room,schedule:c.schedule,slots:courseSlots(c),
      description:c.description||'',prerequisites:[...(c.prerequisites||[])],
      prerequisiteNames:(c.prerequisites||[]).map(pid=>courseNames.get(pid)||pid),
      teacherIds:[...c.teacherIds],teacherNames:c.teacherIds.map(tid=>teacherNames.get(tid)||tid),
      capacity:Number(c.capacity||Math.max(30,(c.studentIds||[]).length)),
      enrolledCount:(c.studentIds||[]).length,waitlistCount:waitlist.length,
      enrolled,waitlistPosition:waitlist.includes(own)?waitlist.indexOf(own)+1:0,
      missingPrereqs:role==='student'?missingPrerequisites(state,own,c):[],
      conflicts:role==='student'&&!enrolled?studentTimeConflicts(state,own,c):[],
    };
    if(role==='admin')item.waitlist=waitlist;
    catalog.push(item);
  }
  return catalog;
}

function notifyStudent(state, student, course, title, content, nowStr, uidFn){
  const notice={id:uidFn('N'),title,content,courseId:course.id,channel:'站内',createdAt:nowStr,author:'选课系统'};
  state.notices.unshift(notice);
  state.deliveries.push({id:uidFn('D'),noticeId:notice.id,recipientId:student.id,recipient:student.name,email:student.email||'',channel:'站内',status:'已送达',createdAt:nowStr});
}

export function applyEnrollment(state, user, action, p, nowStr, uidFn){
  const role=user.role;
  state.enrollmentWindows??=[{...DEFAULT_WINDOW}];
  if(action==='enrollment.window'){
    check(role==='admin','仅教务管理员可配置选课窗口');
    check(typeof p.open==='boolean','请选择选课开放状态');
    const re=/^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
    check(re.test(p.startAt)&&re.test(p.endAt)&&p.startAt<p.endAt,'选课开始时间须早于截止时间');
    state.enrollmentWindows=[{id:'default',open:p.open,startAt:p.startAt,endAt:p.endAt}];
    return `选课窗口${p.open?'已开放':'已关闭'}`;
  }
  const course=state.courses.find(c=>c.id===p.courseId);
  check(course,'课程不存在');
  check((course.category||'必修')==='选修','必修课程由教学班统一安排，不可自主选退');
  const sid=role==='student'?user.id:p.studentId;
  const student=state.students.find(s=>s.id===sid);
  check(student,'学生不存在');
  const win=getEnrollmentWindow(state);
  if(role==='student')check(isWindowOpen(win,nowStr),'当前不在选课开放时段内');
  else check(role==='admin','没有选课管理权限');

  const waitlist=[...(course.waitlist||[])];
  const capacity=Number(course.capacity||Math.max(30,course.studentIds.length));

  if(action==='enrollment.enroll'){
    check(!course.studentIds.includes(sid),'你已选修该课程');
    check(!waitlist.includes(sid),'你已在该课程的候补队列中');
    const missing=missingPrerequisites(state,sid,course);
    check(!missing.length,'未通过先修课程：'+missing.map(x=>x.name).join('、'));
    const conflicts=studentTimeConflicts(state,sid,course);
    check(!conflicts.length,'与已选课程时间冲突：'+conflicts.map(x=>`《${x.courseName}》(${x.slot})`).join('；'));
    if(course.studentIds.length<capacity){
      course.studentIds.push(sid);
      course.individualIds??=[];
      if(!course.individualIds.includes(sid))course.individualIds.push(sid);
      return `选课成功：${course.name}`;
    }
    waitlist.push(sid);
    course.waitlist=waitlist;
    return `课程已满，已进入候补第 ${waitlist.length} 位：${course.name}`;
  }
  if(action==='enrollment.drop'){
    if(waitlist.includes(sid)){
      course.waitlist=waitlist.filter(x=>x!==sid);
      return `已取消候补：${course.name}`;
    }
    check(course.studentIds.includes(sid),'未选修该课程');
    check(!state.grades.some(g=>g.courseId===course.id&&g.studentId===sid),'该课程已有成绩记录，不可退课');
    course.studentIds=course.studentIds.filter(x=>x!==sid);
    if(course.individualIds)course.individualIds=course.individualIds.filter(x=>x!==sid);
    let promotedName='';
    if(waitlist.length&&course.studentIds.length<capacity){
      const q=new Queue(waitlist);
      const remaining=[];
      let promoted=null;
      while(q.length){
        const cand=q.dequeue();
        if(!promoted){
          const candStudent=state.students.find(s=>s.id===cand);
          if(candStudent&&!course.studentIds.includes(cand)&&!studentTimeConflicts(state,cand,course).length&&!missingPrerequisites(state,cand,course).length){
            promoted=candStudent;
            continue;
          }
        }
        remaining.push(cand);
      }
      course.waitlist=remaining;
      if(promoted){
        course.studentIds.push(promoted.id);
        course.individualIds??=[];
        if(!course.individualIds.includes(promoted.id))course.individualIds.push(promoted.id);
        promotedName=promoted.name;
        notifyStudent(state,promoted,course,`候补递补成功：${course.name}`,`你候补的选修课《${course.name}》（${course.schedule} · ${course.room}）因空出名额已自动递补选课成功，请按时上课。`,nowStr,uidFn);
      }
    }
    return `退课成功：${course.name}`+(promotedName?`（已自动递补 ${promotedName}）`:'');
  }
  throw Error('未知选课操作');
}
