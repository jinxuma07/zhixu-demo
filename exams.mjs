import {finalScore} from './algorithms.mjs';

export function makeupEligible(g,c){
  return !!g && !g.examResult && (!g.examStatus||g.examStatus==='正常') && finalScore(g,c.weights)<60;
}
export function caseStatus(row,plan,moment){
  return row.stage==='待确认' && moment>=plan.confirmUntil?'逾期未确认':row.stage;
}
export function applyExam(s,u,action,p,time){
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const note=(v,max=500)=>{check(typeof v==='string' && v.trim() && v.trim().length<=max,'请填写有效说明');return v.trim();};
  const score=v=>{check(v!=null&&v!==''&&Number.isFinite(+v)&&+v>=0&&+v<=100,'请输入 0 至 100 的分数');return +v;};
  const c=s.courses.find(x=>x.id===p.courseId),role=u.role,moment=time.replace(' ','T');
  check(c&&(role!=='teacher'||c.teacherIds.includes(u.id)),'无权操作该课程');
  let plan=s.examPlans.find(x=>x.courseId===c.id);
  if(action==='exam.plan'){
    check(role==='admin','仅教务可发布考务安排');
    const keys=['regularAt','confirmFrom','confirmUntil','examAt'];
    check(keys.every(k=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p[k])&&Number.isFinite(Date.parse(p[k]+'+08:00'))),'考试时间无效');
    check(p.regularAt<=p.confirmFrom&&p.confirmFrom<p.confirmUntil&&p.confirmUntil<p.examAt,'请按正考、确认起止、补缓考的顺序安排时间');
    check(!s.examCases.some(x=>x.courseId===c.id&&['已确认','待发布','已发布'].includes(x.stage)),'已有确认记录，考务安排已锁定');
    if(!plan){plan={id:c.id,courseId:c.id};s.examPlans.push(plan);}
    for(const k of keys)plan[k]=p[k];
    plan.room=note(p.room,80);
    return;
  }
  check(plan,'教务尚未发布本课程的考务安排');
  const sid=role==='student'?u.id:p.studentId,id=c.id+':'+sid;
  check(c.studentIds.includes(sid),'学生未选修该教学班');
  let row=s.examCases.find(x=>x.id===id),g=s.grades.find(x=>x.id===id);
  function create(){if(!row){row={id,studentId:sid,courseId:c.id};s.examCases.push(row);}}
  if(action==='exam.defer'){
    check(role==='student'&&moment<plan.regularAt&&!g,'仅可在正考前为本人尚未记分的课程申请缓考');
    check(!row||row.stage==='已驳回','已有考务记录');create();
    Object.assign(row,{kind:'缓考',stage:'待教师核实',reason:note(p.reason),material:note(p.material),appliedAt:time});delete row.opinion;
  }else if(action==='exam.review'){
    check(row&&((row.stage==='待教师核实'&&role==='teacher')||(row.stage==='待教务审批'&&role==='admin')),'不在当前账号的审核环节');
    check(['通过','驳回'].includes(p.decision),'请选择审核结论');row.opinion=note(p.opinion);
    (row.reviews??=[]).push({by:u.id,time,decision:p.decision,opinion:row.opinion});
    row.stage=p.decision==='驳回'?'已驳回':role==='teacher'?'待教务审批':'待确认';
  }else if(action==='exam.confirm'){
    check(role==='student'&&plan.confirmFrom<=moment&&moment<plan.confirmUntil,'当前不在本人考试确认时段');
    if(!row||row.stage==='已驳回'){
      check(makeupEligible(g,c),'不具备补考资格');create();
      Object.assign(row,{kind:'补考',stage:'待确认',original:finalScore(g,c.weights)});
    }
    check(row.stage==='待确认'&&['参加','放弃'].includes(p.choice),'不能重复确认或修改决定');
    Object.assign(row,{stage:p.choice==='参加'?'已确认':'已放弃',confirmedAt:time});
  }else if(action==='exam.score'){
    check(role==='teacher'&&row&&['已确认','待发布'].includes(row.stage)&&moment>=plan.examAt,'仅任课教师可在考试开始后登分');
    check(['缺考','到考'].includes(p.attendance),'请选择到考情况');
    const absent=p.attendance==='缺考',paper=absent?0:score(p.paper);
    let recorded=Math.min(paper,60);
    if(row.kind==='缓考'){
      row.regular=absent?0:score(p.regular);row.regularWeight=c.weights?.regular??30;
      recorded=absent?0:Math.round((row.regular*row.regularWeight+paper*(100-row.regularWeight))/10)/10;
    }
    Object.assign(row,{stage:'待发布',attendance:p.attendance,paper,recorded,gradedBy:u.id});
  }else if(action==='exam.publish'){
    check(role==='admin'&&row?.stage==='待发布','仅教务可发布已录入的成绩');
    if(row.kind==='缓考'){
      check(!g,'该课程已有正考成绩，不能覆盖');
      g={id,studentId:sid,courseId:c.id,regular:row.regular,midterm:null,final:row.paper};s.grades.push(g);
    }else check(g,'缺少正考成绩');
    row.effective=row.kind==='补考'?Math.max(row.original,row.recorded):row.recorded;
    g.examResult={kind:row.kind,paper:row.paper,recorded:row.recorded,effective:row.effective};
    Object.assign(row,{stage:'已发布',publishedAt:time});
  }else throw Error('未知考务操作');
}
