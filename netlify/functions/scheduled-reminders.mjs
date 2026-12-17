import { getStore } from "@netlify/blobs";
export const config = { schedule: "0 3 * * *" }; // 08:30 Asia/Kolkata
const store = getStore("budget-analyzer");
function nextDate(s, frequency) {
  const d = new Date(s+"T12:00:00Z"), original=d.getUTCDate();
  if(frequency==="weekly") d.setUTCDate(d.getUTCDate()+7);
  if(frequency==="monthly"){
    d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
    d.setUTCDate(Math.min(original,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
  }
  if(frequency==="yearly"){
    const m=d.getUTCMonth(),day=d.getUTCDate();d.setUTCDate(1);d.setUTCFullYear(d.getUTCFullYear()+1);d.setUTCMonth(m);
    d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),m+1,0)).getUTCDate()));
  }
  return d.toISOString().slice(0,10);
}
export default async () => {
  const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHAT_ID;
  if(!token||!chat) { console.log("Telegram credentials not configured"); return; }
  const payments=await store.get("recurring-payments",{type:"json"})||[];
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date());
  const now=Date.parse(today+"T00:00:00Z");
  let changed=false;
  for(const p of payments){
    if(!p.dueDate||!p.frequency) continue;
    while(p.dueDate<today){p.dueDate=nextDate(p.dueDate,p.frequency);changed=true;}
    const days=Math.round((Date.parse(p.dueDate+"T00:00:00Z")-now)/86400000);
    if(days>=0&&days<=Number(p.leadDays||0)&&p.lastNotified!==today){
      const message=`🔔 PAYMENT REMINDER\n${p.name}\nAmount: ₹${p.amount}\nDue: ${p.dueDate}\nDays remaining: ${days}`;
      const r=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,text:message})});
      if(r.ok){p.lastNotified=today;changed=true;}
    }
  }
  if(changed) await store.setJSON("recurring-payments",payments);
};