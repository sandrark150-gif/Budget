import { getStore } from "@netlify/blobs";
const store=getStore("budget-analyzer");
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"Content-Type":"application/json"}});
export default async req=>{
 if(req.method==="GET") return json({payments:await store.get("recurring-payments",{type:"json"})||[]});
 if(req.method!=="POST") return json({error:"Method not allowed"},405);
 try{
  const p=await req.json();
  if(!p.id||!p.name||!Number.isFinite(+p.amount)||+p.amount<=0||!["weekly","monthly","yearly"].includes(p.frequency)||!/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate)||!Number.isInteger(+p.leadDays)||+p.leadDays<0||+p.leadDays>30) return json({error:"Invalid payment"},400);
  const a=await store.get("recurring-payments",{type:"json"})||[];
  const clean={id:String(p.id),name:String(p.name).slice(0,80),amount:+p.amount,dueDate:p.dueDate,frequency:p.frequency,leadDays:+p.leadDays,lastNotified:null};
  const i=a.findIndex(x=>x.id===clean.id);if(i>=0)a[i]=clean;else a.push(clean);
  await store.setJSON("recurring-payments",a);return json({ok:true});
 }catch{return json({error:"Could not save payment"},500)}
};