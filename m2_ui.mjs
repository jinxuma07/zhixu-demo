import {computeRegularPreview} from './coursework.mjs';
import {uploadFile, fetchAttachmentBlob, formatBytes} from './storage.mjs';

let activeTimer = null;
export function clearQuizTimer(){if(activeTimer){clearInterval(activeTimer);activeTimer=null;}}

export function createM2UI(ctx){
  const {getState,getUser,isStaff,isAdmin,isBackend,getCsrf,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,field,selectField,today,deadlineDate,getFilters,openCourseDetail}=ctx;

  const findAttachment=(ref)=>{
    const s=getState();
    const [kind,id]=ref.split('|');
    if(kind==='res')return (s.resources||[]).find(x=>x.id===id)?.attachment;
    if(kind==='sub')return (s.submissions||[]).find(x=>x.id===id)?.attachment;
    if(kind==='leave')return (s.leaveRequests||[]).find(x=>x.id===id)?.attachment;
    if(kind==='hist'){
      const [,sid,idx]=ref.split('|');
      return (s.submissions||[]).find(x=>x.id===sid)?.history?.[Number(idx)]?.attachment;
    }
    return null;
  };

  async function downloadAttachment(ref){
    const att=findAttachment(ref);
    if(!att)return toast('附件不存在',true);
    const blob=await fetchAttachmentBlob(att,{backend:isBackend()});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=att.name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('已开始下载：'+att.name);
  }

  async function previewAttachment(ref){
    const att=findAttachment(ref);
    if(!att)return toast('附件不存在',true);
    const blob=await fetchAttachmentBlob(att,{backend:isBackend()});
    const mime=att.mime||blob.type||'';
    const isText=mime.startsWith('text/')||/\.(txt|md|py|js|mjs|json|csv|c|cpp|java|css|html)$/i.test(att.name);
    const isImg=mime.startsWith('image/')||/\.(png|jpe?g|webp)$/i.test(att.name);
    const isPdf=mime==='application/pdf'||/\.pdf$/i.test(att.name);
    let body='';
    if(isText){
      const content=await blob.text();
      body=`<pre class="code-preview">${E(content)}</pre>`;
    }else if(isImg){
      const url=URL.createObjectURL(blob);
      body=`<div style="text-align:center"><img src="${url}" alt="${E(att.name)}" style="max-width:100%;max-height:60vh;border-radius:8px"></div>`;
    }else if(isPdf){
      const url=URL.createObjectURL(blob);
      body=`<iframe src="${url}" title="${E(att.name)}" style="width:100%;height:62vh;border:1px solid var(--line);border-radius:8px"></iframe>`;
    }else{
      body=`<div class="notice-info">该文件类型暂不支持浏览器直接预览，请点击下方按钮下载查看。</div>`;
    }
    modal(`附件预览 · ${att.name}`,`<p class="tiny muted" style="margin:0 0 12px">${E(att.name)} · ${formatBytes(att.size)}</p>${body}<div class="form-footer">${btn('下载文件','m2-att-download',ref,true)}${btn('关闭','close')}</div>`,true);
  }

  function renderCourseResources(cid){
    const s=getState();
    const rows=(s.resources||[]).filter(r=>r.courseId===cid);
    const kindBadge={text:['在线讲义',''],file:['附件资料','green'],link:['外部链接','purple']};
    const list=rows.length?rows.map(r=>{
      const [kl,kc]=kindBadge[r.kind]||['资料',''];
      let ops='';
      if(r.kind==='text')ops+=btn('在线阅读','m2-res-view',r.id,true,'small');
      else if(r.kind==='file'&&r.attachment)ops+=btn('在线预览','m2-att-preview','res|'+r.id,true,'small')+btn('下载','m2-att-download','res|'+r.id,false,'small');
      else if(r.kind==='link'&&r.url)ops+=`<a class="btn primary small" href="${E(r.url)}" target="_blank" rel="noopener noreferrer">打开链接 ↗</a>`;
      if(isStaff())ops+=textBtn('编辑','m2-res-edit',r.id)+textBtn('删除','m2-res-delete',r.id);
      return `<div class="resource-row"><div class="resource-main"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${badge(r.chapter,'gray')}${badge(kl,kc)}<strong>${E(r.title)}</strong></div><p class="tiny muted" style="margin:6px 0 0">${E(r.authorName)} · ${E(r.updatedAt||r.createdAt)}${r.attachment?` · ${E(r.attachment.name)} (${formatBytes(r.attachment.size)})`:''}</p>${r.content&&r.kind!=='text'?`<p class="tiny" style="margin:6px 0 0;color:#66758f">${E(r.content)}</p>`:''}</div><div class="resource-ops">${ops}</div></div>`;
    }).join(''):empty('本课程尚未发布课件或学习资料');
    return `${isStaff()?`<div style="display:flex;justify-content:flex-end;margin-bottom:14px">${btn('＋ 发布课件/资料','m2-res-form',cid,true)}</div>`:''}${list}`;
  }

  function openResourceView(rid){
    const r=(getState().resources||[]).find(x=>x.id===rid);
    if(!r)return;
    modal(r.title,`<p class="tiny muted" style="margin:0 0 14px">${E(courseName(r.courseId))} · ${E(r.chapter)} · ${E(r.authorName)} · ${E(r.updatedAt||r.createdAt)}</p><div class="submission-text" style="max-height:58vh">${E(r.content)}</div><div class="form-footer">${btn('返回课程详情','course-detail',r.courseId)}${btn('关闭','close','',true)}</div>`,true);
  }

  function openResourceForm(cid, rid=''){
    const old=rid?(getState().resources||[]).find(x=>x.id===rid):null;
    const courseId=old?old.courseId:cid;
    const kind=old?.kind||'text';
    const html=`<form id="m2-res-form"><div class="form-grid">`+
      field('所属章节','chapter',old?.chapter||'第一章 课程讲义','text','maxlength="60"')+
      selectField('资料类型','kind',[['text','在线文本 / 讲义'],['file','上传附件（≤1 MB）'],['link','外部学习链接']],kind)+
      `<label class="field full">资料标题<input name="title" value="${E(old?.title||'')}" required maxlength="100"></label>`+
      `<label class="field full" data-kind="text">讲义正文（支持纯文本或 Markdown 要点）<textarea name="content" maxlength="20000" style="min-height:180px">${E(old?.content||'')}</textarea></label>`+
      `<label class="field full hidden" data-kind="link">外部链接（http:// 或 https://）<input name="url" type="url" value="${E(old?.url||'')}" placeholder="https://example.com/..."></label>`+
      `<div class="field full hidden" data-kind="file"><span>上传附件文件（≤1 MB，支持 PDF/图片/代码/文档/压缩包）</span><input type="file" id="m2-res-file"><small id="m2-res-file-info">${old?.attachment?`当前附件：${E(old.attachment.name)} (${formatBytes(old.attachment.size)})，不重选则保留原附件。`:'前端演示将文件存入浏览器 IndexedDB，本地后端存入 data/uploads/。'}</small></div>`+
      `<label class="field full hidden" data-kind="note">补充说明（选填）<textarea name="note" maxlength="2000" style="min-height:70px">${E(old&&old.kind!=='text'?old.content:'')}</textarea></label>`+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">保存资料${icon('check')}</button></div></form>`;
    modal(old?'编辑课件资料':'发布课件资料',html,true);
    const form=document.querySelector('#m2-res-form');
    const sync=()=>{
      const k=form.elements.kind.value;
      form.querySelector('[data-kind="text"]').classList.toggle('hidden',k!=='text');
      form.querySelector('[data-kind="link"]').classList.toggle('hidden',k!=='link');
      form.querySelector('[data-kind="file"]').classList.toggle('hidden',k!=='file');
      form.querySelector('[data-kind="note"]').classList.toggle('hidden',k==='text');
    };
    form.elements.kind.onchange=sync;sync();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        const k=form.elements.kind.value;
        let attachment=old?.attachment||null;
        if(k==='file'){
          const file=document.querySelector('#m2-res-file').files[0];
          if(file)attachment=await uploadFile(file,courseId,{backend:isBackend(),csrf:getCsrf()});
          if(!attachment)throw Error('请先选择要上传的附件文件');
        }
        await mutate('resource.save',{
          id:old?.id,courseId,kind:k,
          chapter:form.elements.chapter.value,
          title:form.elements.title.value,
          content:k==='text'?form.elements.content.value:form.elements.note.value,
          url:k==='link'?form.elements.url.value:'',
          attachment:k==='file'?attachment:null,
        });
        closeModal();
        openCourseDetail(courseId,'resources');
        toast('课件资料已保存');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function deleteResource(rid){
    const r=(getState().resources||[]).find(x=>x.id===rid);
    if(!r)return;
    confirmAction('删除课件资料',`确认删除「${r.title}」吗？`,async()=>{
      await mutate('resource.delete',{id:rid});
      openCourseDetail(r.courseId,'resources');
    });
  }

  function openSubmissionReturn(subId){
    const s=getState();
    const sub=s.submissions.find(x=>x.id===subId);
    if(!sub)return;
    const html=`<form id="m2-ret-form"><div class="form-grid">`+
      `<div class="field full"><span>${E(studentName(sub.studentId))} · 当前第 ${sub.revision||1} 版</span><div class="submission-text">${E(sub.content)}</div></div>`+
      field('退回修改意见','feedback',sub.feedback||'','textarea','maxlength="2000"')+
      `<label class="field full">宽限截止时间（选填，留空则沿用原作业截止时间）<input name="graceUntil" type="datetime-local" value="${E(sub.graceUntil||today()+'T23:59')}"></label>`+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">退回并通知学生${icon('check')}</button></div></form>`;
    modal('退回重交作业',html,true);
    const form=document.querySelector('#m2-ret-form');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('submission.return',{id:subId,feedback:form.elements.feedback.value,graceUntil:form.elements.graceUntil.value});
        closeModal();toast('已退回重交并发送站内通知');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function renderQuizzesPanel(){
    const s=getState(), u=getUser(), filters=getFilters();
    const all=(s.quizzes||[]).filter(q=>filters.course==='all'||q.courseId===filters.course);
    const attemptsByQuiz=new Map();
    for(const a of s.quizAttempts||[]){
      if(!attemptsByQuiz.has(a.quizId))attemptsByQuiz.set(a.quizId,[]);
      attemptsByQuiz.get(a.quizId).push(a);
    }
    const rows=all.map(qz=>{
      const atts=attemptsByQuiz.get(qz.id)||[];
      const own=atts.find(a=>a.studentId===u.id);
      const totalPts=(qz.questions||[]).reduce((sum,q)=>sum+Number(q.points||0),0);
      const expired=deadlineDate(qz.deadline)<new Date();
      const course=s.courses.find(c=>c.id===qz.courseId);
      const rosterCount=course?.enrollmentCount||course?.studentIds?.length||0;
      const avgPct=atts.length?(atts.reduce((acc,a)=>acc+Number(a.percent||0),0)/atts.length).toFixed(1):'—';
      let right='';
      if(isStaff()){
        right=`${badge(`已答 ${atts.length} / ${rosterCount}`,atts.length?'green':'gray')}${badge(`均分 ${avgPct}${avgPct==='—'?'':'%'}`)}${btn('统计与答卷','m2-quiz-stats',qz.id)}${textBtn('编辑','m2-quiz-edit',qz.id)}${textBtn('删除','m2-quiz-delete',qz.id)}`;
      }else if(own){
        right=`${badge(`得分 ${own.score}/${own.maxScore} (${own.percent}%)`,'green')}${btn('查看解析','m2-quiz-review',qz.id)}`;
      }else if(expired){
        right=badge('已截止','gray');
      }else{
        right=btn('开始作答','m2-quiz-take',qz.id,true);
      }
      return `<div class="assignment-row"><div class="square">${icon('check')}</div><div class="assignment-info"><h3>${E(qz.title)}　${badge(expired?'已截止':'进行中',expired?'gray':'green')}</h3><p>${E(courseName(qz.courseId))} · ${(qz.questions||[]).length} 题（满分 ${totalPts} 分） · 限时 ${qz.durationMinutes} 分钟 · 截止 ${E(qz.deadline.replace('T',' '))}</p>${qz.description?`<p style="margin-top:4px">${E(qz.description)}</p>`:''}</div><div class="resource-ops">${right}</div></div>`;
    }).join('');
    return `<section class="panel"><div class="toolbar"><select data-filter="course" aria-label="测验课程"><option value="all" ${filters.course==='all'?'selected':''}>全部课程</option>${s.courses.map(c=>`<option value="${E(c.id)}" ${filters.course===c.id?'selected':''}>${E(courseLabel(c))}</option>`).join('')}</select><span class="spacer"></span>${isStaff()?btn('＋ 新建随堂测验','m2-quiz-form','',true):''}</div>${rows||empty('当前课程暂无随堂测验')}</section>`;
  }

  function openQuizTake(quizId){
    clearQuizTimer();
    const qz=(getState().quizzes||[]).find(x=>x.id===quizId);
    if(!qz)return;
    const typeLabel={single:'单选',multiple:'多选',judge:'判断'};
    const qHtml=qz.questions.map((q,idx)=>`<div class="quiz-q"><div class="quiz-q-head">${badge(`第 ${idx+1} 题 · ${typeLabel[q.type]} · ${q.points} 分`)}<strong>${E(q.prompt)}</strong></div><div class="quiz-opts">${q.options.map((opt,oi)=>`<label class="quiz-opt"><input type="${q.type==='multiple'?'checkbox':'radio'}" name="q_${E(q.id)}" value="${oi}"><span>${String.fromCharCode(65+oi)}. ${E(opt)}</span></label>`).join('')}</div></div>`).join('');
    modal(`随堂测验 · ${qz.title}`,`<div class="stats-inline" style="margin:-23px -25px 18px"><span>${E(courseName(qz.courseId))}</span><span>共 <b>${qz.questions.length}</b> 题</span><span>剩余时间 <b id="quiz-countdown">${qz.durationMinutes}:00</b></span></div><form id="m2-quiz-submit">${qHtml}<div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">交卷并自动判分${icon('check')}</button></div></form>`,true);
    let secs=Number(qz.durationMinutes||15)*60;
    const form=document.querySelector('#m2-quiz-submit');
    const doSubmit=async()=>{
      clearQuizTimer();
      const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=true;
      try{
        const answers={};
        for(const q of qz.questions){
          answers[q.id]=[...form.querySelectorAll(`[name="q_${q.id}"]:checked`)].map(el=>Number(el.value));
        }
        await mutate('quiz.submit',{quizId,answers});
        closeModal();
        openQuizReview(quizId);
        toast('交卷成功，已完成自动判分');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';if(submit)submit.disabled=false;
      }
    };
    activeTimer=setInterval(()=>{
      secs--;
      const el=document.querySelector('#quiz-countdown');
      if(!el){clearQuizTimer();return;}
      const m=String(Math.max(0,Math.floor(secs/60))).padStart(2,'0'), s=String(Math.max(0,secs%60)).padStart(2,'0');
      el.textContent=`${m}:${s}`;
      if(secs<=0)doSubmit();
    },1000);
    form.onsubmit=e=>{e.preventDefault();doSubmit();};
  }

  function openQuizReview(quizId, studentId=''){
    const s=getState(), u=getUser();
    const qz=(s.quizzes||[]).find(x=>x.id===quizId);
    const sid=studentId||u.id;
    const att=(s.quizAttempts||[]).find(a=>a.quizId===quizId&&a.studentId===sid);
    if(!qz||!att)return toast('暂无答卷记录',true);
    const detMap=new Map((att.details||[]).map(d=>[d.questionId,d]));
    const body=qz.questions.map((q,idx)=>{
      const det=detMap.get(q.id), mine=att.answers?.[q.id]||[], ans=q.answer||[];
      const fmt=arr=>arr.length?arr.map(i=>`${String.fromCharCode(65+i)}. ${q.options[i]||''}`).join('；'):'未作答';
      return `<div class="quiz-q ${det?.correct?'correct':'wrong'}"><div class="quiz-q-head">${badge(det?.correct?`正确 +${det.earned}分`:`错误 0/${q.points}分`,det?.correct?'green':'red')}<strong>${idx+1}. ${E(q.prompt)}</strong></div><p class="tiny" style="margin:8px 0 4px">你的答案：<b>${E(fmt(mine))}</b></p><p class="tiny" style="margin:0 0 6px;color:var(--green)">标准答案：<b>${E(fmt(ans))}</b></p>${q.explanation?`<div class="notice-info" style="margin:8px 0 0;padding:8px 12px">解析：${E(q.explanation)}</div>`:''}</div>`;
    }).join('');
    modal(`测验解析 · ${qz.title}`,`<div class="stats-inline" style="margin:-23px -25px 18px"><span>学生 <b>${E(studentName(sid))}</b></span><span>得分 <b>${att.score} / ${att.maxScore}</b></span><span>得分率 <b>${att.percent}%</b></span><span>提交于 ${E(att.submittedAt)}</span></div>${body}<div class="form-footer">${btn('关闭','close','',true)}</div>`,true);
  }

  function openQuizStats(quizId){
    const s=getState();
    const qz=(s.quizzes||[]).find(x=>x.id===quizId);
    if(!qz)return;
    const atts=(s.quizAttempts||[]).filter(a=>a.quizId===quizId).sort((a,b)=>b.percent-a.percent);
    const avg=atts.length?(atts.reduce((acc,a)=>acc+a.percent,0)/atts.length).toFixed(1):'—';
    const qStats=qz.questions.map((q,idx)=>{
      const right=atts.filter(a=>a.details?.find(d=>d.questionId===q.id)?.correct).length;
      const pct=atts.length?Math.round(right/atts.length*100):0;
      return `<div class="task-row"><div class="task-text"><strong>${idx+1}. ${E(q.prompt)}</strong><small>正确率 ${pct}%（${right} / ${atts.length}） · 分值 ${q.points} 分</small></div><div style="width:120px"><div class="progress"><i style="width:${pct}%"></i></div></div></div>`;
    }).join('');
    const table=atts.length?`<div class="table-wrap"><table><thead><tr><th>学生</th><th>得分</th><th>得分率</th><th>提交时间</th><th>操作</th></tr></thead><tbody>${atts.map(a=>`<tr><td>${E(studentName(a.studentId))}<small> ${E(a.studentId)}</small></td><td>${a.score} / ${a.maxScore}</td><td><b class="score">${a.percent}%</b></td><td>${E(a.submittedAt)}</td><td>${textBtn('查看答卷','m2-quiz-review-stu',`${quizId}|${a.studentId}`)}</td></tr>`).join('')}</tbody></table></div>`:empty('暂无学生作答');
    modal(`测验统计 · ${qz.title}`,`<div class="stats-inline" style="margin:-23px -25px 18px"><span>已作答 <b>${atts.length}</b> 人</span><span>平均得分率 <b>${avg}${avg==='—'?'':'%'}</b></span></div><h3 class="detail-section">各题正确率</h3>${qStats}<h3 class="detail-section">学生作答明细</h3>${table}<div class="form-footer">${btn('关闭','close','',true)}</div>`,true);
  }

  function openQuizForm(quizId=''){
    const s=getState(), filters=getFilters();
    const old=quizId?(s.quizzes||[]).find(x=>x.id===quizId):null;
    const defaultCourse=old?.courseId||(filters.course!=='all'?filters.course:s.courses[0]?.id||'');
    let draft=old?structuredClone(old.questions):[{id:'q1',type:'single',prompt:'',options:['','','',''],answer:[0],points:50,explanation:''},{id:'q2',type:'judge',prompt:'',options:['正确','错误'],answer:[0],points:50,explanation:''}];
    const renderDraft=()=>draft.map((q,i)=>{
      const opts=q.type==='judge'?['正确','错误']:q.options;
      return `<div class="quiz-editor" data-qi="${i}"><div class="quiz-editor-head"><strong>第 ${i+1} 题</strong><div style="display:flex;gap:8px;align-items:center"><select class="qe-type"><option value="single" ${q.type==='single'?'selected':''}>单选题</option><option value="multiple" ${q.type==='multiple'?'selected':''}>多选题</option><option value="judge" ${q.type==='judge'?'selected':''}>判断题</option></select><input class="qe-pts" type="number" min="1" max="100" value="${q.points}" style="width:74px" title="分值">${draft.length>1?`<button type="button" class="text-btn qe-del">删除</button>`:''}</div></div><input class="qe-prompt" placeholder="请输入题干内容" value="${E(q.prompt)}" style="width:100%;margin:8px 0">${opts.map((o,oi)=>`<div class="qe-opt-row"><input class="qe-ans" type="${q.type==='multiple'?'checkbox':'radio'}" name="ans_${i}" value="${oi}" ${q.answer.includes(oi)?'checked':''}><span>${String.fromCharCode(65+oi)}.</span><input class="qe-opt" value="${E(o)}" ${q.type==='judge'?'readonly':''} placeholder="选项 ${String.fromCharCode(65+oi)}"></div>`).join('')}<input class="qe-exp" placeholder="答案解析（选填，交卷后展示给学生）" value="${E(q.explanation||'')}" style="width:100%;margin-top:8px"></div>`;
    }).join('');
    const html=`<form id="m2-quiz-form"><div class="form-grid">`+
      field('测验标题','title',old?.title||'','text','maxlength="100"')+
      selectField('所属课程','courseId',s.courses.map(c=>[c.id,courseLabel(c)]),defaultCourse)+
      field('限时（分钟）','durationMinutes',old?.durationMinutes||15,'number','min="1" max="180" step="1"')+
      field('截止时间','deadline',old?.deadline||today()+'T23:59','datetime-local')+
      `<label class="field full">测验说明（选填）<input name="description" value="${E(old?.description||'')}" maxlength="2000"></label>`+
      `</div><div class="detail-section" style="display:flex;justify-content:space-between;align-items:center"><span>客观题列表（勾选正确答案）</span><button type="button" class="btn small" id="qe-add">＋ 添加题目</button></div><div id="qe-list">${renderDraft()}</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">保存测验${icon('check')}</button></div></form>`;
    modal(old?'编辑随堂测验':'新建随堂测验',html,true);
    const form=document.querySelector('#m2-quiz-form');
    const syncFromDom=()=>{
      draft=[...form.querySelectorAll('.quiz-editor')].map((el,i)=>{
        const type=el.querySelector('.qe-type').value;
        const prevOpts=[...el.querySelectorAll('.qe-opt')].map(x=>x.value);
        const options=type==='judge'?['正确','错误']:(prevOpts.length>=2&&!(prevOpts.length===2&&prevOpts[0]==='正确'&&prevOpts[1]==='错误')?prevOpts:['','','','']);
        const answer=[...el.querySelectorAll('.qe-ans:checked')].map(x=>Number(x.value)).filter(x=>x<options.length);
        return {id:`q${i+1}`,type,prompt:el.querySelector('.qe-prompt').value,options,answer:answer.length?answer:[0],points:Number(el.querySelector('.qe-pts').value||10),explanation:el.querySelector('.qe-exp').value};
      });
    };
    const bindEditor=()=>{
      form.querySelectorAll('.qe-type').forEach(sel=>sel.onchange=()=>{syncFromDom();document.querySelector('#qe-list').innerHTML=renderDraft();bindEditor();});
      form.querySelectorAll('.qe-del').forEach((b,idx)=>b.onclick=()=>{syncFromDom();draft.splice(idx,1);document.querySelector('#qe-list').innerHTML=renderDraft();bindEditor();});
    };
    bindEditor();
    document.querySelector('#qe-add').onclick=()=>{syncFromDom();draft.push({id:`q${draft.length+1}`,type:'single',prompt:'',options:['','','',''],answer:[0],points:20,explanation:''});document.querySelector('#qe-list').innerHTML=renderDraft();bindEditor();};
    form.onsubmit=async e=>{
      e.preventDefault();syncFromDom();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('quiz.save',{
          id:old?.id,courseId:form.elements.courseId.value,title:form.elements.title.value,
          description:form.elements.description.value,durationMinutes:Number(form.elements.durationMinutes.value),
          deadline:form.elements.deadline.value,published:true,questions:draft,
        });
        closeModal();toast('随堂测验已保存');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function deleteQuiz(quizId){
    const qz=(getState().quizzes||[]).find(x=>x.id===quizId);
    if(!qz)return;
    confirmAction('删除随堂测验',`确认删除「${qz.title}」及其全部作答记录吗？`,()=>mutate('quiz.delete',{id:quizId}));
  }

  function openRegularSync(courseId){
    const s=getState(), c=s.courses.find(x=>x.id===courseId);
    if(!c)return toast('请先选择课程',true);
    const html=`<form id="m2-sync-form"><p class="tiny muted" style="margin:0 0 14px">${E(courseLabel(c))} · 根据作业均分、随堂测验均分与考勤分（出勤/请假 100，迟到 80，缺勤 0）预览平时分；无数据项自动按剩余有效权重归一化，已进入补缓考流程的成绩自动跳过。</p><div class="form-grid" style="grid-template-columns:repeat(3,1fr)">`+
      field('作业均分（%）','assignments',50,'number','min="0" max="100" step="1"')+
      field('随堂测验（%）','quizzes',30,'number','min="0" max="100" step="1"')+
      field('考勤出勤（%）','attendance',20,'number','min="0" max="100" step="1"')+
      `</div><div id="sync-preview" style="margin-top:14px"></div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">确认一键回填平时分${icon('check')}</button></div></form>`;
    modal('平时分自动核算与一键回填',html,true);
    const form=document.querySelector('#m2-sync-form');
    const updatePreview=()=>{
      const w={assignments:Number(form.elements.assignments.value),quizzes:Number(form.elements.quizzes.value),attendance:Number(form.elements.attendance.value)};
      const box=document.querySelector('#sync-preview');
      try{
        const rows=computeRegularPreview(getState(),courseId,w);
        const updatable=rows.filter(r=>!r.locked&&r.hasGrade&&r.newRegular!==null).length;
        box.innerHTML=`<div class="notice-info" style="margin-bottom:10px">合计权重 100% · 可回填 <b>${updatable}</b> / ${rows.length} 名学生（保留手动微调与 CSV 导入能力）</div><div class="delivery-list"><div class="table-wrap"><table><thead><tr><th>学生</th><th>作业均分</th><th>测验均分</th><th>考勤分</th><th>平时分变更</th><th>说明</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r.studentName)}<small> ${E(r.studentId)}</small></td><td>${r.assignmentAvg??'—'}</td><td>${r.quizAvg??'—'}</td><td>${r.attendanceAvg??'—'}</td><td>${r.oldRegular??'—'} → <b class="score">${r.newRegular??'—'}</b></td><td>${r.locked?badge('考务锁定','orange'):!r.hasGrade?badge('无正考记录','gray'):r.newRegular===null?badge('无过程数据','gray'):badge('将更新','green')}</td></tr>`).join('')}</tbody></table></div></div>`;
      }catch(err){
        box.innerHTML=`<div class="form-error" style="display:block">${E(err.message)}</div>`;
      }
    };
    ['assignments','quizzes','attendance'].forEach(k=>form.elements[k].oninput=updatePreview);
    updatePreview();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        const weights={assignments:Number(form.elements.assignments.value),quizzes:Number(form.elements.quizzes.value),attendance:Number(form.elements.attendance.value)};
        await mutate('grades.sync_regular',{courseId,weights});
        closeModal();toast('平时分已核算回填并重算总评与绩点');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function handleAction(action, id){
    switch(action){
      case'm2-att-preview':return previewAttachment(id);
      case'm2-att-download':return downloadAttachment(id);
      case'm2-res-view':return openResourceView(id);
      case'm2-res-form':return openResourceForm(id);
      case'm2-res-edit':return openResourceForm('',id);
      case'm2-res-delete':return deleteResource(id);
      case'm2-sub-return':return openSubmissionReturn(id);
      case'm2-quiz-form':return openQuizForm();
      case'm2-quiz-edit':return openQuizForm(id);
      case'm2-quiz-delete':return deleteQuiz(id);
      case'm2-quiz-take':return openQuizTake(id);
      case'm2-quiz-review':return openQuizReview(id);
      case'm2-quiz-review-stu':{const [qid,sid]=id.split('|');return openQuizReview(qid,sid);}
      case'm2-quiz-stats':return openQuizStats(id);
      case'm2-regular-sync':return openRegularSync(getFilters().course);
      default:return false;
    }
  }

  return {renderCourseResources,renderQuizzesPanel,handleAction,uploadFile,formatBytes};
}
