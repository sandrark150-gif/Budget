import { getStore } from '@netlify/blobs';
import { validSession } from './_auth.mjs';
export default async request => {
  const auth=request.headers.get('authorization')||'';
  const token=auth.startsWith('Bearer ')?auth.slice(7):'';
  if(!await validSession(token)) return new Response(JSON.stringify({error:'Website session is locked. Please log in again.'}),{status:401,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  const store=getStore('budget-analyzer');
  const transactions=await store.get('telegram-transactions',{type:'json'})||[];
  const expectedExpenses=await store.get('telegram-expected-expenses',{type:'json'})||[];
  return new Response(JSON.stringify({transactions,expectedExpenses}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
};
