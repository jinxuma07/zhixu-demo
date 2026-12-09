export const MAX_FILE_BYTES = 1_048_576;
export const ALLOWED_EXTS = new Set([
  '.pdf','.png','.jpg','.jpeg','.webp','.txt','.md','.csv','.json',
  '.py','.js','.mjs','.html','.css','.c','.cpp','.java',
  '.doc','.docx','.ppt','.pptx','.zip',
]);
const ATTENDANCE_SCORE = {'出勤':100,'请假':100,'迟到':80,'缺勤':0};

function check(ok, msg){if(!ok)throw Error(msg);}
function cleanText(v, limit=200, label='文本'){
  check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=limit,`${label}长度应为 1 至 ${limit} 字`);
  return v.trim();
}
export function cleanUrl(v){
  if(!v)return '';
  check(typeof v==='string','链接格式无效');
  const url=v.trim();
  if(!url)return '';
  check(url.length<=500&&/^https?:\/\/[^\s]+$/i.test(url),'外部链接须以 http:// 或 https:// 开头');
  return url;
}
export function cleanAttachment(att){
  if(!att)return null;
  check(typeof att==='object','附件信息无效');
  const id=String(att.id||'').trim();
  const name=cleanText(att.name||'',160,'附件文件名');
  const ext=name.includes('.')?'.'+name.split('.').pop().toLowerCase():'';
  check(ALLOWED_EXTS.has(ext),`不支持的附件类型：${ext||'无后缀'}`);
  const size=Number(att.size||0);
  check(Number.isFinite(size)&&size>0&&size<=MAX_FILE_BYTES,'附件大小须不超过 1 MB');
  const mime=String(att.mime||'application/octet-stream').slice(0,120);
  const out={id,name,mime,size:Math.round(size)};
  if(att.inlineText!==undefined&&att.inlineText!==null){
    check(typeof att.inlineText==='string'&&att.inlineText.length<=20000,'内置预览文本超限');
    out.inlineText=att.inlineText;
  }
  return out;
}

export function validateQuestions(questions){
  check(Array.isArray(questions)&&questions.length>=1&&questions.length<=50,'测验需包含 1 至 50 道题目');
  const out=[], seen=new Set();
  questions.forEach((q,idx)=>{
    check(q&&typeof q==='object',`第 ${idx+1} 题格式无效`);
    const qid=String(q.id||`q${idx+1}`).trim();
    check(qid&&!seen.has(qid),'题目编号重复');seen.add(qid);
    check(['single','multiple','judge'].includes(q.type),`第 ${idx+1} 题题型无效`);
    const prompt=cleanText(q.prompt||'',1000,`第 ${idx+1} 题题干`);
    let options;
    if(q.type==='judge')options=['正确','错误'];
    else{
      check(Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6,`第 ${idx+1} 题需提供 2 至 6 个选项`);
      options=q.options.map(o=>cleanText(o,300,`第 ${idx+1} 题选项`));
    }
    check(Array.isArray(q.answer)&&q.answer.length>=1,`第 ${idx+1} 题须设置标准答案`);
    const ans=[...new Set(q.answer.map(Number))].sort((a,b)=>a-b);
    check(ans.every(i=>Number.isInteger(i)&&i>=0&&i<options.length),`第 ${idx+1} 题答案索引越界`);
    if(q.type==='single'||q.type==='judge')check(ans.length===1,`第 ${idx+1} 题只能有 1 个正确选项`);
    const pts=Number(q.points);
    check(Number.isInteger(pts)&&pts>=1&&pts<=100,`第 ${idx+1} 题分值须为 1 至 100 的整数`);
    out.push({id:qid,type:q.type,prompt,options,answer:ans,points:pts,explanation:String(q.explanation||'').trim().slice(0,1000)});
  });
  return out;
}

export function maskQuizzesForStudent(quizzes, attempts, studentId){
  const done=new Set((attempts||[]).filter(a=>a.studentId===studentId).map(a=>a.quizId));
  return (quizzes||[]).filter(qz=>qz.published!==false).map(qz=>{
    if(done.has(qz.id))return qz;
    return {...qz,questions:(qz.questions||[]).map(({answer,explanation,...rest})=>rest)};
  });
}

export function computeRegularPreview(state, courseId, weights){
  const course=(state.courses||[]).find(c=>c.id===courseId);
  check(course,'课程不存在');
  const wa=Number(weights?.assignments??0), wq=Number(weights?.quizzes??0), wt=Number(weights?.attendance??0);
  check([wa,wq,wt].every(v=>Number.isInteger(v)&&v>=0&&v<=100)&&wa+wq+wt===100,'三项过程分权重须为整数且合计 100%');
  const aIds=(state.assignments||[]).filter(a=>a.courseId===courseId).map(a=>a.id);
  const qIds=(state.quizzes||[]).filter(q=>q.courseId===courseId&&q.published!==false).map(q=>q.id);
  const subMap=new Map((state.submissions||[]).map(s=>[`${s.assignmentId}:${s.studentId}`,s]));
  const attMap=new Map((state.quizAttempts||[]).map(a=>[`${a.quizId}:${a.studentId}`,a]));
  const gradeMap=new Map((state.grades||[]).filter(g=>g.courseId===courseId).map(g=>[g.studentId,g]));
  const locked=new Set((state.examCases||[]).filter(x=>x.courseId===courseId&&!['已驳回','已放弃'].includes(x.stage)).map(x=>x.studentId));
  const stuMap=new Map((state.students||[]).map(s=>[s.id,s]));
  const rows=[];
  for(const sid of course.studentIds||[]){
    const stu=stuMap.get(sid);if(!stu)continue;
    let assignAvg=null;
    if(aIds.length){
      const sum=aIds.reduce((acc,aid)=>{const sub=subMap.get(`${aid}:${sid}`);return acc+(sub&&sub.score!=null?Number(sub.score):0);},0);
      assignAvg=Math.round(sum/aIds.length*10)/10;
    }
    let quizAvg=null;
    if(qIds.length){
      const sum=qIds.reduce((acc,qid)=>{const att=attMap.get(`${qid}:${sid}`);return acc+(att?Number(att.percent):0);},0);
      quizAvg=Math.round(sum/qIds.length*10)/10;
    }
    const attRows=(state.attendance||[]).filter(a=>a.courseId===courseId&&a.studentId===sid);
    const attAvg=attRows.length?Math.round(attRows.reduce((acc,a)=>acc+(ATTENDANCE_SCORE[a.status]??0),0)/attRows.length*10)/10:null;
    const active=[];
    if(wa>0&&assignAvg!==null)active.push([wa,assignAvg]);
    if(wq>0&&quizAvg!==null)active.push([wq,quizAvg]);
    if(wt>0&&attAvg!==null)active.push([wt,attAvg]);
    let computed=null;
    if(active.length){
      const totalW=active.reduce((s,[w])=>s+w,0);
      const val=active.reduce((s,[w,v])=>s+w*v,0)/totalW;
      computed=Math.floor(val*10+0.5)/10;
    }
    const g=gradeMap.get(sid);
    rows.push({studentId:sid,studentName:stu.name,assignmentAvg:assignAvg,quizAvg,attendanceAvg:attAvg,oldRegular:g?g.regular:null,newRegular:computed,locked:locked.has(sid),hasGrade:Boolean(g)});
  }
  return rows;
}

export function applyCoursework(state, user, action, p, nowStr, uidFn){
  const role=user.role;
  for(const k of ['resources','quizzes','quizAttempts'])state[k]??=[];
  const getCourse=cid=>{
    const c=state.courses.find(x=>x.id===cid);check(c,'课程不存在');
    if(role==='teacher')check(c.teacherIds.includes(user.id),'不能操作未任教的课程');
    return c;
  };
  if(action==='resource.save'){
    check(role==='admin'||role==='teacher','仅管理员或任课教师可发布课件资料');
    const old=state.resources.find(x=>x.id===p.id);
    if(old)getCourse(old.courseId);
    const c=getCourse(p.courseId);
    const kind=p.kind||'text';
    check(['text','file','link'].includes(kind),'资料类型无效');
    const chapter=cleanText(p.chapter||'课程资料',60,'章节名称');
    const title=cleanText(p.title||'',100,'资料标题');
    let content='', url='', attachment=null;
    if(kind==='text')content=cleanText(p.content||'',20000,'课件正文');
    else if(kind==='link'){url=cleanUrl(p.url||'');check(url,'请填写有效的外部链接');content=String(p.content||'').trim().slice(0,2000);}
    else{attachment=cleanAttachment(p.attachment);check(attachment,'请先上传不超过 1 MB 的附件');content=String(p.content||'').trim().slice(0,2000);}
    const row={id:old?old.id:uidFn('RES'),courseId:c.id,chapter,title,kind,content,url,attachment,authorId:old?old.authorId:user.id,authorName:old?old.authorName:user.name,createdAt:old?old.createdAt:nowStr,updatedAt:nowStr};
    state.resources=state.resources.filter(x=>x.id!==row.id);
    state.resources.unshift(row);
    return title;
  }
  if(action==='resource.delete'){
    check(role==='admin'||role==='teacher','仅管理员或任课教师可删除课件资料');
    const row=state.resources.find(x=>x.id===p.id);check(row,'课件资料不存在');
    getCourse(row.courseId);
    state.resources=state.resources.filter(x=>x.id!==row.id);
    return row.title;
  }
  if(action==='submission.return'){
    check(role==='admin'||role==='teacher','仅教师或教务可退回重交');
    const row=state.submissions.find(x=>x.id===p.id);check(row,'提交记录不存在');
    const assignment=state.assignments.find(a=>a.id===row.assignmentId);check(assignment,'作业不存在');
    const c=getCourse(assignment.courseId);
    const feedback=cleanText(p.feedback||'',2000,'退回修改意见');
    const grace=String(p.graceUntil||'').trim();
    if(grace)check(!Number.isNaN(Date.parse(grace+'+08:00')),'宽限截止时间无效');
    const history=[...(row.history||[]),{revision:Number(row.revision||1),submittedAt:row.submittedAt||'',content:row.content||'',link:row.link||'',attachment:row.attachment||null,status:'需修改',feedback,returnedAt:nowStr,returnedBy:user.name}];
    Object.assign(row,{status:'需修改',score:null,feedback,graceUntil:grace,returnedAt:nowStr,history});
    const stu=state.students.find(s=>s.id===row.studentId);
    if(stu){
      const nid=uidFn('N');
      state.notices.unshift({id:nid,title:`作业退回修改：${assignment.title}`,content:`《${c.name}》作业「${assignment.title}」已被 ${user.name} 退回重交。意见：${feedback}${grace?'（宽限截止：'+grace.replace('T',' ')+'）':''}`,courseId:c.id,channel:'站内',createdAt:nowStr,author:user.name});
      state.deliveries.push({id:uidFn('D'),noticeId:nid,recipientId:stu.id,recipient:stu.name,email:stu.email||'',channel:'站内',status:'已送达',createdAt:nowStr});
    }
    return `退回重交 ${row.id}`;
  }
  if(action==='quiz.save'){
    check(role==='admin'||role==='teacher','仅管理员或任课教师可发布测验');
    const old=state.quizzes.find(x=>x.id===p.id);
    if(old)getCourse(old.courseId);
    const c=getCourse(p.courseId);
    const title=cleanText(p.title||'',100,'测验标题');
    const description=String(p.description||'').trim().slice(0,2000);
    const duration=Number(p.durationMinutes??15);
    check(Number.isInteger(duration)&&duration>=1&&duration<=180,'作答时长须为 1 至 180 分钟整数');
    const deadline=String(p.deadline||'').trim();
    check(!Number.isNaN(Date.parse(deadline+'+08:00')),'测验截止时间无效');
    const questions=validateQuestions(p.questions);
    const published=p.published!==false;
    if(old&&state.quizAttempts.some(a=>a.quizId===old.id))check(questions.length===old.questions.length,'已有学生提交答卷，不可增删题目数量');
    const row={id:old?old.id:uidFn('QZ'),courseId:c.id,title,description,durationMinutes:duration,deadline,published,teacherId:old?old.teacherId:(role==='teacher'?user.id:c.teacherIds[0]),createdAt:old?old.createdAt:nowStr,questions};
    state.quizzes=state.quizzes.filter(x=>x.id!==row.id);
    state.quizzes.unshift(row);
    return title;
  }
  if(action==='quiz.delete'){
    check(role==='admin'||role==='teacher','仅管理员或任课教师可删除测验');
    const row=state.quizzes.find(x=>x.id===p.id);check(row,'测验不存在');
    getCourse(row.courseId);
    state.quizzes=state.quizzes.filter(x=>x.id!==row.id);
    state.quizAttempts=state.quizAttempts.filter(x=>x.quizId!==row.id);
    return row.title;
  }
  if(action==='quiz.submit'){
    check(role==='student','仅学生可参加随堂测验');
    const qz=state.quizzes.find(x=>x.id===p.quizId);check(qz&&qz.published!==false,'测验不存在或尚未发布');
    const c=state.courses.find(x=>x.id===qz.courseId);check(c&&c.studentIds.includes(user.id),'未选修该课程，无法作答');
    check(nowStr.replace(' ','T')<=qz.deadline,'已超过测验截止时间');
    const aid=`${qz.id}:${user.id}`;
    check(!state.quizAttempts.some(x=>x.id===aid),'已完成本次测验，不能重复提交');
    check(p.answers&&typeof p.answers==='object','答卷格式无效');
    let earnedTotal=0, maxTotal=0;
    const details=[], cleanAnswers={};
    for(const q of qz.questions){
      maxTotal+=q.points;
      let chosen=p.answers[q.id]??[];
      if(!Array.isArray(chosen))chosen=[chosen];
      const norm=[...new Set(chosen.map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<q.options.length))].sort((a,b)=>a-b);
      cleanAnswers[q.id]=norm;
      const expected=[...q.answer].sort((a,b)=>a-b);
      const ok=norm.length===expected.length&&norm.every((v,i)=>v===expected[i]);
      const earned=ok?q.points:0;
      earnedTotal+=earned;
      details.push({questionId:q.id,correct:ok,earned,points:q.points});
    }
    const percent=maxTotal?Math.floor((earnedTotal/maxTotal*100)*10+0.5)/10:0;
    state.quizAttempts.push({id:aid,quizId:qz.id,courseId:qz.courseId,studentId:user.id,answers:cleanAnswers,score:earnedTotal,maxScore:maxTotal,percent,submittedAt:nowStr,details});
    return `${qz.title} (${percent}%)`;
  }
  if(action==='grades.sync_regular'){
    check(role==='admin'||role==='teacher','仅管理员或任课教师可核算平时分');
    const c=getCourse(p.courseId);
    const preview=computeRegularPreview(state,p.courseId,p.weights||{});
    const gradeMap=new Map(state.grades.map(g=>[g.id,g]));
    let updated=0;
    for(const row of preview){
      if(row.locked||row.newRegular===null||!row.hasGrade)continue;
      const g=gradeMap.get(`${p.courseId}:${row.studentId}`);
      if(g){g.regular=row.newRegular;updated++;}
    }
    check(updated>0,'当前课程暂无可回填的过程分记录（需有作业/测验/考勤数据及未锁定成绩）');
    return `${c.name} 已核算回填 ${updated} 人平时分`;
  }
  throw Error('未知课堂教学操作');
}
