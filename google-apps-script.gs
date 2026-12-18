/** Budget Analyzer Google Sheets backend. Deploy as Web app: Execute as Me, access Anyone. */
const SHEET_NAMES = ['Transactions','ExpectedExpenses','Recurring','Debts','EmergencyFund','FundHistory','Settings'];
function doGet(e) { return output_({ok:true,service:'Budget Analyzer Sheets API',version:1}); }
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!body.secret || body.secret !== PropertiesService.getScriptProperties().getProperty('API_SECRET')) return output_({ok:false,error:'Unauthorized'});
    const ss = SpreadsheetApp.getActiveSpreadsheet(); ensureSheets_(ss);
    const action = body.action;
    if (action === 'sync') return output_(sync_(ss, body.data || {}));
    if (action === 'addExpectedExpense') {
      const x=body.expense||{}; if(!(Number(x.amount)>0)) return output_({ok:false,error:'Amount must be positive'});
      upsert_(ss.getSheetByName('ExpectedExpenses'),[x.id||Utilities.getUuid(),x.dueDate||'',Number(x.amount),x.category||'Other',x.note||'',x.source||'telegram']);
      return output_({ok:true,expense:x});
    }
    if (action === 'addTransaction') {
      const tx = body.transaction || {}; if (!(Number(tx.amount)>0)) return output_({ok:false,error:'Amount must be positive'});
      upsert_(ss.getSheetByName('Transactions'), [tx.id || Utilities.getUuid(), tx.date || today_(), tx.type || 'expense', Number(tx.amount), tx.category || 'Other', tx.note || '', tx.method || 'Telegram', tx.source || 'telegram']);
      const summary = summary_(ss, tx.date || today_());
      return output_({ok:true, transaction:tx, daily:summary.daily, dailyLimit:summary.dailyLimit, overspend:Math.max(0,summary.daily.summaryExpense-summary.dailyLimit), exceeded:summary.daily.summaryExpense>summary.dailyLimit});
    }

    if (action === 'addRecurring') {
      const x=body.item||{}; if(!(Number(x.amount)>0) || !x.name || !x.dueDate) return output_({ok:false,error:'Recurring payment needs a name, positive amount and due date'});
      upsert_(ss.getSheetByName('Recurring'),[x.id||Utilities.getUuid(),x.name,Number(x.amount),x.dueDate,x.frequency||'monthly',Number(x.leadDays)||0]);
      return output_({ok:true,item:x});
    }
    if (action === 'setFundTarget') {
      const target=Number(body.value); if(!Number.isFinite(target)||target<0) return output_({ok:false,error:'Target must be a non-negative amount'});
      upsert_(ss.getSheetByName('EmergencyFund'),['target',target]);
      return output_({ok:true,target});
    }
    if (action === 'addDebt') {
      const d=body.debt||{}; if(!(Number(d.balance)>=0)) return output_({ok:false,error:'Invalid debt balance'});
      upsert_(ss.getSheetByName('Debts'),[d.id||Utilities.getUuid(),d.name||'Debt',Number(d.original)||0,Number(d.balance)||0,Number(d.rate)||0,Number(d.emi)||0,d.due||'']);
      return output_({ok:true,debt:d});
    }
    if (action === 'fundUpdate') {
      const x=body.entry||{}; if(!(Number(x.amount)>0) || !['add','withdraw'].includes(x.action)) return output_({ok:false,error:'Invalid fund entry'});
      const sh=ss.getSheetByName('EmergencyFund'), vals=sh.getDataRange().getValues(); let balance=0,target=0;
      vals.slice(1).forEach(r=>{if(r[0]==='balance')balance=Number(r[1])||0;if(r[0]==='target')target=Number(r[1])||0;});
      balance += x.action==='add'?Number(x.amount):-Number(x.amount); if(balance<0)return output_({ok:false,error:'Withdrawal exceeds fund balance'});
      upsert_(sh,['balance',balance]);
      ss.getSheetByName('FundHistory').appendRow([x.id||Utilities.getUuid(),x.date||today_(),x.action,Number(x.amount),x.note||'']);
      return output_({ok:true,balance,target});
    }
    if (action === 'setSetting') {
      if(!['monthlyBudget','dailyLimitOverride'].includes(body.key) || Number(body.value)<0) return output_({ok:false,error:'Invalid setting'});
      upsert_(ss.getSheetByName('Settings'),[body.key,Number(body.value)]);
      return output_({ok:true,key:body.key,value:Number(body.value)});
    }
    if (action === 'rangePdf') {
      const start=String(body.startDate||''), end=String(body.endDate||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end) return output_({ok:false,error:'Invalid date range'});
      const all=readAll_(ss), rows=all.transactions.filter(x=>String(x.date).slice(0,10)>=start && String(x.date).slice(0,10)<=end).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
      const income=rows.filter(x=>x.type==='income').reduce((s,x)=>s+Number(x.amount),0), expense=rows.filter(x=>x.type==='expense').reduce((s,x)=>s+Number(x.amount),0);
      const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
      const bodyRows=rows.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.type)}</td><td>${esc(x.category)}</td><td>${esc(x.note)}</td><td style="text-align:right">${Number(x.amount).toFixed(2)}</td></tr>`).join('');
      const html=`<html><head><style>body{font-family:Arial,sans-serif;padding:28px;color:#222}h1{font-size:20px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #ddd;padding:7px;text-align:left}th{background:#eee}.totals{margin:18px 0;line-height:1.8}</style></head><body><h1>Budget Analyzer — Transaction Report</h1><p>Period: ${esc(start)} to ${esc(end)}</p><div class="totals">Transactions: ${rows.length}<br>Income: ₹${income.toFixed(2)}<br>Expenses: ₹${expense.toFixed(2)}<br>Net: ₹${(income-expense).toFixed(2)}</div><table><tr><th>Date</th><th>Type</th><th>Category</th><th>Note</th><th>Amount (INR)</th></tr>${bodyRows||'<tr><td colspan="5">No transactions in this date range.</td></tr>'}</table></body></html>`;
      const pdf=Utilities.newBlob(html,'text/html','report.html').getAs(MimeType.PDF).setName(`budget-${start}-to-${end}.pdf`);
      return output_({ok:true,pdfBase64:Utilities.base64Encode(pdf.getBytes()),count:rows.length,income,expense});
    }

    if (action === 'summary') return output_(summary_(ss, body.date || today_()));
    if (action === 'getAll') return output_({ok:true,data:readAll_(ss)});
    return output_({ok:false,error:'Unknown action'});
  } catch(err) { return output_({ok:false,error:String(err)}); }
}
function output_(obj){ return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function today_(){ return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata','yyyy-MM-dd'); }
function ensureSheets_(ss){
  const headers={Transactions:['id','date','type','amount','category','note','method','source'],ExpectedExpenses:['id','dueDate','amount','category','note','source'],Recurring:['id','name','amount','dueDate','frequency','leadDays'],Debts:['id','name','original','balance','rate','emi','due'],EmergencyFund:['key','value'],FundHistory:['id','date','action','amount','note'],Settings:['key','value']};
  Object.keys(headers).forEach(n=>{let sh=ss.getSheetByName(n)||ss.insertSheet(n); if(sh.getLastRow()===0) sh.appendRow(headers[n]);});
}
function upsert_(sh,row){ const values=sh.getDataRange().getValues(); let found=-1; for(let i=1;i<values.length;i++){if(String(values[i][0])===String(row[0])){found=i+1;break;}} if(found>0){const width=sh.getLastColumn();const out=row.slice();while(out.length<width)out.push('');sh.getRange(found,1,1,width).setValues([out]);}else sh.appendRow(row); }
function replace_(sh,headers,rows){sh.clearContents();sh.getRange(1,1,1,headers.length).setValues([headers]); if(rows.length)sh.getRange(2,1,rows.length,headers.length).setValues(rows);}
function sync_(ss,d){
 // Merge browser changes by stable ID. Never clear cloud tabs: Telegram may have newer records.
 const specs=[
  ['transactions','Transactions',['id','date','type','amount','category','note','method','source'],x=>[x.id||Utilities.getUuid(),x.date||today_(),x.type||'expense',Number(x.amount)||0,x.category||'',x.note||'',x.method||'Web',x.source||'web']],
  ['expectedExpenses','ExpectedExpenses',['id','dueDate','amount','category','note','source'],x=>[x.id||Utilities.getUuid(),x.dueDate||'',Number(x.amount)||0,x.category||'',x.note||'',x.source||'web']],
  ['recurring','Recurring',['id','name','amount','dueDate','frequency','leadDays'],x=>[x.id||Utilities.getUuid(),x.name||'',Number(x.amount)||0,x.dueDate||'',x.frequency||'monthly',Number(x.leadDays)||0]],
  ['debts','Debts',['id','name','original','balance','rate','emi','due'],x=>[x.id||Utilities.getUuid(),x.name||'',Number(x.original)||0,Number(x.balance)||0,Number(x.rate)||0,Number(x.emi)||0,x.due||'']]
 ];
 const counts={};
 specs.forEach(([key,sheet,headers,map])=>{
  const sh=ss.getSheetByName(sheet), rows=Array.isArray(d[key])?d[key]:[];
  rows.forEach(x=>{if(x&&x.id)upsert_(sh,map(x));});
  counts[key]=sh.getLastRow()>1?sh.getLastRow()-1:0;
 });
 const fund=d.fund||{};
 if(fund.target!==undefined)upsert_(ss.getSheetByName('EmergencyFund'),['target',Number(fund.target)||0]);
 if(fund.balance!==undefined)upsert_(ss.getSheetByName('EmergencyFund'),['balance',Number(fund.balance)||0]);
 (Array.isArray(fund.history)?fund.history:[]).forEach(x=>{if(x&&x.id)upsert_(ss.getSheetByName('FundHistory'),[x.id,x.date||today_(),x.action||'add',Number(x.amount)||0,x.note||'']);});
 const settings=ss.getSheetByName('Settings');
 if(d.budget!==undefined)upsert_(settings,['monthlyBudget',Number(d.budget)||0]);
 if(d.dailyLimit!==undefined)upsert_(settings,['dailyLimitOverride',Number(d.dailyLimit)||0]);
 upsert_(settings,['currency','INR']);
 counts.fundHistory=ss.getSheetByName('FundHistory').getLastRow()>1?ss.getSheetByName('FundHistory').getLastRow()-1:0;
 return {ok:true,counts};
}
function readAll_(ss){const read=n=>{let a=ss.getSheetByName(n).getDataRange().getValues();return a.slice(1).filter(r=>r[0]!=='' ).map(r=>Object.fromEntries(a[0].map((k,i)=>[k,r[i]])));};let settings=read('Settings');let cfg={};settings.forEach(x=>cfg[x.key]=x.value);const fv=read('EmergencyFund');const fund={target:0,balance:0,history:read('FundHistory')};fv.forEach(x=>fund[x.key]=Number(x.value)||0);return {transactions:read('Transactions'),expectedExpenses:read('ExpectedExpenses'),recurring:read('Recurring'),debts:read('Debts'),fund,settings:cfg};}
function summary_(ss,date){const all=readAll_(ss),month=String(date).slice(0,7),tx=all.transactions.filter(x=>String(x.date).slice(0,7)===month),day=tx.filter(x=>String(x.date)===date),expense=day.filter(x=>x.type==='expense').reduce((s,x)=>s+Number(x.amount),0),income=day.filter(x=>x.type==='income').reduce((s,x)=>s+Number(x.amount),0);const budget=Number(all.settings.monthlyBudget)||0, monthDays=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate();const recurring=all.recurring.filter(x=>String(x.dueDate).slice(0,7)===month).reduce((s,x)=>s+Number(x.amount),0);const expected=all.expectedExpenses.filter(x=>String(x.dueDate).slice(0,7)===month).reduce((s,x)=>s+Number(x.amount),0);const override=Number(all.settings.dailyLimitOverride)||0;const dailyLimit=override>0?override:Math.max(0,(budget-recurring-expected)/monthDays);return {ok:true,date,month,dailyLimit,daily:{income,expense,summaryExpense:expense},monthly:{income:tx.filter(x=>x.type==='income').reduce((s,x)=>s+Number(x.amount),0),expense:tx.filter(x=>x.type==='expense').reduce((s,x)=>s+Number(x.amount),0),recurring,expected,budget}};}
