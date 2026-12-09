import {LEAVE_TYPES, APPEAL_FIELD_LABELS} from './workflows.mjs';
import {uploadFile, formatBytes} from './storage.mjs';

export function createM3UI(ctx){
  const {getState,getUser,isAdmin,isBackend,getCsrf,mutate,modal,closeModal,confirmAction,toast,E,icon,badge,btn,textBtn,empty,courseName,courseLabel,studentName,field,selectField,today,getFilters}=ctx;

  const leaveColor=stage=>stage==='已通过'?'green':stage==='已驳回'?'red':stage==='已撤回'?'gray':stage==='待教务终审'?'purple':'orange';
  const appealColor=stage=>stage==='已改分'?'green':stage==='已驳回'?'red':stage==='维持原分'||stage==='已撤回'?'gray':stage==='待教务终审'?'purple':'orange';

  function pendingLeaveCount(){
    const s=getState(), u=getUser(), rows=s.leaveRequests||[];
    if(u.role==='admin')return rows.filter(x=>x.stage==='待教务终审').length;
    if(u.role==='teacher')return rows.filter(x=>x.stage==='待教师审批').length;
    return rows.filter(x=>['待教师审批','待教务终审'].includes(x.stage)).length;
  }

  function pendingAppealCount(){
    const s=getState(), u=getUser(), rows=s.gradeAppeals||[];
    if(u.role==='admin')return rows.filter(x=>x.stage==='待教务终审').length;
    if(u.role==='teacher')return rows.filter(x=>x.stage==='待教师核查').length;
    return rows.filter(x=>['待教师核查','待教务终审'].includes(x.stage)).length;
  }

  function renderLeavesPanel(){
    const s=getState(), u=getUser(), f=getFilters();
    const all=s.leaveRequests||[];
    const stageFilter=f.m3Stage||'all';
    const rows=all.filter(r=>stageFilter==='all'||r.stage===stageFilter);
    const stages=[['all','全部状态'],['待教师审批','待教师审批'],['待教务终审','待教务终审'],['已通过','已通过'],['已驳回','已驳回'],['已撤回','已撤回']];
    const toolbar=`<div class="toolbar"><select data-filter="m3Stage" aria-label="请假状态">${stages.map(([v,l])=>`<option value="${E(v)}" ${stageFilter===v?'selected':''}>${E(l)}</option>`).join('')}</select><span class="spacer"></span>${u.role==='student'?btn('＋ 发起请假申请','m3-leave-form','',true):''}</div>`;
    const stats=`<div class="stats-inline"><span><b>${all.length}</b>条请假单</span><span><b>${all.filter(x=>x.stage==='待教师审批').length}</b>待教师审批</span><span><b>${all.filter(x=>x.stage==='待教务终审').length}</b>待教务终审</span><span><b>${all.filter(x=>x.stage==='已通过').length}</b>已通过并同步考勤</span></div>`;
    const body=rows.length?`<div class="table-wrap"><table><thead><tr><th>学生</th><th>类型 / 范围</th><th>请假日期与课程</th><th>事由与证明</th><th>审批状态</th><th>操作</th></tr></thead><tbody>${rows.map(r=>{
      const ops=[];
      if(u.role==='student'&&['待教师审批','待教务终审'].includes(r.stage))ops.push(textBtn('撤回','m3-leave-cancel',r.id));
      if(u.role==='teacher'&&r.stage==='待教师审批')ops.push(btn('审批','m3-leave-review',r.id,true,'small'));
      if(isAdmin()&&r.stage==='待教务终审')ops.push(btn('教务终审','m3-leave-review',r.id,true,'small'));
      const coursesText=(r.courseIds||[]).map(courseName).join('、')||(r.courseId?courseName(r.courseId):'—');
      const revHtml=(r.reviews||[]).map(rv=>`${rv.byName}（${rv.decision}）：${rv.opinion}`).join(' / ');
      const syncHtml=r.affectedRecords?.length?`<small style="color:var(--green)">已自动同步 ${r.affectedRecords.length} 条考勤为「请假」${r.affectedRecords.some(a=>a.previousStatus==='缺勤')?'（含原缺勤更正）':''}</small>`:'';
      const attHtml=r.attachment?`<div style="margin-top:4px">${textBtn('预览证明：'+r.attachment.name,'m2-att-preview','leave|'+r.id)}</div>`:'';
      return `<tr><td>${E(studentName(r.studentId))}<small> ${E(r.studentId)}</small></td><td>${badge(r.type,r.type==='公假'?'purple':r.type==='病假'?'orange':'')}<small style="display:block;margin-top:4px">${r.mode==='course'?'单次课':`连续 ${r.days} 天（${r.sessionCount||0} 次课）`}</small></td><td class="record-title">${E(r.startDate===r.endDate?r.startDate:`${r.startDate} 至 ${r.endDate}`)}<small>${E(coursesText)}</small></td><td class="record-title">${E(r.reason)}${r.material?`<small>证明：${E(r.material)}</small>`:''}${attHtml}</td><td class="record-title">${badge(r.stage,leaveColor(r.stage))}${revHtml?`<small>${E(revHtml)}</small>`:''}${syncHtml}</td><td>${ops.join(' ')||'—'}</td></tr>`;
    }).join('')}</tbody></table></div>`:empty('暂无请假申请记录');
    return `<section class="panel">${toolbar}${stats}${body}</section><div class="notice-info">审批规则：单次课或 ≤2 天短假由任课教师直批；≥3 天长假经教师核实后转教务终审。终审通过后自动回写对应课次考勤为「请假」（原记缺勤自动更正）。</div>`;
  }

  function openLeaveForm(){
    const s=getState();
    if(!s.courses.length)return toast('当前没有已选课程',true);
    const html=`<form id="m3-leave-form"><div class="form-grid">`+
      selectField('请假方式','mode',[['course','按单次课请假（任课教师直批）'],['range','按日期区间请假（≤2天教师直批 / ≥3天教务终审）']],'course')+
      selectField('请假类型','type',LEAVE_TYPES.map(v=>[v,v]),'病假')+
      `<label class="field" data-lmode="course">选择课程<select name="courseId">${s.courses.map(c=>`<option value="${E(c.id)}">${E(courseLabel(c))}</option>`).join('')}</select></label>`+
      field('开始日期','startDate',today(),'date')+
      `<label class="field hidden" data-lmode="range">结束日期<input name="endDate" type="date" value="${E(today())}"></label>`+
      `<div class="field full"><small id="m3-leave-hint">单次课请假由任课教师审批，通过后自动同步当天考勤。</small></div>`+
      field('请假事由','reason','','textarea','maxlength="500"')+
      `<label class="field full">证明材料说明或凭证编号（选填）<input name="material" maxlength="500" placeholder="如：校医院病假条 #2026-1020"></label>`+
      `<div class="field full"><span>上传证明附件（选填，≤1 MB，如病假条照片/PDF）</span><input type="file" id="m3-leave-file"></div>`+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交请假申请${icon('check')}</button></div></form>`;
    modal('发起请假申请',html,true);
    const form=document.querySelector('#m3-leave-form');
    const sync=()=>{
      const isRange=form.elements.mode.value==='range';
      form.querySelector('[data-lmode="course"]').classList.toggle('hidden',isRange);
      form.querySelector('[data-lmode="range"]').classList.toggle('hidden',!isRange);
      const hint=document.querySelector('#m3-leave-hint');
      if(isRange){
        const d1=form.elements.startDate.value, d2=form.elements.endDate.value;
        const days=d1&&d2?Math.round((Date.parse(d2)-Date.parse(d1))/86400000)+1:1;
        hint.textContent=days>=3?`当前连续请假 ${days} 天（≥3 天），需任课教师核实后转教务终审，通过后自动同步区间内全部已排课次考勤。`:`当前连续请假 ${Math.max(1,days)} 天（≤2 天），任课教师批准后即自动同步区间内全部已排课次考勤。`;
      }else hint.textContent='单次课请假由任课教师直批，通过后自动同步当天该课考勤。';
    };
    form.elements.mode.onchange=sync;
    form.elements.startDate.onchange=sync;
    form.elements.endDate.onchange=sync;
    sync();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        const mode=form.elements.mode.value;
        const file=document.querySelector('#m3-leave-file').files[0];
        let attachment=null;
        if(file){
          const cid=mode==='course'?form.elements.courseId.value:(s.courses[0]?.id||'');
          attachment=await uploadFile(file,cid,{backend:isBackend(),csrf:getCsrf()});
        }
        await mutate('leave.submit',{
          mode,type:form.elements.type.value,
          courseId:mode==='course'?form.elements.courseId.value:'',
          startDate:form.elements.startDate.value,
          endDate:mode==='course'?form.elements.startDate.value:form.elements.endDate.value,
          reason:form.elements.reason.value,
          material:form.elements.material.value,
          attachment,
        });
        closeModal();toast('请假申请已提交，等待审批');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function openLeaveReview(id){
    const r=(getState().leaveRequests||[]).find(x=>x.id===id);
    if(!r)return;
    const willSync=r.stage==='待教务终审'||r.mode==='course'||r.days<=2;
    const tip=willSync?'点击「通过」后将立即生效，系统自动写入对应课次「请假」考勤（原缺勤自动更正）并通知学生。':'该申请为 ≥3 天长假，教师核实通过后将流转至教务管理员终审。';
    const html=`<form id="m3-lrev-form"><div class="notice-info" style="margin-bottom:14px"><b>${E(studentName(r.studentId))}（${E(r.studentId)}）</b> · ${E(r.type)} · ${E(r.startDate===r.endDate?r.startDate:`${r.startDate} 至 ${r.endDate}`)}（${r.days} 天）<br>涉及课程：${E((r.courseIds||[]).map(courseName).join('、'))}<br>请假事由：${E(r.reason)}${r.material?`<br>证明材料：${E(r.material)}`:''}</div>`+
      `<p class="tiny muted" style="margin:0 0 12px">${E(tip)}</p><div class="form-grid">`+
      selectField('审批结论','decision',[['通过','通过'],['驳回','驳回']],'通过',true)+
      field('审批意见','opinion','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交审批${icon('check')}</button></div></form>`;
    modal(r.stage==='待教务终审'?'长假教务终审':'教师请假审批',html);
    const form=document.querySelector('#m3-lrev-form');
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('leave.review',{id,decision:form.elements.decision.value,opinion:form.elements.opinion.value});
        closeModal();toast('请假审批已完成');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function renderAppealsPanel(){
    const s=getState(), u=getUser(), f=getFilters();
    const all=s.gradeAppeals||[];
    const stageFilter=f.m3Stage||'all';
    const rows=all.filter(r=>(f.course==='all'||!f.course||r.courseId===f.course)&&(stageFilter==='all'||r.stage===stageFilter));
    const stages=[['all','全部状态'],['待教师核查','待教师核查'],['待教务终审','待教务终审'],['已改分','已改分'],['维持原分','维持原分'],['已驳回','已驳回']];
    const toolbar=`<div class="toolbar"><select data-filter="course" aria-label="申诉课程"><option value="all" ${f.course==='all'?'selected':''}>全部课程</option>${s.courses.map(c=>`<option value="${E(c.id)}" ${f.course===c.id?'selected':''}>${E(courseLabel(c))}</option>`).join('')}</select><select data-filter="m3Stage" aria-label="申诉状态">${stages.map(([v,l])=>`<option value="${E(v)}" ${stageFilter===v?'selected':''}>${E(l)}</option>`).join('')}</select><span class="spacer"></span>${u.role==='student'?btn('＋ 发起成绩复核','m3-appeal-form','',true):''}</div>`;
    const stats=`<div class="stats-inline"><span><b>${all.length}</b>条复核单</span><span><b>${all.filter(x=>x.stage==='待教师核查').length}</b>待教师核查</span><span><b>${all.filter(x=>x.stage==='待教务终审').length}</b>待教务终审</span><span><b>${all.filter(x=>x.stage==='已改分').length}</b>已改分生效</span></div>`;
    const body=rows.length?`<div class="table-wrap"><table><thead><tr><th>学生</th><th>课程 / 分项</th><th>分数变化</th><th>申诉理由与核查意见</th><th>状态</th><th>操作</th></tr></thead><tbody>${rows.map(r=>{
      const ops=[];
      if(u.role==='student'&&r.stage==='待教师核查')ops.push(textBtn('撤回','m3-appeal-cancel',r.id));
      if(u.role==='teacher'&&r.stage==='待教师核查')ops.push(btn('核查处理','m3-appeal-review',r.id,true,'small'));
      if(isAdmin()&&r.stage==='待教务终审')ops.push(btn('教务终审','m3-appeal-review',r.id,true,'small'));
      const revHtml=(r.reviews||[]).map(rv=>`${rv.byName}（${rv.decision}${rv.proposedScore!=null?' → '+rv.proposedScore:''}）：${rv.opinion}`).join(' / ');
      const scoreText=r.proposedScore!=null?`${r.oldScore} → <b class="score">${r.proposedScore}</b>`:`${r.oldScore}`;
      return `<tr><td>${E(studentName(r.studentId))}<small> ${E(r.studentId)}</small></td><td><strong>${E(courseName(r.courseId))}</strong><small style="display:block">${E(APPEAL_FIELD_LABELS[r.field]||r.field)}</small></td><td>${scoreText}${r.newEffective!=null?`<small style="display:block;color:var(--green)">最新总评 ${Number(r.newEffective).toFixed(1)}</small>`:''}</td><td class="record-title">${E(r.reason)}${revHtml?`<small>${E(revHtml)}</small>`:''}</td><td>${badge(r.stage,appealColor(r.stage))}</td><td>${ops.join(' ')||'—'}</td></tr>`;
    }).join('')}</tbody></table></div>`:empty('暂无成绩复核申诉记录');
    return `<section class="panel">${toolbar}${stats}${body}</section><div class="notice-info">复核规则：同一课程同时仅限 1 条进行中申诉；任课教师核卷后可决定「维持原分」或「建议改分」，建议改分须经教务终审批准后自动更正成绩、重算总评绩点并留存操作日志。</div>`;
  }

  function openAppealForm(){
    const s=getState(), u=getUser();
    const graded=s.grades.filter(g=>g.studentId===u.id);
    if(!graded.length)return toast('暂无已登记的课程成绩',true);
    const html=`<form id="m3-appeal-form"><div class="form-grid">`+
      selectField('选择课程','courseId',graded.map(g=>[g.courseId,courseName(g.courseId)]),graded[0].courseId)+
      `<label class="field">复核分项<select name="field" required></select></label>`+
      field('复核理由与核查要点','reason','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交成绩复核${icon('check')}</button></div></form>`;
    modal('发起成绩复核申诉',html);
    const form=document.querySelector('#m3-appeal-form');
    const syncFields=()=>{
      const g=graded.find(x=>x.courseId===form.elements.courseId.value);
      const opts=[];
      if(g?.regular!=null)opts.push(['regular',`平时分（当前 ${g.regular} 分）`]);
      if(g?.midterm!=null)opts.push(['midterm',`期中分（当前 ${g.midterm} 分）`]);
      if(g?.final!=null)opts.push(['final',`期末分（当前 ${g.final} 分）`]);
      if(g?.examResult)opts.push(['examPaper',`补缓考卷面分（当前 ${g.examResult.paper} 分）`]);
      form.elements.field.innerHTML=opts.map(([v,l])=>`<option value="${v}">${E(l)}</option>`).join('');
    };
    form.elements.courseId.onchange=syncFields;syncFields();
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        await mutate('appeal.submit',{courseId:form.elements.courseId.value,field:form.elements.field.value,reason:form.elements.reason.value});
        closeModal();toast('成绩复核申诉已提交，等待任课教师核查');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function openAppealReview(id){
    const r=(getState().gradeAppeals||[]).find(x=>x.id===id);
    if(!r)return;
    const isFinal=r.stage==='待教务终审';
    const label=APPEAL_FIELD_LABELS[r.field]||r.field;
    const prevRev=(r.reviews||[]).map(rv=>`${rv.byName}（${rv.decision}）：${rv.opinion}`).join('<br>');
    const decisions=isFinal?[['批准改分','批准改分（立即生效并重算总评绩点）'],['驳回','驳回改分建议']]:[['维持原分','维持原分（直接办结）'],['建议改分','建议改分（提交教务终审）']];
    const html=`<form id="m3-arev-form"><div class="notice-info" style="margin-bottom:14px"><b>${E(studentName(r.studentId))}（${E(r.studentId)}）</b> · ${E(courseName(r.courseId))} · ${E(label)}<br>原成绩：<b>${r.oldScore} 分</b>${r.proposedScore!=null?` → 教师建议更正为：<b>${r.proposedScore} 分</b>`:''}<br>学生理由：${E(r.reason)}${prevRev?`<br>教师初核：${prevRev}`:''}</div><div class="form-grid">`+
      selectField(isFinal?'教务终审结论':'教师核查结论','decision',decisions,decisions[0][0],true)+
      (isFinal?'':`<label class="field full hidden" id="m3-proposed-wrap">建议修改后的分数（0–100，须与原分不同）<input name="proposedScore" type="number" min="0" max="100" step="0.1" value=""></label>`)+
      field('核查 / 审批意见','opinion','','textarea','maxlength="500"')+
      `</div><div class="form-error" role="alert"></div><div class="form-footer">${btn('取消','close')}<button type="submit" class="btn primary">提交结论${icon('check')}</button></div></form>`;
    modal(isFinal?'成绩复核教务终审':'任课教师成绩核查',html);
    const form=document.querySelector('#m3-arev-form');
    if(!isFinal){
      const sync=()=>{
        const show=form.elements.decision.value==='建议改分';
        document.querySelector('#m3-proposed-wrap').classList.toggle('hidden',!show);
        form.elements.proposedScore.required=show;
      };
      form.elements.decision.onchange=sync;sync();
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{
        const payload={id,decision:form.elements.decision.value,opinion:form.elements.opinion.value};
        if(!isFinal&&payload.decision==='建议改分')payload.proposedScore=form.elements.proposedScore.value;
        await mutate('appeal.review',payload);
        closeModal();toast(isFinal?'终审已完成':'成绩核查已提交');
      }catch(err){
        const box=form.querySelector('.form-error');box.textContent=err.message;box.style.display='block';submit.disabled=false;
      }
    };
  }

  function handleAction(action, id){
    switch(action){
      case'm3-leave-form':return openLeaveForm();
      case'm3-leave-cancel':return confirmAction('撤回请假申请','确认撤回这条审批中的请假申请吗？',()=>mutate('leave.cancel',{id}));
      case'm3-leave-review':return openLeaveReview(id);
      case'm3-appeal-form':return openAppealForm();
      case'm3-appeal-cancel':return confirmAction('撤回成绩复核','确认撤回这条成绩复核申诉吗？',()=>mutate('appeal.cancel',{id}));
      case'm3-appeal-review':return openAppealReview(id);
      default:return false;
    }
  }

  return {renderLeavesPanel,renderAppealsPanel,pendingLeaveCount,pendingAppealCount,handleAction};
}
