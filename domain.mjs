import {Queue, topologicalSort, defaultWeights} from './algorithms.mjs';
export const collections=['students','teachers','courses','grades','assignments','submissions','attendance','records','questions','notices','deliveries','audit'];
export const roles={admin:'教务管理员',teacher:'任课教师',student:'学生'};
export function now(){return new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,16);}
export function uid(prefix){return prefix+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
export function can(user,type){if(user.role==='admin')return true;if(user.role==='teacher')return !['student.save','teacher.save','course.save','delete','reset'].includes(type);return ['submission.save','question.save','checkin.sign'].includes(type);}
export function visibleState(state,user){
  const out=structuredClone(state);
  out.lessons??=[];
  out.checkins??=[];
  if(user.role==='admin')return out;
  const teacher=user.role==='teacher', own=user.id;
  out.courses=out.courses.filter(c=>c[teacher?'teacherIds':'studentIds'].includes(own));
  const ids=new Set(out.courses.map(c=>c.id));
  const students=new Set(teacher?out.courses.flatMap(c=>c.studentIds):[own]);
  const teachers=new Set(out.courses.flatMap(c=>c.teacherIds));
  if(teacher)teachers.add(own);
  for(const [kind,allowed] of [['students',students],['teachers',teachers]]){
    out[kind]=out[kind].filter(x=>allowed.has(x.id));
    for(const person of out[kind])if(person.id!==own){delete person.email;delete person.phone;}
  }
  for(const c of out.courses){
    c.prerequisites=c.prerequisites.filter(cid=>ids.has(cid));
    if(!teacher){c.enrollmentCount=c.studentIds.length;c.studentIds=[own];delete c.individualIds;}
  }
  for(const kind of ['assignments','lessons','grades','questions','attendance','checkins'])
    out[kind]=out[kind].filter(x=>ids.has(x.courseId)&&(!x.studentId||students.has(x.studentId)));
  const assignments=new Set(out.assignments.map(a=>a.id));
  out.submissions=out.submissions.filter(x=>assignments.has(x.assignmentId)&&students.has(x.studentId));
  out.records=out.records.filter(x=>students.has(x.studentId));
  out.notices=out.notices.filter(x=>!x.courseId||ids.has(x.courseId));
  const courseNotices=new Set(out.notices.filter(x=>x.courseId).map(x=>x.id));
  out.deliveries=out.deliveries.filter(x=>x.recipientId===own||(teacher&&courseNotices.has(x.noticeId)));
  for(const row of out.deliveries)if(row.recipientId!==own){delete row.email;delete row.error;}
  out.audit=[];
  return out;
}
export function act(state,user,type,p){
  if(type==='batch.import'){
    if(user.role==='student'||(p.kind==='students'&&user.role!=='admin'))throw Error('没有导入权限');
    if(!['students','grades'].includes(p.kind)||!Array.isArray(p.rows)||p.rows.length<1||p.rows.length>1000)throw Error('每次可导入 1 至 1000 条学生或成绩记录');
    if(p.kind==='students'&&p.rows.some(row=>row.intent&&row.intent!=='create'))throw Error('导入学生仅支持新增');
    let out=structuredClone(state);for(const row of p.rows)out=act(out,user,p.kind==='students'?'student.save':'grade.save',row);return out;
  }
  if(!can(user,type))throw Error('当前账号没有此操作权限');
  const s=structuredClone(state),assert=(ok,msg)=>{if(!ok)throw Error(msg);},find=(kind,id)=>s[kind].find(x=>x.id===id),upsert=(kind,row)=>{const i=s[kind].findIndex(x=>x.id===row.id);if(i<0)s[kind].push(row);else s[kind][i]=row;},text=(v,n=200)=>{assert(typeof v==='string'&&v.trim().length>0&&v.length<=n,`请输入有效文本（不超过 ${n} 字）`);return v.trim();},num=(v,a,b)=>{assert(v!==null&&v!==undefined&&!(typeof v==='string'&&!v.trim()),'请输入有效数值');v=Number(v);assert(Number.isFinite(v)&&v>=a&&v<=b,`数值应在 ${a}–${b} 之间`);return v;},course=id=>{const c=find('courses',id);assert(c,'课程不存在');if(user.role==='teacher')assert(c.teacherIds.includes(user.id),'不能操作未任教的课程');return c;},student=id=>{assert(find('students',id),'学生不存在');},enrolled=(sid,cid)=>{student(sid);assert(course(cid).studentIds.includes(sid),'学生未选修该课程');};
  s.lessons??=[];
  s.checkins??=[];
  const profileKind={'student.save':'students','teacher.save':'teachers','course.save':'courses'}[type];
  if(profileKind){
    const id=text(p.id,24), old=find(profileKind,id),intent=p.intent||'create';
    assert(intent==='update'?old:intent==='create'&&!old,'编号已存在或编辑目标不存在');
    if(profileKind!=='courses'){
      assert(/^[A-Za-z0-9_-]+$/.test(id)&&id.toLowerCase()!=='admin','账号编号无效');
      assert(!['students','teachers'].some(k=>s[k].some(x=>x.id.toLowerCase()===id.toLowerCase()&&!(k===profileKind&&x===old))),'师生账号编号已占用');
    }
  }
  let detail='';
  if(type==='student.save'){const row={id:text(p.id,24),name:text(p.name,30),className:text(p.className,40),email:p.email||'',phone:p.phone||'',status:p.status||'在读'};assert(/^[A-Za-z0-9_-]+$/.test(row.id),'学号仅可包含字母数字下划线和连字符');const old=find('students',row.id);
    const peer=s.students.find(x=>x.className===row.className && x.year && x.major);
    row.year=String(p.year||peer?.year||old?.year||'');
    row.major=p.major||peer?.major||old?.major||'';
    assert(/^\d{4}$/.test(row.year),'请输入四位入学年份');
    row.major=text(row.major,50);
    assert(!peer||(row.year===peer.year&&row.major===peer.major),'同一班级的年级、专业须一致');
    upsert('students',row);
    for(const c of s.courses){
      const classes=c.classNames||[];
      if(classes.includes(row.className)&&!c.studentIds.includes(row.id))c.studentIds.push(row.id);
      else if(old&&classes.includes(old.className)&&!classes.includes(row.className)&&!c.individualIds?.includes(row.id)&&c.studentIds.includes(row.id)){
        assert(c.studentIds.length>20,'转班后原课程人数不足 20 人');
        c.studentIds=c.studentIds.filter(id=>id!==row.id);
      }
    }
    detail=row.name;}
  else if(type==='teacher.save'){upsert('teachers',{id:text(p.id,24),name:text(p.name,30),title:text(p.title,30),department:text(p.department,50),email:p.email||'',rating:num(p.rating,0,5)});detail=p.name;}
  else if(type==='course.save'){const c={id:text(p.id,24),name:text(p.name,60),credits:num(p.credits,0.5,10),teacherIds:p.teacherIds||[],studentIds:p.studentIds||[],progress:num(p.progress,0,100),room:text(p.room,60),schedule:text(p.schedule,60),description:p.description||'',prerequisites:p.prerequisites||[]};c.classNames=[...new Set(p.classNames||[])];
    assert(c.classNames.every(label=>s.students.some(x=>x.className===label)),'教学班级不存在');
    const members=s.students.filter(x=>c.classNames.includes(x.className)).map(x=>x.id);
    c.individualIds=[...new Set(p.individualIds??c.studentIds.filter(id=>!members.includes(id)))];
    c.studentIds=[...new Set([...members,...c.individualIds])];
    c.weights=find('courses',c.id)?.weights||defaultWeights;
    c.teacherIds=[...new Set(c.teacherIds)];
    assert(new Set(c.teacherIds).size>=3,'每门课程至少需要 3 名任课教师');assert(new Set(c.studentIds).size>=20,'每门课程至少需要 20 名学生');assert(c.teacherIds.every(id=>find('teachers',id))&&c.studentIds.every(id=>find('students',id)),'任课教师或学生不存在');upsert('courses',c);topologicalSort(s.courses);detail=c.name;}
  else if(type==='weights.save'){
    const c=course(p.courseId);
    const w=Object.fromEntries(Object.keys(defaultWeights).map(k=>[k,num(p[k],0,100)]));
    assert(Object.values(w).every(Number.isInteger)&&w.regular+w.midterm+w.final===100,'三项权重须为整数且合计 100%');
    c.weights=w;detail=c.name;
  }
  else if(['checkin.open','checkin.close','checkin.sign'].includes(type)){
    const c=course(p.courseId),date=now().slice(0,10),id=c.id+':'+date,entry=find('checkins',id);
    if(type==='checkin.sign'){
      assert(user.role==='student','仅学生可本人签到');enrolled(user.id,c.id);
      assert(entry?.open,'今日签到尚未开放或已结束');
      const rid=id+':'+user.id,prior=find('attendance',rid);
      assert(!prior||prior.signedAt,'已有考勤记录，请联系任课教师');
      if(!prior)upsert('attendance',{id:rid,courseId:c.id,date,studentId:user.id,status:'出勤',signedAt:now()});
    }else{
      assert(type==='checkin.open'||entry,'今日尚未发起签到');
      upsert('checkins',{id,courseId:c.id,date,open:type==='checkin.open',teacherId:user.id});
    }
    detail=id;
  }
  else if(type==='lesson.create'){
    const c=course(p.courseId),teacherId=user.role==='teacher'?user.id:p.teacherId;
    assert(c.teacherIds.includes(teacherId),'授课人须为任课教师');
    assert(/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&!Number.isNaN(Date.parse(p.date))&&new Date(p.date).toISOString().slice(0,10)===p.date,'授课日期无效');
    s.lessons.push({id:uid('L'),courseId:c.id,date:p.date,teacherId,topic:text(p.topic,200)});
    detail=p.topic;
  }
  else if(type==='assignment.save'){if(p.id&&find('assignments',p.id))course(find('assignments',p.id).courseId);course(p.courseId);assert(!Number.isNaN(Date.parse(p.deadline)),'截止日期无效');upsert('assignments',{id:p.id||uid('A'),courseId:p.courseId,title:text(p.title,100),description:text(p.description,3000),deadline:p.deadline,maxScore:100,teacherId:user.role==='teacher'?user.id:course(p.courseId).teacherIds[0]});detail=p.title;}
  else if(type==='submission.save'){const a=find('assignments',p.assignmentId);assert(a,'作业不存在');const sid=user.role==='student'?user.id:p.studentId;enrolled(sid,a.courseId);assert(new Date()<=new Date(a.deadline+'+08:00'),'已超过提交截止时间');const id=`${a.id}:${sid}`,old=find('submissions',id);assert(old?.score==null,'已批改作业不可覆盖提交');upsert('submissions',{id,assignmentId:a.id,studentId:sid,content:text(p.content,10000),submittedAt:now(),score:null,feedback:''});detail=a.title;}
  else if(type==='grade.save'){enrolled(p.studentId,p.courseId);upsert('grades',{id:`${p.courseId}:${p.studentId}`,studentId:p.studentId,courseId:p.courseId,regular:num(p.regular,0,100),midterm:num(p.midterm,0,100),final:num(p.final,0,100)});detail=p.studentId;}
  else if(type==='submission.grade'){const row=find('submissions',p.id);assert(row,'提交不存在');course(find('assignments',row.assignmentId).courseId);row.score=num(p.score,0,100);row.feedback=text(p.feedback,2000);detail=p.id;}
  else if(type==='attendance.save'){const c=course(p.courseId);assert(/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&!Number.isNaN(Date.parse(p.date)),'日期无效');assert(Array.isArray(p.entries)&&p.entries.length>0,'没有考勤记录');for(const x of p.entries){enrolled(x.studentId,c.id);assert(['出勤','迟到','请假','缺勤'].includes(x.status),'考勤状态无效');upsert('attendance',{...find('attendance',`${c.id}:${p.date}:${x.studentId}`),id:`${c.id}:${p.date}:${x.studentId}`,courseId:c.id,date:p.date,studentId:x.studentId,status:x.status});}detail=`${p.date} ${p.entries.length} 条`;
  }
  else if(type==='record.save'){student(p.studentId);if(user.role==='teacher'){
    const allowed=new Set(s.courses.filter(c=>c.teacherIds.includes(user.id)).flatMap(c=>c.studentIds));
    const old=find('records',p.id);assert(allowed.has(p.studentId)&&(!old||allowed.has(old.studentId)),'仅可维护任教学生档案');
  }assert(['获奖','竞赛','学术交流','不良记录'].includes(p.type),'记录类型无效');upsert('records',{id:p.id||uid('R'),studentId:p.studentId,type:p.type,title:text(p.title,100),description:text(p.description,2000),date:text(p.date,10),severity:p.type==='不良记录'?num(p.severity,1,3):0});detail=p.title;}
  else if(type==='question.save'){const sid=user.role==='student'?user.id:p.studentId;enrolled(sid,p.courseId);upsert('questions',{id:uid('Q'),studentId:sid,courseId:p.courseId,title:text(p.title,100),content:text(p.content,3000),priority:num(p.priority,1,3),createdAt:now(),answer:'',teacherId:''});detail=p.title;}
  else if(type==='answer.save'){const q=find('questions',p.id);assert(q,'问题不存在');course(q.courseId);q.answer=text(p.answer,5000);q.teacherId=user.role==='teacher'?user.id:course(q.courseId).teacherIds[0];detail=q.title;}
  else if(type==='notice.save'){assert(user.role==='admin'||p.courseId,'全校通知仅限管理员');const c=p.courseId?course(p.courseId):null;assert(['站内','邮件','站内+邮件'].includes(p.channel),'通知渠道无效');const n={id:uid('N'),title:text(p.title,100),content:text(p.content,5000),courseId:p.courseId||'',channel:p.channel,createdAt:now(),author:user.name};s.notices.unshift(n);const q=new Queue();for(const person of [...s.students.filter(x=>!c||c.studentIds.includes(x.id)),...s.teachers.filter(x=>!c||c.teacherIds.includes(x.id))])for(const channel of (p.channel==='站内+邮件'?['站内','邮件']:[p.channel]))q.enqueue({id:uid('D'),noticeId:n.id,recipientId:person.id,recipient:person.name,email:person.email,channel,status:channel==='站内'?'已送达':'待配置',createdAt:now()});while(q.length)s.deliveries.push(q.dequeue());detail=n.title;}
  else if(type==='queue.process'){for(const d of s.deliveries)if((!p.id||p.id===d.id)&&(user.role==='admin'||s.courses.some(c=>c.teacherIds.includes(user.id)&&c.id===find('notices',d.noticeId)?.courseId))&&d.channel==='邮件'&&d.status==='待配置'){d.status='待配置';d.error='浏览器演示未连接邮件服务，请在本地后端配置 SMTP。';}detail='检查通知队列';}
  else if(type==='delete'){assert(['students','teachers','courses','assignments','records'].includes(p.collection),'不支持删除此类型');assert(find(p.collection,p.id),'条目不存在');if(p.collection==='teachers')assert(!s.courses.some(c=>c.teacherIds.includes(p.id)),'教师仍有关联课程，请先调整任课关系');if(p.collection==='courses')assert(!['grades','assignments','attendance','questions','lessons','notices','checkins'].some(k=>s[k].some(x=>x.courseId===p.id)),'课程仍有业务记录，不能删除');if(p.collection==='students'){assert(!s.courses.some(c=>c.studentIds.includes(p.id)&&c.studentIds.length<=20),'删除后课程学生人数不足 20 人');s.courses.forEach(c=>{c.studentIds=c.studentIds.filter(id=>id!==p.id);if(c.individualIds)c.individualIds=c.individualIds.filter(id=>id!==p.id);});for(const k of ['grades','submissions','attendance','records','questions'])s[k]=s[k].filter(x=>x.studentId!==p.id);}if(p.collection==='assignments')s.submissions=s.submissions.filter(x=>x.assignmentId!==p.id);s[p.collection]=s[p.collection].filter(x=>x.id!==p.id);detail=p.id;}
  else throw Error('未知操作');
  s.audit.unshift({id:uid('L'),time:now(),actor:user.name,action:type,detail});s.audit=s.audit.slice(0,500);return s;
}
