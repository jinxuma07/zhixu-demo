import {WARNING_LEVELS, FOLLOWUP_METHODS, RETAKE_MODES, retakeReason, computeCreditProgress} from './academic_support.mjs';

export function createM4UI(ctx){
  const {getState,getUser,isAdmin,isStaff,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,teacherName,field,selectField,now,getFilters,paginated}=ctx;

  const levelColor=lv=>lv==='红色重点帮扶'?'red':lv==='橙色预警'?'orange':'purple';
  const warnStageColor=st=>st==='已解除'?'green':st==='待签收'?'red':st==='待核准解除'?'purple':'orange';
  const retakeStageColor=st=>st==='已发布'?'green':st==='已驳回'?'red':st==='待发布'?'purple':'orange';

  function pendingWarningCount(){
    const s=getState(), u=getUser(), rows=s.warningCases||[];
    if(u.role==='admin')return rows.filter(w=>w.stage==='待核准解除').length;
    if(u.role==='teacher')return rows.filter(w=>w.mentorId===u.id&&w.stage!=='已解除').length;
    return rows.filter(w=>w.stage==='待签收').length;
  }

  function pendingRetakeCount(){
    const s=getState(), u=getUser(), rows=s.retakeCases||[];
    if(u.role==='admin')return rows.filter(r=>['待审核','待发布'].includes(r.stage)).length;
    if(u.role==='teacher')return rows.filter(r=>r.stage==='已批准').length;
    return rows.filter(r=>r.stage!=='已发布').length;
  }

  function renderRetakesPanel(){
    const s=getState(), u=getUser(), f=getFilters(), moment=now();
    const courseFilter=f.course||'all';
    const caseMap=new Map((s.retakeCases||[]).map(r=>[r.id,r]));
    const rows=[];
    const seen=new Set();
    for(const r of s.retakeCases||[]){
      if(courseFilter!=='all'&&r.courseId!==courseFilter)continue;
      seen.add(r.id);
      rows.push({courseId:r.courseId,studentId:r.studentId,reason:r.reason,row:r});
    }
    const cMap=new Map(s.courses.map(c=>[c.id,c]));
    for(const g of s.grades||[]){
      if(courseFilter!=='all'&&g.courseId!==courseFilter)continue;
      if(seen.has(g.id))continue;
      const c=cMap.get(g.courseId);
      const reason=retakeReason(s,g,c,moment);
      if(reason)rows.push({courseId:g.courseId,studentId:g.studentId,reason,row:caseMap.get(g.id)||null});
    }
    const toolbar=`<div class="toolbar"><select data-filter="course" aria-label="重修课程"><option value="all" ${courseFilter==='all'?'selected':''}>全部课程</option>${s.courses.map(c=>`<option value="${E(c.id)}" ${courseFilter===c.id?'selected':''}>${E(courseLabel(c))}</option>`).join('')}</select></div>`;
    const stats=`<div class="stats-inline"><span><b>${rows.length}</b>条重修项</span><span><b>${rows.filter(x=>!x.row||x.row.stage==='已驳回').length}</b>待报名</span><span><b>${rows.filter(x=>x.row?.stage==='待审核').length}</b>待教务审核</span><span><b>${rows.filter(x=>x.row?.stage==='已批准').length}</b>待教师登分</span><span><b>${rows.filter(x=>x.row?.stage==='已发布').length}</b>已发布补回学分</span></div>`;
    const table=rows.length?`<div class="table-wrap"><table><thead><tr><th>学生</th><th>课程</th><th>须重修原因</th><th>重修方式</th><th>办理状态</th><th>重修成绩（不设 60 分上限）</th><th>操作</th></tr></thead><tbody>${rows.map(({courseId,studentId,reason,row})=>{
      const ops=[];
      if(u.role==='student'&&(!row||row.stage==='已驳回'))ops.push(btn('报名重修','m4-retake-apply',courseId,true,'small'));
      if(isAdmin()&&row?.stage==='待审核')ops.push(btn('审核报名','m4-retake-review',row.id,true,'small'));
      if(u.role==='teacher'&&row&&['已批准','待发布'].includes(row.stage))ops.push(btn('登记成绩','m4-retake-score',row.id,true,'small'));
      if(isAdmin()&&row?.stage==='待发布')ops.push(btn('发布成绩','m4-retake-publish',row.id,true,'small'));
      const modeText=row?`${row.mode}${row.targetCourseId?' · '+row.targetCourseId:''}`:'未报名';
      const statusHtml=row?badge(row.stage,retakeStageColor(row.stage)):badge('待学生报名','gray');
      const revHtml=row?.reviews?.length?`<small style="display:block">${E(row.reviews.map(rv=>`${rv.byName}(${rv.decision}): ${rv.opinion}`).join(' / '))}</small>`:'';
      const marks=row?.recorded!=null?`平时 ${row.regular} · 卷面 ${row.paper} · 记载 <b>${row.recorded}</b>${row.effective!=null?` · 计入 <b class="score">${row.effective}</b>`:''}`:(row?.stage==='待发布'&&u.role==='student'?'已登分，待教务发布':'—');
      return `<tr><td>${E(studentName(studentId))}<small> ${E(studentId)}</small></td><td><strong>${E(courseName(courseId))}</strong><small style="display:block">${E(courseId)}</small></td><td>${E(reason)}</td><td>${E(modeText)}</td><td class="record-title">${statusHtml}${revHtml}</td><td>${marks}</td><td>${ops.join(' ')||'—'}</td></tr>`;
    }).join('')}</tbody></table></div>`:empty('当前没有须重修或办理中的重修记录');
    return `<section class="panel">${toolbar}${stats}${table}</section><div class="notice-info">重修规则：正考缺课/缺考/违纪、补考未过或放弃/逾期未确认补考的课程自动进入重修清单；跟班重修自动校验周课表冲突；重修成绩按课程平时与卷面权重真实核算，不设 60 分上限，发布后自动补回课程学分。</div>`;
  }

  function openRetakeApply(courseId){
    const s=getState();
    const siblings=(s.retakeOptions||{})[courseId]||[];
    const sibOpts=siblings.length?siblings.map(o=>`<option value="${E(o.id)}">${E(o.name)} (${E(o.id)}) · ${E(o.schedule)} · ${E(o.room)}${o.conflicts?.length?' [时间冲突]':''}</option>`).join(''):`<option value="">暂无同课程其他教学班次</option>`;
    const html=`<form id="m4-retake-form"><div class="notice-info" style="margin-bottom:14px">重修课程：<b>${E(courseName(courseId))}（${E(courseId)}）</b><br>选择「跟班重修」时系统会自动检测目标班次与当前周课表是否存在冲突。</div><div class="form-grid">`+
      selectField('重修方式','mode',RETAKE_MODES.map(m=>[m,m==='跟班重修'?'跟班重修（跟随同课其他教学班）':'重修班（独立重修辅导班）']),siblings.length?'跟班重修':'重修班',true)+
      `<label class="field full" id="m4-target-wrap">跟班目标班次<select name="targetCourseId">${sibOpts}</select></label>`+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交重修报名${icon('check')}</button></div></form>`;
    modal('重修报名',html);
    const form=document.querySelector('#m4-retake-form');
    const sync=()=>{document.querySelector('#m4-target-wrap').classList.toggle('hidden',form.elements.mode.value!=='跟班重修');};
    form.elements.mode.onchange=sync;sync();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('retake.apply',{courseId,mode:form.elements.mode.value,targetCourseId:form.elements.mode.value==='跟班重修'?form.elements.targetCourseId.value:''});
        closeModal();toast('重修报名已提交，等待教务审核');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function openRetakeReview(id){
    const r=(getState().retakeCases||[]).find(x=>x.id===id);if(!r)return;
    const html=`<form id="m4-rrev-form"><div class="notice-info" style="margin-bottom:14px"><b>${E(studentName(r.studentId))}（${E(r.studentId)}）</b> · ${E(courseName(r.courseId))}<br>重修原因：${E(r.reason)} · 申请方式：${E(r.mode)}${r.targetCourseId?'（'+E(r.targetCourseId)+'）':''}</div><div class="form-grid">`+
      selectField('审核结论','decision',[['通过','通过并编入重修名单'],['驳回','驳回报名']],'通过',true)+
      field('审核意见','opinion','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交审核${icon('check')}</button></div></form>`;
    modal('教务审核重修报名',html);
    const form=document.querySelector('#m4-rrev-form');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('retake.review',{id,decision:form.elements.decision.value,opinion:form.elements.opinion.value});
        closeModal();toast('重修审核已完成');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function openRetakeScore(id){
    const r=(getState().retakeCases||[]).find(x=>x.id===id);if(!r)return;
    const html=`<form id="m4-rscore-form"><div class="notice-info" style="margin-bottom:14px"><b>${E(studentName(r.studentId))}</b> · ${E(courseName(r.courseId))}（${E(r.mode)}）<br>重修总评按原课程平时与卷面权重真实计算，<b>不设 60 分上限</b>。</div><div class="form-grid">`+
      selectField('到考情况','attendance',[['到考','到考'],['缺考','缺考']],r.attendance||'到考',true)+
      field('重修平时分（0–100）','regular',r.regular??'','number','min="0" max="100" step="0.1"')+
      field('重修卷面分（0–100）','paper',r.paper??'','number','min="0" max="100" step="0.1"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">保存重修成绩${icon('check')}</button></div></form>`;
    modal('登记重修成绩',html);
    const form=document.querySelector('#m4-rscore-form');
    const toggle=()=>{const absent=form.elements.attendance.value==='缺考';form.elements.regular.disabled=absent;form.elements.paper.disabled=absent;};
    form.elements.attendance.onchange=toggle;toggle();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('retake.score',{id,attendance:form.elements.attendance.value,regular:form.elements.regular.value,paper:form.elements.paper.value});
        closeModal();toast('重修成绩已登记，等待教务发布');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function renderWarningsPanel(){
    const s=getState(), u=getUser(), f=getFilters();
    const all=s.warningCases||[];
    const stFilter=f.m4Stage||'all';
    const rows=all.filter(w=>stFilter==='all'||w.stage===stFilter);
    const stages=[['all','全部阶段'],['待签收','待签收'],['帮扶中','帮扶中'],['待核准解除','待核准解除'],['已解除','已解除']];
    const toolbar=`<div class="toolbar"><select data-filter="m4Stage" aria-label="预警阶段">${stages.map(([v,l])=>`<option value="${E(v)}" ${stFilter===v?'selected':''}>${E(l)}</option>`).join('')}</select><span class="spacer"></span>${isAdmin()?btn('＋ 下发学业预警','m4-warn-issue','',true):''}</div>`;
    const stats=`<div class="stats-inline"><span><b>${all.length}</b>条预警</span><span><b>${all.filter(w=>w.stage==='待签收').length}</b>待签收</span><span><b>${all.filter(w=>w.stage==='帮扶中').length}</b>帮扶中</span><span><b>${all.filter(w=>w.stage==='待核准解除').length}</b>待核准解除</span><span><b>${all.filter(w=>w.stage==='已解除').length}</b>已解除归档</span></div>`;
    const list=rows.length?rows.map(w=>{
      const ops=[];
      if(u.role==='student'&&w.stage==='待签收')ops.push(btn('确认知情签收','m4-warn-ack',w.id,true,'small'));
      if((isAdmin()||(u.role==='teacher'&&w.mentorId===u.id))&&w.stage!=='已解除')ops.push(btn('登记约谈/帮扶','m4-warn-log',w.id,false,'small'));
      if(u.role==='teacher'&&w.mentorId===u.id&&w.stage==='帮扶中'&&(w.logs||[]).length>=1)ops.push(btn('申请解除预警','m4-warn-req-resolve',w.id,true,'small'));
      if(isAdmin()&&['帮扶中','待核准解除'].includes(w.stage))ops.push(btn('核准解除','m4-warn-resolve',w.id,true,'small'));
      const logsHtml=(w.logs||[]).length?`<div style="margin-top:10px">${w.logs.map(lg=>`<div class="notice-row" style="padding:8px 0">${badge(lg.method,'gray')} <small class="muted">${E(lg.time)} · ${E(lg.byName)}</small><p style="margin-top:4px">约谈摘要：${E(lg.summary)}<br>改进措施：${E(lg.plan)}</p></div>`).join('')}</div>`:'<p class="tiny muted" style="margin:8px 0 0">尚未登记约谈或帮扶跟进记录</p>';
      return `<div class="resource-row" style="flex-direction:column;align-items:stretch"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${badge(w.level,levelColor(w.level))}${badge(w.stage,warnStageColor(w.stage))}<strong>${E(studentName(w.studentId))}（${E(w.studentId)}）</strong><small class="muted">风险分 ${w.riskScore} · 帮扶教师：${E(teacherName(w.mentorId))} · 下发于 ${E(w.issuedAt)}</small></div><div class="resource-ops">${ops.join('')}</div></div><p class="tiny" style="margin:8px 0 0;color:#51607a">预警原因：${E(w.reason)}</p>${w.ackAt?`<p class="tiny" style="margin:4px 0 0;color:var(--green)">学生签收（${E(w.ackAt)}）：${E(w.ackNote)}</p>`:''}${w.resolveRequestNote?`<p class="tiny" style="margin:4px 0 0;color:#7b5cc4">教师解除申请（${E(w.resolveRequestedAt)}）：${E(w.resolveRequestNote)}</p>`:''}${w.resolvedAt?`<p class="tiny" style="margin:4px 0 0;color:var(--green)">教务核准解除（${E(w.resolvedAt)}）：${E(w.resolveNote)}</p>`:''}${logsHtml}</div>`;
    }).join(''):empty('当前阶段暂无学业预警记录');
    return `<section class="panel">${toolbar}${stats}<div class="panel-body" style="padding-top:16px">${list}</div></section>`;
  }

  function openWarningIssue(prefillStudentId=''){
    const s=getState();
    const sid=prefillStudentId||s.students[0]?.id||'';
    const html=`<form id="m4-warn-issue"><div class="form-grid">`+
      selectField('预警学生','studentId',s.students.map(x=>[x.id,`${x.name} · ${x.id} (${x.className})`]),sid,true)+
      selectField('预警等级','level',WARNING_LEVELS.map(v=>[v,v]),'橙色预警')+
      selectField('指派帮扶教师','mentorId',s.teachers.map(t=>[t.id,`${t.name} · ${t.id} (${t.department})`]),s.teachers[0]?.id||'')+
      field('预警原因与帮扶目标','reason','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">下发预警并通知师生${icon('check')}</button></div></form>`;
    modal('下发学业预警',html);
    const form=document.querySelector('#m4-warn-issue');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('warning.issue',{studentId:form.elements.studentId.value,level:form.elements.level.value,mentorId:form.elements.mentorId.value,reason:form.elements.reason.value});
        closeModal();toast('学业预警已下发并通知学生与帮扶教师');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function openWarningAck(id){
    const html=`<form id="m4-warn-ack"><div class="form-grid">`+
      `<label class="field full">个人改进承诺 / 知情说明（选填）<textarea name="note" maxlength="500" placeholder="如：已知情，本周起按时出勤并按计划补齐实验作业。"></textarea></label>`+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">确认知情签收${icon('check')}</button></div></form>`;
    modal('签收学业预警通知',html);
    const form=document.querySelector('#m4-warn-ack');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{await mutate('warning.ack',{id,note:form.elements.note.value});closeModal();toast('已确认知情签收，进入帮扶跟踪');}
      catch(err){const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;}
    };
  }

  function openWarningLog(id){
    const html=`<form id="m4-warn-log"><div class="form-grid">`+
      selectField('帮扶方式','method',FOLLOWUP_METHODS.map(v=>[v,v]),'面对面约谈',true)+
      field('约谈 / 跟进摘要','summary','','textarea','maxlength="500"')+
      field('下阶段改进措施','plan','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">保存跟进记录${icon('check')}</button></div></form>`;
    modal('登记帮扶约谈记录',html);
    const form=document.querySelector('#m4-warn-log');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{await mutate('warning.log',{id,method:form.elements.method.value,summary:form.elements.summary.value,plan:form.elements.plan.value});closeModal();toast('帮扶跟进记录已保存');}
      catch(err){const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;}
    };
  }

  function openWarningReqResolve(id){
    const html=`<form id="m4-warn-req"><div class="form-grid">`+
      field('帮扶成效与申请解除说明','note','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交解除申请${icon('check')}</button></div></form>`;
    modal('申请解除学业预警',html);
    const form=document.querySelector('#m4-warn-req');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{await mutate('warning.request_resolve',{id,note:form.elements.note.value});closeModal();toast('已提交教务核准解除');}
      catch(err){const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;}
    };
  }

  function openWarningResolve(id){
    const html=`<form id="m4-warn-res"><div class="form-grid">`+
      selectField('教务评估结论','decision',[['核准解除','核准解除并归档至成长档案'],['继续帮扶','暂不解除，退回继续帮扶']],'核准解除',true)+
      field('评估意见','note','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交核准结论${icon('check')}</button></div></form>`;
    modal('教务评估核准解除预警',html);
    const form=document.querySelector('#m4-warn-res');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{await mutate('warning.resolve',{id,decision:form.elements.decision.value,note:form.elements.note.value});closeModal();toast('预警评估已完成');}
      catch(err){const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;}
    };
  }

  function renderCreditsPanel(){
    const s=getState(), u=getUser(), f=getFilters();
    if(u.role==='student'){
      const prog=computeCreditProgress(s,u.id);
      if(!prog)return empty('暂无学分信息');
      const rowsHtml=prog.courses.map(c=>`<tr><td><strong>${E(c.name)}</strong><small style="display:block">${E(c.courseId)}</small></td><td>${badge(c.category,c.category==='选修'?'green':'')}</td><td>${c.credits} 学分</td><td>${c.score!=null?`<b class="score ${c.score<60?'low':''}">${c.score.toFixed(1)}</b>`:'—'}</td><td>${badge(c.status,c.status==='已获学分'?'green':c.status==='在修中'?'':'red')}</td><td>${!c.prerequisites.length?badge('无先修','gray'):badge(c.prereqsMet?'先修已达标':'先修未达标',c.prereqsMet?'green':'orange')}</td></tr>`).join('');
      return `<section class="panel"><div class="panel-head"><div><h2>${E(prog.major||'专业')} · 本学期培养方案学分达成看板</h2><p>阶段目标：必修 ${prog.plan.requiredTarget} 学分 + 选修 ${prog.plan.electiveTarget} 学分 = 共 ${prog.plan.totalTarget} 学分</p></div>${badge(`总达成率 ${prog.completionRate}%`,prog.completionRate>=70?'green':'orange')}</div><div class="panel-body"><div class="progress-info"><span>已获学分 ${prog.earnedTotal} / ${prog.plan.totalTarget} 学分（必修 ${prog.earnedRequired}/${prog.plan.requiredTarget} · 选修 ${prog.earnedElective}/${prog.plan.electiveTarget}）</span><b>${prog.completionRate}%</b></div><div class="progress" style="height:9px"><i style="width:${prog.completionRate}%"></i></div><div class="stats-inline" style="margin:16px -23px 0;border-top:1px solid var(--line)"><span><b>${prog.earnedTotal}</b>已获学分</span><span><b>${prog.inProgressCredits}</b>在修学分</span><span><b style="color:${prog.failedCredits?'var(--red)':'var(--green)'}">${prog.failedCredits}</b>欠修（不及格）学分</span></div></div><div class="table-wrap"><table><thead><tr><th>课程</th><th>类别</th><th>学分</th><th>有效总评</th><th>学分状态</th><th>先修达成</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></section>`;
    }
    const majors=[...new Set(s.students.map(x=>x.major).filter(Boolean))].sort();
    const classes=[...new Set(s.students.filter(x=>!f.major||x.major===f.major).map(x=>x.className).filter(Boolean))].sort();
    const filtered=s.students.filter(x=>(!f.major||x.major===f.major)&&(!f.className||x.className===f.className));
    const list=filtered.map(x=>computeCreditProgress(s,x.id)).filter(Boolean).sort((a,b)=>b.failedCredits-a.failedCredits||a.completionRate-b.completionRate);
    const toolbar=`<div class="toolbar"><select data-filter="major" aria-label="筛选专业"><option value="">全部专业</option>${majors.map(v=>`<option value="${E(v)}" ${f.major===v?'selected':''}>${E(v)}</option>`).join('')}</select><select data-filter="className" aria-label="筛选班级"><option value="">全部班级</option>${classes.map(v=>`<option value="${E(v)}" ${f.className===v?'selected':''}>${E(v)}</option>`).join('')}</select></div>`;
    const stats=`<div class="stats-inline"><span><b>${list.length}</b>名学生</span><span><b>${list.filter(x=>x.failedCredits>0).length}</b>存在欠修学分</span><span><b>${list.length?(list.reduce((a,x)=>a+x.completionRate,0)/list.length).toFixed(1):'0'}%</b>平均达成率</span></div>`;
    return `<section class="panel">${toolbar}${stats}${paginated(list,p=>`<tr><td><strong>${E(p.studentName)}</strong><small style="display:block">${E(p.studentId)}</small></td><td>${E(p.major)}<small style="display:block">${E(p.className)}</small></td><td>${p.earnedRequired} / ${p.plan.requiredTarget}</td><td>${p.earnedElective} / ${p.plan.electiveTarget}</td><td>${p.inProgressCredits}</td><td>${p.failedCredits?badge(`${p.failedCredits} 学分`,'red'):badge('无欠修','green')}</td><td><b class="score">${p.completionRate}%</b></td><td>${textBtn('查看档案','student-detail',p.studentId)}</td></tr>`,['学生','专业 / 班级','已获必修','已获选修','在修学分','欠修学分','培养方案达成率','操作'])}</section>`;
  }

  function renderStudentProfileExtras(studentId){
    const s=getState();
    const prog=computeCreditProgress(s,studentId);
    const warns=(s.warningCases||[]).filter(w=>w.studentId===studentId);
    const creditHtml=prog?`<h3 class="detail-section">学分修读进度（${E(prog.major||'培养方案')}）</h3><div class="notice-info" style="margin-bottom:10px">已获学分 <b>${prog.earnedTotal} / ${prog.plan.totalTarget}</b>（必修 ${prog.earnedRequired} · 选修 ${prog.earnedElective}） · 在修 <b>${prog.inProgressCredits}</b> · 欠修 <b>${prog.failedCredits}</b> · 达成率 <b>${prog.completionRate}%</b></div>`:'';
    const warnHtml=warns.length?`<h3 class="detail-section">学业预警与帮扶归档（${warns.length} 条）</h3>`+warns.map(w=>`<div class="notice-row">${badge(w.level,levelColor(w.level))} ${badge(w.stage,warnStageColor(w.stage))} <small class="muted">帮扶教师：${E(teacherName(w.mentorId))} · ${E(w.issuedAt)}</small><p style="margin-top:4px">${E(w.reason)}${w.logs?.length?`（已登记 ${w.logs.length} 次约谈跟进）`:''}${w.resolvedAt?` · 已于 ${E(w.resolvedAt)} 核准解除`:''}</p></div>`).join(''):'';
    return creditHtml+warnHtml;
  }

  function handleAction(action, id){
    switch(action){
      case'm4-retake-apply':return openRetakeApply(id);
      case'm4-retake-review':return openRetakeReview(id);
      case'm4-retake-score':return openRetakeScore(id);
      case'm4-retake-publish':return confirmAction('发布重修成绩','发布后将更新该生课程有效总评与绩点（不设 60 分上限），及格即自动补回课程学分。',()=>mutate('retake.publish',{id}));
      case'm4-warn-issue':return openWarningIssue(id);
      case'm4-warn-ack':return openWarningAck(id);
      case'm4-warn-log':return openWarningLog(id);
      case'm4-warn-req-resolve':return openWarningReqResolve(id);
      case'm4-warn-resolve':return openWarningResolve(id);
      default:return false;
    }
  }

  return {renderRetakesPanel,renderWarningsPanel,renderCreditsPanel,renderStudentProfileExtras,pendingWarningCount,pendingRetakeCount,handleAction};
}
