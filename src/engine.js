/* Pure functional domain layer; all monetary calculations use integer paise. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.CampusSpend=api;
})(typeof globalThis!=='undefined'?globalThis:this, function(){
  'use strict';
  const categories=['Food & dining','Transport','Learning','Shopping','Entertainment','Essentials','Other'];
  const palette=['#5865d8','#19a79a','#f3ae51','#e87a8c','#9166d4','#6f9f5d','#9fa9bc'];
  const limits={rows:10000,bytes:2*1024*1024,backupBytes:8*1024*1024,maxPaise:100000000};
  const dateRe=/^\d{4}-\d{2}-\d{2}$/;
  function validDate(date){
    if(typeof date!=='string'||!dateRe.test(date)) return false;
    const [y,m,d]=date.split('-').map(Number);
    if(y<1900||y>2099||m<1||m>12||d<1) return false;
    return d<=new Date(Date.UTC(y,m,0)).getUTCDate();
  }
  function parseMoney(value){
    const s=String(value??'').trim();
    if(!/^(?:\d+)(?:\.\d{1,2})?$/.test(s)) throw Error('Use a non-negative amount with at most 2 decimal places.');
    const [whole,decimal='']=s.split('.');
    const paise=Number(whole)*100+Number(decimal.padEnd(2,'0'));
    if(!Number.isSafeInteger(paise)||paise<=0||paise>limits.maxPaise) throw Error('Amount must be between ₹0.01 and ₹10,00,000.');
    return paise;
  }
  function normalize(x,id){
    const date=String(x.date??'').trim();
    if(!validDate(date)) throw Error('Date must be valid YYYY-MM-DD (1900–2099).');
    const category=String(x.category??'').trim();
    if(!categories.includes(category)) throw Error('Choose a supported category.');
    const merchant=String(x.merchant??'').trim();
    if(!merchant||merchant.length>120) throw Error('Description must contain 1–120 characters.');
    const note=String(x.note??'').trim();
    if(note.length>200) throw Error('Notes are limited to 200 characters.');
    const amount=Number.isSafeInteger(x.amountPaise)?x.amountPaise:parseMoney(x.amount);
    if(amount<=0||amount>limits.maxPaise) throw Error('Amount is outside the accepted range.');
    return {id:String(id??x.id),date,category,merchant,note,amountPaise:amount};
  }
  function parseCSV(text){
    if(typeof text!=='string'||new TextEncoder().encode(text).length>limits.bytes) throw Error('CSV exceeds the 2 MB import limit.');
    text=text.replace(/^\uFEFF/,'');
    let records=[], row=[], field='', quoted=false, endedQuote=false;
    function finishField(){row.push(field);field='';endedQuote=false;}
    function finishRow(){finishField();if(row.some(v=>v.trim()!=='')) records.push(row);row=[];if(records.length>limits.rows+1) throw Error('CSV exceeds 10,000 rows.');}
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;} else {quoted=false;endedQuote=true;}} else field+=c;continue;}
      if(endedQuote&&c!==','&&c!=='\n'&&c!=='\r') throw Error('Unexpected text after a quoted field.');
      if(c==='"'){if(field!=='') throw Error('Invalid quote in CSV field.');quoted=true;continue;}
      if(c===','){finishField();continue;}
      if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finishRow();continue;}
      field+=c;
    }
    if(quoted) throw Error('CSV has an unclosed quoted field.');
    if(row.length||field||endedQuote) finishRow();
    if(records.length<2)throw Error('CSV must include headers and at least one transaction.');
    const header=records.shift().map(v=>v.trim().toLowerCase());
    if(new Set(header).size!==header.length)throw Error('CSV contains duplicate headers.');
    const required=['date','merchant','category','amount'];
    if(!required.every(k=>header.includes(k)))throw Error('Required headers: date, merchant, category, amount. Optional: note.');
    if(header.some(k=>!required.includes(k)&&k!=='note'))throw Error('Unknown CSV header.');
    const valid=[],errors=[];
    records.forEach((fields,index)=>{
      try{
        if(fields.length!==header.length) throw Error('Incorrect field count.');
        const item=Object.fromEntries(header.map((h,i)=>[h,fields[i]]));
        valid.push(normalize(item,'import-'+index));
      }catch(e){errors.push({record:index+2,message:e.message});}
    });
    return {valid,errors};
  }
  function fingerprint(x){return JSON.stringify([x.date,x.merchant.toLowerCase(),x.category,x.amountPaise,x.note.toLowerCase()]);}
  function mergeImport(existing, imported, idFactory){
    const seen=new Set(existing.map(fingerprint));const added=[];let duplicates=0;
    for(const item of imported){
      const f=fingerprint(item);
      if(seen.has(f)){duplicates++;continue;}
      seen.add(f);added.push({...item,id:idFactory()});
    }
    if(existing.length+added.length>limits.rows)throw Error('Maximum 10,000 transactions. Delete some or split your records.');
    return {transactions:[...existing,...added],added:added.length,duplicates};
  }
  function csvCell(value){let s=String(value??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
  function exportCSV(rows){
    return ['date,merchant,category,amount,note',...rows.map(r=>[r.date,r.merchant,r.category,(r.amountPaise/100).toFixed(2),r.note].map(csvCell).join(','))].join('\r\n')+'\r\n';
  }
  function filter(rows, criteria={}){
    const {month='',category='',q='',sort='date-desc'}=criteria, search=q.trim().toLowerCase();
    let result=rows.filter(x=>(!month||x.date.startsWith(month))&&(!category||x.category===category)&&(!search||[x.merchant,x.category,x.note,x.date].join(' ').toLowerCase().includes(search)));
    const comparator=sort==='date-asc'?(a,b)=>a.date.localeCompare(b.date):sort==='amount-desc'?(a,b)=>b.amountPaise-a.amountPaise:sort==='amount-asc'?(a,b)=>a.amountPaise-b.amountPaise:(a,b)=>b.date.localeCompare(a.date);
    return result.sort((a,b)=>comparator(a,b)||a.id.localeCompare(b.id));
  }
  function monthBefore(month){const [y,m]=month.split('-').map(Number);const dt=new Date(Date.UTC(y,m-2,1));return dt.toISOString().slice(0,7);}
  function summarize(rows, month,budget){
    const period=filter(rows,{month});const total=period.reduce((s,r)=>s+r.amountPaise,0);
    const category=categories.map((label,i)=>({label,color:palette[i],amount:period.filter(r=>r.category===label).reduce((s,r)=>s+r.amountPaise,0)})).sort((a,b)=>b.amount-a.amount);
    const previous=filter(rows,{month:monthBefore(month)}).reduce((s,r)=>s+r.amountPaise,0);
    const [year,mon]=month.split('-').map(Number), days=new Date(Date.UTC(year,mon,0)).getUTCDate();
    const daily=Array.from({length:days},(_,i)=>({day:i+1,amount:0}));
    for(const item of period)daily[Number(item.date.slice(-2))-1].amount+=item.amountPaise;
    const delta=previous?((total-previous)/previous)*100:null;
    return {total,budget,remaining:budget-total,used:budget?total/budget*100:0,count:period.length,average:period.length?Math.round(total/period.length):0,category,previous,delta,daily};
  }
  function budgetsFor(state,month){return state.budgets[month]??state.defaultBudgetPaise;}
  // Period summaries use the same integer-paise ledger as the dashboard.
  function categoryBudgetStatus(state,month){
    const cap=state.categoryBudgets?.[month]??{};
    const categoriesStatus=categories.map(label=>{
      const amount=state.transactions.filter(t=>t.date.startsWith(month)&&t.category===label).reduce((sum,r)=>sum+r.amountPaise,0);
      const limit=cap[label]??null;
      return {label,amount,limit,remaining:limit===null?null:limit-amount,percent:limit===null?null:amount/limit*100};
    });
    const configured=categoriesStatus.filter(c=>c.limit!==null);
    return {categories:categoriesStatus,allocated:configured.reduce((sum,c)=>sum+c.limit,0),configured:configured.length,exceeded:configured.filter(c=>c.amount>c.limit).length};
  }
  function monthHistory(state,endMonth,count=6){
    if(!validDate(endMonth+'-01')||!Number.isInteger(count)||count<2||count>12)throw Error('Select a valid history range (2–12 months).');
    const months=[endMonth];while(months.length<count)months.unshift(monthBefore(months[0]));
    const byMonth=new Map(months.map(m=>[m,{month:m,total:0,count:0,budget:budgetsFor(state,m)}]));
    for(const r of state.transactions){const entry=byMonth.get(r.date.slice(0,7));if(entry){entry.total+=r.amountPaise;entry.count++;}}
    const rows=Array.from(byMonth.values());
    const total=rows.reduce((a,r)=>a+r.total,0);
    return {rows,total,average:Math.round(total/rows.length),overBudget:rows.filter(r=>r.total>r.budget).length};
  }
  // Detect repeated merchant/category patterns, not contractual subscriptions.
  function recurringPatterns(rows,month){
    if(!validDate(month+'-01'))throw Error('Invalid reporting month.');
    const prior=monthBefore(month), older=monthBefore(prior), months=[older,prior,month];
    const groups=new Map();
    for(const r of rows){
      const i=months.indexOf(r.date.slice(0,7));if(i===-1)continue;
      const key=JSON.stringify([r.merchant.trim().toLocaleLowerCase('en-IN'),r.category]);
      if(!groups.has(key))groups.set(key,{merchant:r.merchant,category:r.category,amounts:[0,0,0],counts:[0,0,0]});
      const g=groups.get(key);g.amounts[i]+=r.amountPaise;g.counts[i]++;
      if(i===2)g.merchant=r.merchant;
    }
    return Array.from(groups.values()).filter(g=>g.counts[2]>0&&g.counts[1]>0).map(g=>{
      const present=g.amounts.filter((n,i)=>g.counts[i]>0),avg=Math.round(present.reduce((a,n)=>a+n,0)/present.length);
      const stable=present.every(n=>Math.abs(n-avg)<=avg*.1);
      return {merchant:g.merchant,category:g.category,months:present.length,monthlyAverage:avg,currentTotal:g.amounts[2],currentCount:g.counts[2],stable};
    }).sort((a,b)=>b.monthlyAverage-a.monthlyAverage||a.merchant.localeCompare(b.merchant));
  }
  function straightLineProjection(rows,month,today){
    if(!validDate(today)||month!==today.slice(0,7))return null;
    const [year,mon,day]=today.split('-').map(Number);
    const daysInMonth=new Date(Date.UTC(year,mon,0)).getUTCDate();
    if(day<7)return null;
    const elapsed=rows.filter(r=>r.date.startsWith(month)&&r.date<=today);
    const spent=elapsed.reduce((n,r)=>n+r.amountPaise,0);
    if(!elapsed.length)return null;
    return {spent,projected:Math.round(spent*daysInMonth/day),daysElapsed:day,daysInMonth,transactions:elapsed.length};
  }

  function validateState(s){
      if(!s||typeof s!=='object')throw Error('Invalid ledger data.');
      if(s.version!==1||!Array.isArray(s.transactions)||s.transactions.length>limits.rows||!Number.isSafeInteger(s.defaultBudgetPaise)||s.defaultBudgetPaise<=0||s.defaultBudgetPaise>limits.maxPaise||!s.budgets||typeof s.budgets!=='object'||Array.isArray(s.budgets)) throw Error('Invalid data');
      const ids=new Set();
      for(const x of s.transactions){if(!x||typeof x.id!=='string'||!x.id||x.id.length>150||ids.has(x.id))throw Error('Invalid or duplicate transaction ID.');ids.add(x.id);}
      const clean=s.transactions.map(x=>normalize(x));
      const budgets=Object.create(null);
      for(const [month,amount] of Object.entries(s.budgets)){
        if(!/^\d{4}-\d{2}$/.test(month)||!validDate(month+'-01')||!Number.isSafeInteger(amount)||amount<=0||amount>limits.maxPaise)throw Error('Invalid budget.');
        budgets[month]=amount;
      }
      const categoryBudgets=Object.create(null);
      const input=s.categoryBudgets??{};
      if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid category budgets.');
      for(const [month,cap] of Object.entries(input)){
        if(!validDate(month+'-01')||!cap||typeof cap!=='object'||Array.isArray(cap))throw Error('Invalid category-budget month.');
        const limitsByCategory=Object.create(null);
        for(const [label,amount] of Object.entries(cap)){
          if(!categories.includes(label)||!Number.isSafeInteger(amount)||amount<=0||amount>limits.maxPaise)throw Error('Invalid category budget.');
          limitsByCategory[label]=amount;
        }
        categoryBudgets[month]=limitsByCategory;
      }
      return {version:1,transactions:clean,defaultBudgetPaise:s.defaultBudgetPaise,budgets,categoryBudgets};
  }
  function loadState(raw,fallback){try{return validateState(JSON.parse(raw));}catch{return fallback();}}
  function exportBackup(state){return JSON.stringify({format:'campusspend-backup',version:1,createdAt:new Date().toISOString(),data:validateState(state)},null,2);}
  function parseBackup(text){
    if(typeof text!=='string'||new TextEncoder().encode(text).length>limits.backupBytes)throw Error('Backup exceeds the 8 MB limit.');
    let envelope;try{envelope=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Backup must be valid JSON.');}
    if(!envelope||envelope.format!=='campusspend-backup'||envelope.version!==1)throw Error('Unsupported CampusSpend backup format or version.');
    try{return validateState(envelope.data);}catch(e){throw Error('Invalid backup data: '+e.message);}
  }
  function sampleState(){
    // Fictional transactions over three relative months, useful for comparison and filtering.
    const now=new Date(), current=String(now.getFullYear())+'-'+String(now.getMonth()+1).padStart(2,'0');
    const months=[monthBefore(monthBefore(current)),monthBefore(current),current];
    const template=[
      [1,'Campus canteen','Food & dining',185],[2,'Metro recharge','Transport',450],[3,'Stationery store','Learning',240],
      [4,'Cafe with classmates','Food & dining',360],[5,'Laundry service','Essentials',290],[6,'Bus pass','Transport',350],
      [7,'Course materials','Learning',480],[8,'Grocery run','Essentials',690],[9,'Evening snack','Food & dining',95],
      [10,'Movie night','Entertainment',280],[11,'Pharmacy supplies','Essentials',220],[12,'Online bookstore','Learning',425],
      [13,'Coffee kiosk','Food & dining',135],[14,'Phone recharge','Essentials',299],[15,'Cab share','Transport',210],
      [16,'Sports shop','Shopping',525],[17,'Lunch deal','Food & dining',190],[18,'Stationery store','Learning',145],
      [19,'Weekend outing','Entertainment',375],[20,'Market vegetables','Essentials',410],[21,'Bus ticket','Transport',75],
      [23,'Music subscription','Entertainment',119],[25,'Campus canteen','Food & dining',185],[27,'Other supplies','Other',160]
    ];
    const transactions=months.flatMap((month,i)=>template.slice(0,i===2?20:24).map((t,j)=>({id:'sample-'+i+'-'+j,date:month+'-'+String(t[0]).padStart(2,'0'),merchant:t[1],category:t[2],amountPaise:t[3]*100+(i===0?1500:i===1?700:0),note:'Fictional demo transaction'})));
    return {version:1,transactions,defaultBudgetPaise:850000,budgets:{},categoryBudgets:{[current]:{"Food & dining":130000,"Learning":150000,"Essentials":200000}}};
  }
  return {categories,palette,limits,validDate,parseMoney,normalize,parseCSV,mergeImport,exportCSV,filter,monthBefore,summarize,budgetsFor,categoryBudgetStatus,monthHistory,recurringPatterns,straightLineProjection,loadState,exportBackup,parseBackup,sampleState};
});
