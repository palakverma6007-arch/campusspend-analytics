const {test}=require('node:test');const assert=require('node:assert/strict');
const E=require('../src/engine');
const sample=(id,date,category='Learning',amount=125,note='')=>E.normalize({date,merchant:'Books',category,amount,note},id);
test('validates leap years and exact dates',()=>{assert(E.validDate('2024-02-29'));assert(!E.validDate('2025-02-29'));assert(!E.validDate('2026-13-01'));assert(!E.validDate('2026-2-03'));});
test('monetary parsing is precise',()=>{assert.equal(E.parseMoney('0.01'),1);assert.equal(E.parseMoney('129.99'),12999);for(const x of ['-1','0','1.234','1e2','1,000','1000000.01','NaN'])assert.throws(()=>E.parseMoney(x));});
test('normalizes and rejects malformed transactions',()=>{assert.equal(sample('a','2026-01-01').amountPaise,12500);assert.throws(()=>sample('x','2026-01-99'));assert.throws(()=>sample('x','2026-01-01','unknown'));});
test('RFC-style quoted CSV supports commas, newlines, escaped quotes and BOM',()=>{const csv='\uFEFFdate,merchant,category,amount,note\r\n2026-01-01,"Shop, Inc.",Learning,12.50,"Line 1\nLine ""2"""\r\n';const r=E.parseCSV(csv);assert.equal(r.errors.length,0);assert.equal(r.valid[0].merchant,'Shop, Inc.');assert.equal(r.valid[0].note,'Line 1\nLine "2"');assert.equal(r.valid[0].amountPaise,1250);});
test('reports row errors and rejects malformed headers/quoting',()=>{const result=E.parseCSV('date,merchant,category,amount\n2026-01-01,Shop,Learning,10\n2026-02-29,Shop,Learning,10\n2026-01-02,Shop,Learning,-5');assert.equal(result.valid.length,1);assert.deepEqual(result.errors.map(x=>x.record),[3,4]);for(const text of ['a,b\n1,2','date,merchant,category,amount,amount\n1,2,3,4,5','date,merchant,category,amount\n"bad'])assert.throws(()=>E.parseCSV(text));});
test('CSV duplicate detection is stable and generated IDs are unique',()=>{const a=sample('a','2026-02-01');const b=sample('b','2026-02-02');let n=0;const r=E.mergeImport([a],[{...a,id:'x'},b,b],()=>String(++n));assert.equal(r.added,1);assert.equal(r.duplicates,2);assert.equal(r.transactions.length,2);assert.equal(r.transactions[1].id,'1');});
test('round-trip CSV amounts and multiline notes',()=>{const row=sample('a','2026-02-01','Learning',12.95,'Line\nNext');const r=E.parseCSV(E.exportCSV([row]));assert.equal(r.valid[0].amountPaise,row.amountPaise);assert.equal(r.valid[0].note,row.note);});
test('spreadsheet formula payload is neutralized on export',()=>{const row={...sample('a','2026-02-01'),merchant:'=HYPERLINK("evil")'};assert(E.exportCSV([row]).includes('"'+"'=HYPERLINK"));});
test('filters by month category search and sorts without mutation',()=>{const a=sample('a','2026-02-01','Learning',20);const b=sample('b','2026-02-12','Transport',10);const c=sample('c','2026-03-01');const rows=[a,b,c];assert.deepEqual(E.filter(rows,{month:'2026-02',sort:'amount-asc'}).map(x=>x.id),['b','a']);assert.deepEqual(E.filter(rows,{category:'Learning',q:'books'}).map(x=>x.id),['c','a']);assert.deepEqual(rows.map(x=>x.id),['a','b','c']);});
test('summary handles months, previous period, budget overspend and averages',()=>{const rows=[sample('1','2025-12-01','Learning',100),sample('2','2026-01-01','Learning',100),sample('3','2026-01-09','Transport',80)];const s=E.summarize(rows,'2026-01',15000);assert.equal(s.total,18000);assert.equal(s.remaining,-3000);assert.equal(s.delta,80);assert.equal(s.daily.length,31);assert.equal(s.daily[8].amount,8000);assert.equal(s.average,9000);assert.equal(s.category[0].label,'Learning');});
test('empty periods and month rollovers',()=>{assert.equal(E.monthBefore('2026-01'),'2025-12');let s=E.summarize([],'2024-02',10000);assert.equal(s.daily.length,29);assert.equal(s.delta,null);assert.equal(s.total,0);assert.equal(s.average,0);});
test('loads valid state and recovers from corruption',()=>{const state=E.sampleState();const loaded=E.loadState(JSON.stringify(state),()=>null);assert.equal(loaded.transactions.length,state.transactions.length);assert.equal(E.loadState('oops',()=>42),42);assert.equal(E.loadState(JSON.stringify({...state,transactions:[state.transactions[0],state.transactions[0]]}),()=>42),42);});
test('sample has fictional multi-month data and valid budgets',()=>{const s=E.sampleState();assert.equal(new Set(s.transactions.map(r=>r.date.slice(0,7))).size,3);assert(s.transactions.length>=60);assert(s.transactions.every(x=>x.note.includes('Fictional')));assert(E.budgetsFor(s,'2026-01')>0);});
test('month history rolls over years, includes empty months and separate budgets',()=>{
  const s={transactions:[sample('a','2025-12-01','Learning',150),sample('b','2026-01-15','Transport',25)],defaultBudgetPaise:10000,budgets:{'2026-01':20000}};
  const h=E.monthHistory(s,'2026-01',3);
  assert.deepEqual(h.rows.map(x=>[x.month,x.total,x.budget]),[['2025-11',0,10000],['2025-12',15000,10000],['2026-01',2500,20000]]);
  assert.equal(h.total,17500);assert.equal(h.average,5833);assert.equal(h.overBudget,1);
  assert.throws(()=>E.monthHistory(s,'2026-01',99));
});
test('pace estimate excludes future-dated records and historical/early months',()=>{
  const rows=[sample('a','2024-02-01','Learning',100),sample('b','2024-02-12','Learning',100),sample('c','2024-02-28','Learning',500)];
  assert.equal(E.straightLineProjection(rows,'2024-01','2024-02-12'),null);
  assert.equal(E.straightLineProjection(rows,'2024-02','2024-02-06'),null);
  const p=E.straightLineProjection(rows,'2024-02','2024-02-12');
  assert.equal(p.spent,20000);assert.equal(p.projected,48333);assert.equal(p.daysInMonth,29);assert.equal(p.transactions,2);
  assert.equal(E.straightLineProjection([],'2024-02','2024-02-12'),null);
});
test('recurring patterns require consecutive months and group merchant/category separately',()=>{
  const rows=[{...sample('a','2026-01-01','Learning',100),merchant:'Train Pass'},{...sample('b','2026-02-01','Learning',100),merchant:' train pass '},{...sample('c','2026-03-01','Learning',100),merchant:'TRAIN PASS'},{...sample('d','2026-03-02','Transport',30),merchant:'Train Pass'},{...sample('e','2026-02-07','Learning',90),merchant:'Other repeat'},{...sample('f','2026-03-10','Learning',170),merchant:'Other repeat'},{...sample('g','2026-01-08','Learning',75),merchant:'Nonconsecutive'},{...sample('h','2026-03-08','Learning',75),merchant:'Nonconsecutive'}];
  const r=E.recurringPatterns(rows,'2026-03');
  assert.equal(r.length,2);assert.equal(r[0].merchant,'Other repeat');assert.equal(r[0].stable,false);assert.equal(r[0].months,2);
  assert.equal(r[1].merchant,'TRAIN PASS');assert.equal(r[1].stable,true);assert.equal(r[1].months,3);assert.equal(r[1].monthlyAverage,10000);
});
test('full backup round-trips all expenses and monthly budgets',()=>{
  const s=E.sampleState();s.budgets['2026-01']=99999;
  const exported=JSON.parse(E.exportBackup(s));assert.equal(exported.format,'campusspend-backup');assert.equal(exported.version,1);
  const restored=E.parseBackup(JSON.stringify(exported));
  assert.deepEqual(restored.transactions,s.transactions);assert.equal(restored.budgets['2026-01'],99999);assert.equal(restored.defaultBudgetPaise,s.defaultBudgetPaise);
});
test('backup rejects malformed/oversize or duplicate transaction data',()=>{
  const s=E.sampleState();const envelope={format:'campusspend-backup',version:1,data:s};
  assert.throws(()=>E.parseBackup('not json'));assert.throws(()=>E.parseBackup(JSON.stringify({...envelope,version:2})));
  assert.throws(()=>E.parseBackup(JSON.stringify({...envelope,data:{...s,transactions:[s.transactions[0],s.transactions[0]]}})),/duplicate/);
  assert.throws(()=>E.parseBackup(JSON.stringify({...envelope,data:{...s,budgets:{'2026-13':50000}}})),/budget/i);
  assert.throws(()=>E.parseBackup('x'.repeat(E.limits.backupBytes+1)),/8 MB/);
});
test('category limits are optional, scoped by month and present in backups',()=>{
  const s={transactions:[sample('a','2026-01-01','Learning',150),sample('b','2026-01-01','Transport',25)],version:1,defaultBudgetPaise:100000,budgets:{},categoryBudgets:{'2026-01':{Learning:10000,Transport:3000}}};
  const status=E.categoryBudgetStatus(s,'2026-01');assert.equal(status.exceeded,1);assert.equal(status.allocated,13000);assert.equal(status.configured,2);
  assert.equal(status.categories.find(x=>x.label==='Learning').remaining,-5000);assert.equal(status.categories.find(x=>x.label==='Other').limit,null);
  assert.equal(E.categoryBudgetStatus(s,'2026-02').configured,0);
  const restored=E.parseBackup(E.exportBackup(s));assert.equal(restored.categoryBudgets['2026-01'].Learning,10000);
  assert.throws(()=>E.parseBackup(JSON.stringify({format:'campusspend-backup',version:1,data:{...s,categoryBudgets:{'2026-01':{INVALID:123}}}})),/category budget/i);
});
