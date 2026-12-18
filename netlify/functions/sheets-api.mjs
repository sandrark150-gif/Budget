import { validSession } from './_auth.mjs';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
export default async (request)=>{
 if(request.method!=='POST') return json({error:'POST only'},405);
 const url=process.env.SHEETS_WEB_APP_URL, secret=process.env.SHEETS_API_SECRET;
 if(!url||!secret) return json({error:'Google Sheets is not configured. Set SHEETS_WEB_APP_URL and SHEETS_API_SECRET.'},503);
 try{const body=await request.json();const auth=request.headers.get('authorization')||'';const token=auth.startsWith('Bearer ')?auth.slice(7):'';if(!await validSession(token))return json({error:'Website session is locked. Please log in again.'},401);const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,secret})});const text=await r.text();let data;try{data=JSON.parse(text)}catch{throw new Error('Apps Script returned a non-JSON response: '+text.slice(0,180))}return json(data,r.ok?200:502)}catch(e){console.error('Sheets API error:',e);return json({error:e.message||'Google Sheets request failed'},502)}
};
