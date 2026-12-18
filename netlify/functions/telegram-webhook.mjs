import { savePin, isValidPin, issueUnlockCode } from './_auth.mjs';
import { getStore } from "@netlify/blobs";
const store=getStore("budget-analyzer");
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const menu={keyboard:[
 [{text:"➕ Add Expense"},{text:"💰 Add Income"}],
 [{text:"🗓️ Expected Expense"},{text:"📊 Summary"}],
 [{text:"📄 Export PDF"},{text:"📅 Daily Limit"}],
 [{text:"💳 Add Debt"},{text:"🏦 Fund Update"}],
 [{text:"🔁 Add Recurring"},{text:"🎯 Fund Target"}],
 [{text:"📚 View Records"},{text:"⚙️ Set Budget"}],
 [{text:"🔐 Reset Website PIN"},{text:"🔓 Unlock Website"}],
 [{text:"❌ Cancel"},{text:"❓ Help"}]
],resize_keyboard:true,is_persistent:true};
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date());
const money=n=>"₹"+(Number(n)||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
export default async request=>{
 if(request.method!=="POST") return json({error:"POST only"},405);
 if(!process.env.TELEGRAM_WEBHOOK_SECRET || request.headers.get("x-telegram-bot-api-secret-token")!==process.env.TELEGRAM_WEBHOOK_SECRET) return json({error:"Unauthorized"},401);
 try{
  const u=await request.json(), msg=u.message, chat=msg?.chat?.id, text=String(msg?.text||"").trim();
  if(!chat||!text) return json({ok:true});
  if(String(chat)!==String(process.env.TELEGRAM_CHAT_ID)) return json({ok:true});
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(!token) throw Error("TELEGRAM_BOT_TOKEN is missing");
  const send=async t=>{const r=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text:t,reply_markup:menu})});const d=await r.json();if(!r.ok||!d.ok)throw Error("Telegram sendMessage: "+(d.description||r.status));return d;};
  const sendPdf=async(b64,filename)=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const form=new FormData();form.append("chat_id",String(chat));form.append("document",new Blob([bytes],{type:"application/pdf"}),filename);const r=await fetch(`https://api.telegram.org/bot${token}/sendDocument`,{method:"POST",body:form});const d=await r.json();if(!r.ok||!d.ok)throw Error("Telegram sendDocument: "+(d.description||r.status));};
  const api=async payload=>{const url=process.env.SHEETS_WEB_APP_URL,secret=process.env.SHEETS_API_SECRET;if(!url||!secret)throw Error("Google Sheets is not configured in Netlify");const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...payload,secret})});const d=await r.json();if(!r.ok||d.ok===false)throw Error(d.error||"Google Sheets request failed");return d;};
  const key=`tg-state-${chat}`, state=await store.get(key,{type:"json"})||null;
  const begin=(step,extra={})=>store.setJSON(key,{step,...extra});
  if(text==="/start"||text==="❓ Help"){await store.delete(key);await send("Welcome! Use the buttons to manage your finances. Use Reset Website PIN to set/change your six-digit PIN, or Unlock Website to generate a one-time unlock code. All records are stored in Google Sheets. For PDF reports, choose Export PDF and enter start and end dates as YYYY-MM-DD.");return json({ok:true});}
  if(text==="❌ Cancel"){await store.delete(key);await send("Cancelled.");return json({ok:true});}
  if(text==="🔐 Reset Website PIN") { await begin("resetPin"); await send("Enter your new 6-digit website PIN as a message. Do not share it with anyone. This replaces the previous PIN; existing website sessions will be invalidated."); return json({ok:true}); }
  if(text==="🔓 Unlock Website") { const code=await issueUnlockCode(); await send(`Your one-time website unlock code is: ${code}\nEnter it on the website using “Telegram unlock”. It expires in 5 minutes and can be used once. Keep it private.`); return json({ok:true}); }
  const flows={"➕ Add Expense":{step:"tx",type:"expense"},"💰 Add Income":{step:"tx",type:"income"},"🗓️ Expected Expense":{step:"expected"},"📄 Export PDF":{step:"pdf"},"💳 Add Debt":{step:"debt"},"🏦 Fund Update":{step:"fund"},"⚙️ Set Budget":{step:"budget"},"📅 Daily Limit":{step:"limit"},"🔁 Add Recurring":{step:"recurring"},"🎯 Fund Target":{step:"fundTarget"}};
  if(flows[text]){await begin(flows[text].step,flows[text]);const prompts={tx:"Enter: amount category optional note\nExample: 250 groceries lunch",expected:"Enter: amount category due-date(YYYY-MM-DD) optional note",pdf:"Enter report date range: YYYY-MM-DD YYYY-MM-DD",debt:"Enter: debt-name original-amount outstanding-balance interest-rate-percent EMI due-date(YYYY-MM-DD)",fund:"Enter: add/withdraw amount optional-note",budget:"Enter your monthly budget amount",limit:"Enter daily limit amount (0 = automatic calculation)",
recurring:"Enter: name amount due-date(YYYY-MM-DD) frequency(monthly/weekly/yearly) reminder-days",
fundTarget:"Enter your emergency fund target amount"};await send(prompts[flows[text].step]);return json({ok:true});}
  if(text==="📊 Summary"){const d=await api({action:"summary",date:today()});await send(`📊 ${d.month||today().slice(0,7)} summary\nIncome: ${money(d.monthly?.income)}\nExpenses: ${money(d.monthly?.expense)}\nRecurring: ${money(d.monthly?.recurring)}\nExpected: ${money(d.monthly?.expected)}\nDaily limit: ${money(d.dailyLimit)}\nToday's spend: ${money(d.daily?.summaryExpense)}\nToday's over limit: ${money(Math.max(0,(d.daily?.summaryExpense||0)-(d.dailyLimit||0)))}`);return json({ok:true});}
  if(text==="📚 View Records"){const d=await api({action:"getAll"});const a=d.data||{};const recent=[...(a.transactions||[])].sort((x,y)=>String(y.date).localeCompare(String(x.date))).slice(0,8);
   const lines=recent.map(x=>`${x.date} · ${x.type==="income"?"➕":"➖"} ${money(x.amount)} · ${x.category||"Other"}${x.note?" · "+x.note:""}`);
   await send(`📚 Stored records\nTransactions: ${(a.transactions||[]).length}\nExpected expenses: ${(a.expectedExpenses||[]).length}\nRecurring: ${(a.recurring||[]).length}\nDebts: ${(a.debts||[]).length}\nFund history: ${(a.fund?.history||[]).length}\nMonthly budget: ${money(a.settings?.monthlyBudget)}\n\nLatest transactions:\n${lines.join("\\n")||"No transactions yet."}`);return json({ok:true});}
  if(!state){await send("Choose an action using the menu buttons.");return json({ok:true});}
  if(state.step==="resetPin") { if(!isValidPin(text)){await send("PIN must be exactly 6 digits. Enter a new 6-digit PIN.");return json({ok:true});} await savePin(text); await store.delete(key); await send("✅ Website PIN reset successfully. Existing website sessions have been invalidated. Use your new PIN on the Budget Analyzer website. For privacy, delete the PIN message from this Telegram chat."); return json({ok:true}); }
  let result;
  if(state.step==="tx"){
   const m=text.match(/^([0-9]+(?:\.[0-9]{1,2})?)\s+(\S+)(?:\s+([\s\S]+))?$/);if(!m){await send("Format: amount category optional note");return json({ok:true});}
   const tx={id:`tg-${chat}-${msg.message_id}`,date:today(),type:state.type,amount:+m[1],category:m[2],note:m[3]||"",method:"Telegram",source:"telegram"};
   result=await api({action:"addTransaction",transaction:tx});await store.delete(key);
   const spent=Number(result.daily?.summaryExpense)||0,limit=Number(result.dailyLimit)||0,over=Math.max(0,spent-limit);
   await send(`✅ ${state.type} saved in Google Sheets.\n${money(tx.amount)} · ${tx.category}\nToday's total: ${money(spent)}\nDaily allowance: ${money(limit)}${over>0?`\n⚠️ OVERSPENT BY ${money(over)}`:`\nRemaining: ${money(Math.max(0,limit-spent))}`}`);return json({ok:true});
  }
  if(state.step==="expected"){
   const m=text.match(/^([0-9]+(?:\.[0-9]{1,2})?)\s+(\S+)\s+(\d{4}-\d{2}-\d{2})(?:\s+([\s\S]+))?$/);if(!m){await send("Format: amount category YYYY-MM-DD optional note");return json({ok:true});}
   result=await api({action:"addExpectedExpense",expense:{id:`tg-ex-${chat}-${msg.message_id}`,amount:+m[1],category:m[2],dueDate:m[3],note:m[4]||"",source:"telegram"}});await store.delete(key);await send("✅ Expected expense saved to Google Sheets.");return json({ok:true});
  }
  if(state.step==="pdf"){
   const m=text.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{4}-\d{2}-\d{2})$/);if(!m||m[1]>m[2]){await send("Enter valid dates: YYYY-MM-DD YYYY-MM-DD");return json({ok:true});}
   result=await api({action:"rangePdf",startDate:m[1],endDate:m[2]});await sendPdf(result.pdfBase64,`budget-${m[1]}-to-${m[2]}.pdf`);await store.delete(key);await send(`📄 PDF report sent for ${m[1]} to ${m[2]}.`);return json({ok:true});
  }
  if(state.step==="debt"){
   const m=text.match(/^(.+?)\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s+(\d{4}-\d{2}-\d{2})$/);if(!m){await send("Format: name original outstanding rate-percent EMI YYYY-MM-DD");return json({ok:true});}
   result=await api({action:"addDebt",debt:{id:`tg-debt-${chat}-${msg.message_id}`,name:m[1],original:+m[2],balance:+m[3],rate:+m[4],emi:+m[5],due:m[6]}});await store.delete(key);await send("✅ Debt record saved to Google Sheets.");return json({ok:true});
  }
  if(state.step==="fund"){
   const m=text.match(/^(add|withdraw)\s+([0-9.]+)(?:\s+([\s\S]+))?$/i);if(!m){await send("Format: add 500 monthly savings OR withdraw 200 emergency");return json({ok:true});}
   result=await api({action:"fundUpdate",entry:{id:`tg-fund-${chat}-${msg.message_id}`,date:today(),action:m[1].toLowerCase(),amount:+m[2],note:m[3]||""}});await store.delete(key);await send(`✅ Fund updated. Current balance: ${money(result.balance)}`);return json({ok:true});
  }
  if(state.step==="recurring"){
   const m=text.match(/^(.+?)\s+([0-9]+(?:\.[0-9]{1,2})?)\s+(\d{4}-\d{2}-\d{2})\s+(monthly|weekly|yearly)(?:\s+([0-9]{1,2}))?$/i);
   if(!m){await send("Format: name amount YYYY-MM-DD monthly|weekly|yearly reminder-days");return json({ok:true});}
   result=await api({action:"addRecurring",item:{id:`tg-rec-${chat}-${msg.message_id}`,name:m[1],amount:+m[2],dueDate:m[3],frequency:m[4].toLowerCase(),leadDays:Number(m[5]||3)}});
   await store.delete(key);await send("✅ Recurring payment saved to Google Sheets.");return json({ok:true});
  }
  if(state.step==="fundTarget"){
   const n=Number(text);if(!Number.isFinite(n)||n<0){await send("Enter a valid non-negative target amount.");return json({ok:true});}
   result=await api({action:"setFundTarget",value:n});await store.delete(key);await send(`🎯 Emergency fund target saved: ${money(n)}`);return json({ok:true});
  }
  if(state.step==="budget"||state.step==="limit"){
   const n=Number(text);if(!Number.isFinite(n)||n<0){await send("Enter a valid non-negative amount.");return json({ok:true});}
   result=await api({action:"setSetting",key:state.step==="budget"?"monthlyBudget":"dailyLimitOverride",value:n});await store.delete(key);await send(`✅ ${state.step==="budget"?"Monthly budget":"Daily limit"} saved: ${money(n)}`);return json({ok:true});
  }
  await store.delete(key);await send("I couldn't identify that action. Please choose again.");return json({ok:true});
 }catch(e){
  console.error("Telegram webhook processing failed:",e.stack||e.message);
  if(failureChat&&failureToken){
   try{await fetch(`https://api.telegram.org/bot${failureToken}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:failureChat,text:`⚠️ Budget bot error: ${String(e.message||"Processing failed").slice(0,700)}\nPlease try again or contact the administrator.`})});}catch(sendError){console.error("Could not send Telegram error message:",sendError);}
  }
  return json({ok:false,error:e.message||"Processing failed"},200);
 }
};
