/* Optional end-to-end verification: npm install, npx playwright install chromium, npm run test:browser. */
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const assert=require('node:assert/strict');
const path=resolve(__dirname,'..');
const type={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
const server=createServer(async(req,res)=>{
  try{const file=resolve(path,'.'+(req.url==='/'?'/index.html':req.url));if(!file.startsWith(path+sep))throw Error('forbidden');const body=await readFile(file);res.writeHead(200,{'Content-Type':type[extname(file)]??'text/plain'});res.end(body);}catch{res.writeHead(404);res.end('Not found');}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  let count=0;
  const passed=name=>{console.log('PASS '+name);count++;};
  try{
    const page=await browser.newPage({viewport:{width:1365,height:900},acceptDownloads:true});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const base='http://127.0.0.1:'+server.address().port+'/';
    await page.goto(base);
    await page.locator('#total').waitFor();
    await page.waitForFunction(()=>document.querySelector('#total').textContent!=='—');
    assert.equal(await page.locator('#transaction-rows tr').count(),8);
    assert.equal(await page.locator('#daily-chart svg').count(),1);
    assert.equal(await page.locator('#category-list .cat-row').count(),7);
    passed('dashboard renders charts, KPIs and paginated rows');
    const month=await page.locator('#month').inputValue();
    await page.locator('#next-page').click();assert.equal(await page.locator('#page-label').textContent(),'2 / 3');await page.locator('#prev-page').click();
    await page.locator('#search').fill('not found unique');await page.locator('#empty-state').waitFor({state:'visible'});
    await page.locator('#clear-filters').click();assert.equal(await page.locator('#transaction-rows tr').count(),8);
    passed('pagination and search empty state');
    await page.locator('#add-expense').click();await page.locator('#expense-form [name=merchant]').fill('Automated test expense');await page.locator('#expense-form [name=amount]').fill('123.45');
    await page.locator('#expense-form [name=date]').fill(month+'-05');
    await page.locator('#expense-form [name=category]').selectOption('Learning');await page.locator('#expense-form [name=note]').fill('Test note');
    await page.locator('#expense-form button[type=submit]').click();
    await page.locator('#search').fill('Automated test expense');assert.equal(await page.locator('#transaction-rows tr').count(),1);assert((await page.locator('#transaction-rows').textContent()).includes('123.45'));
    passed('create expense updates the visible transaction list');
    await page.getByRole('button',{name:'Edit Automated test expense'}).click();await page.locator('#expense-form [name=amount]').fill('150.00');await page.locator('#expense-form button[type=submit]').click();
    await page.locator('#search').fill('Automated test expense');assert((await page.locator('#transaction-rows').textContent()).includes('150'));
    await page.reload();await page.locator('#search').fill('Automated test expense');assert.equal(await page.locator('#transaction-rows tr').count(),1);
    passed('edit and persistence across reload');
    await page.getByRole('button',{name:'Delete Automated test expense'}).click();await page.locator('#confirm-dialog button[value=confirm]').click();
    await page.locator('#empty-state').waitFor({state:'visible'});assert.equal(await page.locator('#transaction-rows tr').count(),0);await page.locator('#clear-filters').click();
    passed('confirmed deletion updates ledger and empty state');
    await page.locator('#edit-budget').click();await page.locator('#budget-form [name=amount]').fill('10000');await page.locator('#budget-form button[type=submit]').click();assert((await page.locator('#budget-value').textContent()).includes('10,000'));
    await page.reload();assert((await page.locator('#budget-value').textContent()).includes('10,000'));
    passed('month-specific budget changes persist');
    await page.locator('#import-btn').click();
    await page.locator('#csv-file').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('date,merchant,category,amount\n2026-02-30,Bad,Learning,12')});
    await page.locator('#import-form .form-error').waitFor({state:'visible'});assert(await page.locator('#confirm-import').isDisabled());
    await page.locator('#csv-file').setInputFiles({name:'valid.csv',mimeType:'text/csv',buffer:Buffer.from('date,merchant,category,amount,note\n'+month+'-04,Imported example,Transport,49.95,Test\n'+month+'-04,Imported example,Transport,49.95,Test')});
    await page.waitForFunction(()=>!document.querySelector('#confirm-import').disabled);
    await page.locator('#confirm-import').click();await page.locator('#search').fill('Imported example');assert.equal(await page.locator('#transaction-rows tr').count(),1);
    assert((await page.locator('#notice').textContent()).includes('skipped 1'));
    passed('CSV validation, import and deduplication');
    const downloading=page.waitForEvent('download');await page.locator('#export-btn').click();const download=await downloading;assert(download.suggestedFilename().endsWith('.csv'));
    await page.locator('#clear-filters').click();
    passed('filtered CSV export');
    await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.reload();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    passed('theme preference persisted');
    await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);
    assert.equal(await page.locator('#daily-chart svg').count(),1);
    passed('mobile layout does not overflow page width');
    assert.deepEqual(errors,[]);
    if(process.env.SCREENSHOT_PATH){await page.setViewportSize({width:1365,height:900});await page.locator('#theme-toggle').click();await page.screenshot({path:process.env.SCREENSHOT_PATH,fullPage:true});}
    console.log(count+' browser smoke scenarios passed; no uncaught page errors.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
