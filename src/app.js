/* View/controller layer. No backend, no third-party scripts, no remote requests. */
(function(){
  'use strict';
  const E=window.CampusSpend,$=id=>document.getElementById(id),storeKey='campusspend.v1',pageSize=8;
  const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});
  const fmt=x=>money.format(x/100);
  const dateFmt=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const monthFmt=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
  const currentDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const monthLabel=m=>monthFmt.format(new Date(m+'-01T00:00:00Z'));
  const categoryIcons=['F','T','L','S','E','N','O'];
  let state,month=currentDay().slice(0,7),page=1,editId=null,preview=null,noticeTimer=null,showAllRecurring=false,backupPreview=null;
  const controls={month:$('month'),search:$('search'),category:$('category-filter'),sort:$('sort')};
  function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function id(){return globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
  function tell(message, error=false){
    const n=$('notice');n.textContent=message;n.classList.toggle('danger',error);n.hidden=false;clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{n.hidden=true;},8000);
  }
  function save(){
    try{localStorage.setItem(storeKey,JSON.stringify(state));return true;}
    catch{tell('Saved for this session only; browser storage is unavailable or full. Export CSV to preserve your records.',true);return false;}
  }
  function load(){
    let data=null;
    try{data=localStorage.getItem(storeKey);}catch{tell('Browser storage is unavailable; changes will last only for this session.',true);}
    state=E.loadState(data,E.sampleState);
    if(!data)save();
  }
  function setText(key,val){$(key).textContent=val;}
  function setColor(node,color){node.classList.remove('positive','negative');if(color)node.classList.add(color);}
  function renderOverview(){
    const s=E.summarize(state.transactions,month,E.budgetsFor(state,month));
    setText('total',fmt(s.total));setText('budget-value',fmt(s.budget));setText('remaining',fmt(s.remaining));setText('count',String(s.count));
    const delta=$('comparison');delta.textContent=s.delta===null?'No previous-month spending':(s.delta===0?'Same as last month':Math.abs(s.delta).toFixed(1)+'% '+(s.delta>0?'more':'less')+' than last month');
    setColor(delta,s.delta===null||s.delta===0?'':s.delta>0?'negative':'positive');
    const status=$('remaining-status');status.textContent=s.remaining>=0?'Within your budget':'Budget exceeded';setColor(status,s.remaining>=0?'positive':'negative');setColor($('remaining'),s.remaining<0?'negative':'');
    const progress=$('budget-progress');progress.classList.toggle('over',s.used>100);progress.setAttribute('aria-valuenow',String(Math.min(100,Math.round(s.used))));progress.setAttribute('aria-valuetext',s.used.toFixed(1)+'% of budget used');progress.firstElementChild.style.width=Math.min(100,s.used)+'%';
    setText('budget-usage',s.used.toFixed(1)+'% used');setText('avg',fmt(s.average)+' average per expense');setText('donut-total',fmt(s.total));
    const peak=s.daily.reduce((a,d)=>d.amount>a.amount?d:a,s.daily[0]);setText('peak-day',peak.amount?dateFmt.format(new Date(month+'-'+String(peak.day).padStart(2,'0')+'T00:00:00Z')):'—');setText('peak-amount',peak.amount?fmt(peak.amount)+' in one day':'No spending yet');setText('active-days',s.daily.filter(d=>d.amount>0).length+' / '+s.daily.length);setText('previous-total',fmt(s.previous));setText('previous-label',monthLabel(E.monthBefore(month)));renderDaily(s);renderCategories(s);renderHistory();renderRecurring(s.total);
  }
  function svg(tag,attrs,text){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;}
  function renderDaily(s){
    const container=$('daily-chart');container.replaceChildren();container.setAttribute('aria-label','Daily expense totals for '+monthLabel(month)+'. '+s.daily.filter(x=>x.amount>0).length+' active spending days. Daily values available below.');
    const W=620,H=246,left=62,right=12,top=12,bottom=34,plotW=W-left-right,plotH=H-top-bottom;
    const maximum=Math.max(10000,...s.daily.map(d=>d.amount));
    const magnitude=Math.pow(10,Math.floor(Math.log10(maximum/4)));
    const tick=Math.ceil(maximum/4/magnitude)*magnitude, limit=tick*4;
    const root=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'presentation','aria-hidden':'true'});
    for(let i=0;i<=4;i++){
      const y=H-bottom-i*tick/limit*plotH;
      root.append(svg('line',{x1:left,y1:y,x2:W-right,y2:y,class:'gridline'}));
      root.append(svg('text',{x:left-7,y:y+4,'text-anchor':'end'},fmt(i*tick)));
    }
    const width=plotW/s.daily.length;
    for(const d of s.daily){
      const x=left+(d.day-1)*width, h=d.amount/limit*plotH;
      const bar=svg('rect',{x:x+width*.17,y:H-bottom-h,width:width*.66,height:h,rx:3,class:'bar'});
      bar.append(svg('title',{},'Day '+d.day+': '+fmt(d.amount)));root.append(bar);
      if(d.day===1||(d.day%5===0&&s.daily.length-d.day>=3)||d.day===s.daily.length)root.append(svg('text',{x:x+width/2,y:H-12,'text-anchor':'middle'},String(d.day)));
    }
    container.append(root);
    const list=$('daily-values');list.replaceChildren();
    for(const d of s.daily){const row=element('div');row.append(element('span','',String(d.day).padStart(2,'0')),element('strong','',fmt(d.amount)));list.append(row);}
  }
  function renderCategories(s){
    const donut=$('donut'), list=$('category-list'),caps=E.categoryBudgetStatus(state,month);list.replaceChildren();
    let start=0;const stops=[];
    for(const cat of s.category){
      const pct=s.total?cat.amount/s.total*100:0;
      if(pct){stops.push(cat.color+' '+start+'% '+(start+pct)+'%');start+=pct;}
      const row=element('div','cat-row');const dot=element('span','cat-dot');dot.style.backgroundColor=cat.color;
      const budget=caps.categories.find(c=>c.label===cat.label);
      row.append(dot,element('span','',cat.label),element('strong','',fmt(cat.amount)+' · '+pct.toFixed(0)+'%'));
      if(budget.limit!==null){
        const capRow=element('div','category-limit-row'),track=element('div','category-limit-track'),fill=element('span'),msg=element('small','',fmt(cat.amount)+' / '+fmt(budget.limit)+' limit');
        fill.style.width=Math.min(100,budget.percent)+'%';if(budget.percent>100){fill.classList.add('over');msg.classList.add('negative');msg.textContent+=' · exceeded';}
        track.append(fill);track.setAttribute('role','progressbar');track.setAttribute('aria-label',cat.label+' limit used');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.min(100,Math.round(budget.percent))));
        capRow.append(track,msg);row.append(capRow);
      }list.append(row);
    }
    setText('category-limit-status',caps.configured?caps.configured+' limit(s) set · '+caps.exceeded+' exceeded'+(caps.allocated>s.budget?' · sum of limits exceeds monthly budget':''):'No optional category limits set.');
    donut.style.background=stops.length?'conic-gradient('+stops.join(',')+')':'var(--line)';
    donut.setAttribute('aria-label',s.total?'Spending breakdown: '+s.category.filter(c=>c.amount).map(c=>c.label+' '+fmt(c.amount)).join(', '):'No spending in this month');
  }
  function renderHistory(){
    const count=Number($('history-range').value);
    const history=E.monthHistory(state,month,count),container=$('history-bars');container.replaceChildren();
    setText('history-total',fmt(history.total));setText('history-average',fmt(history.average));setText('history-over',history.overBudget+' / '+count);
    const max=Math.max(1,...history.rows.flatMap(r=>[r.total,r.budget]));
    for(const r of history.rows){
      const bar=element('div','history-row'), label=element('span','history-label',monthLabel(r.month)), plot=element('div','history-track'),actual=element('span','history-actual'),budget=element('span','history-target');
      actual.style.width=(r.total/max*100)+'%';budget.style.left=(r.budget/max*100)+'%';
      if(r.total>r.budget)actual.classList.add('over');plot.append(actual,budget);
      plot.setAttribute('role','img');plot.setAttribute('aria-label',monthLabel(r.month)+': spent '+fmt(r.total)+', budget '+fmt(r.budget));
      const values=element('div','history-values');values.append(element('strong','',fmt(r.total)),element('small','',' / '+fmt(r.budget)));
      bar.append(label,plot,values);container.append(bar);
    }
    const forecast=E.straightLineProjection(state.transactions,month,currentDay()), n=$('projection');n.replaceChildren();
    if(forecast){
      const budget=E.budgetsFor(state,month),gap=forecast.projected-budget;
      n.classList.toggle('risk',gap>0);n.append(element('strong','','Simple pace estimate: '+fmt(forecast.projected)),element('span','','Based on '+forecast.daysElapsed+' elapsed day(s), recorded spending through today, and '+forecast.daysInMonth+' days in the month. '+(gap>0?'Potential overrun: '+fmt(gap)+'.':'Within budget at this pace.')+' Assumes the current daily average; not a financial forecast.'));
    }else{n.classList.remove('risk');n.textContent='Pace estimates appear for the current month only, after seven days and with recorded spending.';}
  }
  function renderRecurring(monthlyTotal=E.summarize(state.transactions,month,E.budgetsFor(state,month)).total){
    const groups=E.recurringPatterns(state.transactions,month),shown=showAllRecurring?groups:groups.slice(0,5),container=$('recurring-list');
    container.replaceChildren();$('recurring-empty').hidden=groups.length!==0;$('recurring-toggle').hidden=groups.length<=5;
    $('recurring-toggle').setAttribute('aria-expanded',String(showAllRecurring));setText('recurring-toggle',showAllRecurring?'Show fewer patterns':'Show all '+groups.length+' patterns');
    const total=groups.reduce((sum,g)=>sum+g.currentTotal,0);
    setText('recurring-count',groups.length+' pattern(s)');setText('recurring-total',fmt(total));setText('recurring-share',monthlyTotal?(100*total/monthlyTotal).toFixed(1)+'%':'0%');
    for(const g of shown){
      const row=element('div','recurring-row'),main=element('div','recurring-meta'),tag=element('span','pill',g.stable?'Consistent':'Variable'),values=element('div','recurring-values');
      main.append(element('strong','',g.merchant),element('small','',g.category+' · '+g.months+' of 3 months · '+g.currentCount+' selected-month record(s)'));
      values.append(element('strong','',fmt(g.monthlyAverage)),element('small','','Average / active month'));row.append(main,tag,values);container.append(row);
    }
  }
  function criteria(){return {month,q:controls.search.value,category:controls.category.value,sort:controls.sort.value};}
  function displayed(){return E.filter(state.transactions,criteria());}
  function renderTable(){
    const rows=displayed(),totalPages=Math.max(1,Math.ceil(rows.length/pageSize));
    page=Math.min(page,totalPages);
    const start=(page-1)*pageSize, visible=rows.slice(start,start+pageSize);const tbody=$('transaction-rows');tbody.replaceChildren();
    for(const r of visible){
      const tr=element('tr'),merchant=element('td','merchant-column'),merchantWrap=element('div','merchant-cell'),ico=element('span','merchant-icon',categoryIcons[E.categories.indexOf(r.category)]);
      ico.setAttribute('aria-hidden','true');const meta=element('div');meta.append(element('strong','',r.merchant));if(r.note)meta.append(element('small','',r.note));merchantWrap.append(ico,meta);merchant.append(merchantWrap);
      const date=element('td','date-column',dateFmt.format(new Date(r.date+'T00:00:00Z'))),category=element('td','category-column'),pill=element('span','pill'),marker=element('span','dot');marker.style.backgroundColor=E.palette[E.categories.indexOf(r.category)];pill.append(marker,element('span','',r.category));category.append(pill);
      const amount=element('td','right amount-column',fmt(r.amountPaise)),actions=element('td','actions-column'),actionWrap=element('div','table-actions'),edit=element('button','','✎'),del=element('button','','×');
      for(const [b,a,label] of [[edit,'edit','Edit'],[del,'delete','Delete']]){b.type='button';b.dataset.action=a;b.dataset.id=r.id;b.setAttribute('aria-label',label+' '+r.merchant);b.title=label+' expense';}
      actionWrap.append(edit,del);actions.append(actionWrap);tr.append(merchant,date,category,amount,actions);tbody.append(tr);
    }
    $('empty-state').hidden=rows.length!==0;
    setText('result-count',rows.length?('Showing '+(start+1)+'–'+Math.min(start+pageSize,rows.length)+' of '+rows.length+' · '+fmt(rows.reduce((v,r)=>v+r.amountPaise,0))+' filtered total'):'0 transactions');
    setText('page-label',page+' / '+totalPages);$('prev-page').disabled=page===1;$('next-page').disabled=page===totalPages;
  }
  function render(){renderOverview();renderTable();}
  function clearError(dialog){const n=dialog.querySelector('.form-error');n.textContent='';n.hidden=true;}
  function formError(dialog,message){const n=dialog.querySelector('.form-error');n.textContent=message;n.hidden=false;}
  function fillCategories(select){for(const c of E.categories){const op=element('option','',c);op.value=c;select.append(op);}}
  function openExpense(record){
    const d=$('expense-dialog'),f=$('expense-form');f.reset();clearError(d);editId=record?.id??null;setText('expense-heading',record?'Edit expense':'Add expense');
    f.elements.merchant.value=record?.merchant??'';f.elements.date.value=record?.date??(month===currentDay().slice(0,7)?currentDay():month+'-01');f.elements.amount.value=record?(record.amountPaise/100).toFixed(2):'';
    f.elements.category.value=record?.category??E.categories[0];f.elements.note.value=record?.note??'';d.showModal();f.elements.merchant.focus();
  }
  function confirmAction(title,description,action){
    const d=$('confirm-dialog');setText('confirm-heading',title);setText('confirm-description',description);
    d.returnValue='cancel';d.addEventListener('close',()=>{if(d.returnValue==='confirm')action();},{once:true});d.showModal();
  }
  function download(name,contents,mime='text/csv;charset=utf-8'){
    const url=URL.createObjectURL(new Blob([contents],{type:mime}));
    const a=element('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function openImport(){
    const f=$('import-form');f.reset();preview=null;$('confirm-import').disabled=true;$('import-preview').replaceChildren();clearError($('import-dialog'));$('import-dialog').showModal();
  }
  function backupDownload(){
    try{download('campusspend-backup-'+currentDay()+'.json',E.exportBackup(state),'application/json;charset=utf-8');tell('Downloaded full local backup.');}catch(e){tell(e.message,true);}
  }
  function bindCategoryBudgets(){
    const d=$('category-budget-dialog'),form=$('category-budget-form'),fields=$('category-budget-fields');
    $('category-budget-btn').addEventListener('click',()=>{
      clearError(d);fields.replaceChildren();setText('category-budget-description','Optional spending limits for '+monthLabel(month)+'. Leave blank to remove a limit. These do not replace the overall monthly budget.');
      const caps=state.categoryBudgets?.[month]??{};
      for(const label of E.categories){
        const row=element('label','category-budget-input'),title=element('span','',label),input=element('input');
        input.name=label;input.type='number';input.min='.01';input.max='1000000';input.step='.01';input.placeholder='No limit';input.value=caps[label]?(caps[label]/100).toFixed(2):'';row.append(title,input);fields.append(row);
      }
      d.showModal();
    });
    form.addEventListener('submit',ev=>{ev.preventDefault();try{
      const cap=Object.create(null);
      for(const [category,value] of new FormData(form))if(value.trim())cap[category]=E.parseMoney(value);
      state.categoryBudgets??={};state.categoryBudgets[month]=cap;
      const saved=save();d.close();renderOverview();if(saved)tell('Category limits updated.');
    }catch(e){formError(d,e.message);}});
  }
  function bindBackup(){
    $('backup-btn').addEventListener('click',backupDownload);$('backup-before-restore').addEventListener('click',backupDownload);
    const dialog=$('restore-dialog'),form=$('restore-form'),box=$('restore-preview'),confirm=$('restore-confirm'),check=$('replace-confirm');
    let generation=0;
    const sync=()=>{confirm.disabled=!backupPreview||!check.checked;};
    $('restore-btn').addEventListener('click',()=>{form.reset();backupPreview=null;generation++;box.replaceChildren();clearError(dialog);sync();dialog.showModal();});
    check.addEventListener('change',sync);
    $('backup-file').addEventListener('change',async ev=>{
      const seq=++generation;backupPreview=null;check.checked=false;box.replaceChildren();clearError(dialog);sync();
      try{
        const file=ev.currentTarget.files[0];if(!file)return;
        if(file.size>E.limits.backupBytes)throw Error('Maximum backup size is 8 MB.');
        const parsed=E.parseBackup(await file.text());if(seq!==generation)return;
        backupPreview=parsed;box.append(element('p','','Valid backup: '+parsed.transactions.length+' transaction(s), '+Object.keys(parsed.budgets).length+' custom monthly budget(s), '+Object.values(parsed.categoryBudgets).reduce((n,v)=>n+Object.keys(v).length,0)+' category limit(s).'));
        const dates=parsed.transactions.map(t=>t.date).sort();if(dates.length)box.append(element('p','','Date range: '+dates[0]+' to '+dates[dates.length-1]+'.'));
        box.append(element('p','','Existing ledger: '+state.transactions.length+' transaction(s). Nothing will change until confirmed.'));sync();
      }catch(e){if(seq===generation)formError(dialog,e.message);}
    });
    dialog.addEventListener('close',()=>{generation++;backupPreview=null;});
    form.addEventListener('submit',ev=>{
      ev.preventDefault();if(!backupPreview||!check.checked)return;
      state=backupPreview;month=currentDay().slice(0,7);controls.month.value=month;controls.search.value='';controls.category.value='';controls.sort.value='date-desc';page=1;
      const saved=save();dialog.close();render();if(saved)tell('Full backup restored: '+state.transactions.length+' expenses and monthly budgets.');
    });
  }
  function theme(){
    let dark=document.documentElement.dataset.theme==='dark';
    document.documentElement.dataset.theme=dark?'light':'dark';$('theme-toggle').setAttribute('aria-pressed',String(!dark));$('theme-toggle').querySelector('span').textContent=dark?'Dark mode':'Light mode';
    try{localStorage.setItem('campusspend.theme',dark?'light':'dark');}catch{}
  }
  function bind(){
    controls.month.value=month;
    bindBackup();bindCategoryBudgets();
    $('history-range').addEventListener('change',renderHistory);
    $('recurring-toggle').addEventListener('click',()=>{showAllRecurring=!showAllRecurring;renderRecurring();});
    controls.month.addEventListener('change',()=>{if(!E.validDate(controls.month.value+'-01')){controls.month.value=month;return;}month=controls.month.value;page=1;render();});
    controls.search.addEventListener('input',()=>{page=1;renderTable();});
    for(const control of [controls.category,controls.sort])control.addEventListener('change',()=>{page=1;renderTable();});
    $('clear-filters').addEventListener('click',()=>{controls.search.value='';controls.category.value='';controls.sort.value='date-desc';page=1;renderTable();});
    $('prev-page').addEventListener('click',()=>{page--;renderTable();});$('next-page').addEventListener('click',()=>{page++;renderTable();});
    fillCategories(controls.category);fillCategories($('expense-form').elements.category);
    for(const button of [$('add-expense'),$('empty-add')])button.addEventListener('click',()=>openExpense());
    document.querySelectorAll('.close-dialog').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
    $('expense-form').addEventListener('submit',ev=>{
      ev.preventDefault();try{
        const f=Object.fromEntries(new FormData(ev.currentTarget)),record=E.normalize(f,editId??id());
        if(editId===null&&state.transactions.length>=E.limits.rows)throw Error('Maximum number of transactions reached.');
        if(editId!==null)state.transactions=state.transactions.map(x=>x.id===editId?record:x);else state.transactions.push(record);
        const wasEdit=editId!==null;const saved=save();$('expense-dialog').close();
        month=record.date.slice(0,7);controls.month.value=month;controls.search.value='';controls.category.value='';page=1;render();
        if(saved)tell(wasEdit?'Expense updated.':'Expense added.');
      }catch(e){formError($('expense-dialog'),e.message);}
    });
    $('transaction-rows').addEventListener('click',ev=>{
      const b=ev.target.closest('button[data-action]');if(!b)return;
      const record=state.transactions.find(x=>x.id===b.dataset.id);if(!record)return;
      if(b.dataset.action==='edit')openExpense(record);
      else confirmAction('Delete expense?','Remove '+record.merchant+' ('+fmt(record.amountPaise)+')? This cannot be undone.',()=>{
        state.transactions=state.transactions.filter(x=>x.id!==record.id);const saved=save();render();if(saved)tell('Expense deleted.');
      });
    });
    $('edit-budget').addEventListener('click',()=>{const f=$('budget-form');clearError($('budget-dialog'));setText('budget-month','Set a limit for '+monthLabel(month)+'. Other months are unchanged.');f.elements.amount.value=(E.budgetsFor(state,month)/100).toFixed(2);$('budget-dialog').showModal();});
    $('budget-form').addEventListener('submit',ev=>{ev.preventDefault();try{state.budgets[month]=E.parseMoney(ev.currentTarget.elements.amount.value);const saved=save();$('budget-dialog').close();renderOverview();if(saved)tell('Monthly budget updated.');}catch(e){formError($('budget-dialog'),e.message);}});
    $('export-btn').addEventListener('click',()=>{const rows=displayed();if(!rows.length){tell('No transactions match the current filters.',true);return;}download('campusspend-'+month+'.csv',E.exportCSV(rows));tell('Exported '+rows.length+' filtered transactions.');});
    $('import-btn').addEventListener('click',openImport);
    $('download-template').addEventListener('click',()=>download('campusspend-template.csv',E.exportCSV([E.normalize({date:currentDay(),merchant:'Example purchase',category:'Other',amount:'25.00',note:'Fictional sample'},id())])));
    let importGeneration=0;
    $('csv-file').addEventListener('change',async ev=>{
      const generation=++importGeneration;preview=null;$('confirm-import').disabled=true;clearError($('import-dialog'));const box=$('import-preview');box.replaceChildren();
      try{
        const file=ev.currentTarget.files[0];if(!file)return;
        if(file.size>E.limits.bytes)throw Error('Maximum 2 MB file size.');
        const result=E.parseCSV(await file.text());if(generation!==importGeneration)return;
        box.append(element('p','',result.valid.length+' valid record(s), '+result.errors.length+' invalid record(s).'));
        if(result.errors.length){
          const li=element('ul');for(const err of result.errors.slice(0,10))li.append(element('li','','Record '+err.record+': '+err.message));box.append(li);if(result.errors.length>10)box.append(element('p','','Additional errors omitted.'));
          throw Error('Fix all invalid records before importing. Nothing has been changed.');
        }
        preview=result.valid;$('confirm-import').disabled=false;box.append(element('p','','Duplicates will be skipped; existing data is not overwritten.'));
      }catch(e){if(generation===importGeneration)formError($('import-dialog'),e.message);}
    });
    $('import-dialog').addEventListener('close',()=>{importGeneration++;preview=null;});
    $('import-form').addEventListener('submit',ev=>{ev.preventDefault();if(!preview)return;try{const result=E.mergeImport(state.transactions,preview,id);state.transactions=result.transactions;const saved=save();$('import-dialog').close();page=1;render();if(saved)tell('Imported '+result.added+' expenses; skipped '+result.duplicates+' duplicate(s).');}catch(e){formError($('import-dialog'),e.message);}});
    $('reset-demo').addEventListener('click',()=>confirmAction('Reset demo data?','This replaces all local expense records and monthly budgets with fictional demo data. Export any records you want to retain first.',()=>{state=E.sampleState();month=currentDay().slice(0,7);controls.month.value=month;controls.search.value='';controls.category.value='';controls.sort.value='date-desc';page=1;const saved=save();render();if(saved)tell('Demo data restored.');}));
    $('theme-toggle').addEventListener('click',theme);
    try{if(localStorage.getItem('campusspend.theme')==='dark'){document.documentElement.dataset.theme='dark';$('theme-toggle').setAttribute('aria-pressed','true');$('theme-toggle').querySelector('span').textContent='Light mode';}}catch{}
    document.querySelectorAll('.nav-link').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('.nav-link').forEach(x=>x.classList.remove('active'));a.classList.add('active');}));
  }
  load();bind();render();
})();
