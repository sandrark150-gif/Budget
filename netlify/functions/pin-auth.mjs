import { isValidPin, verifyPin, issueSession, validSession, revokeSession, redeemUnlockCode, pinIsConfigured } from './_auth.mjs';
const json = (body, status=200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store' } });
export default async request => {
  if (request.method !== 'POST') return json({ error:'POST only' },405);
  try {
    const body = await request.json();
    if (body.action === 'status') return json({ ok:true, configured: await pinIsConfigured() });
    if (body.action === 'login') {
      if (!await pinIsConfigured()) return json({ error:'PIN has not been set. Use the authorized Telegram bot to set/reset it.' },409);
      const ip = request.headers.get('x-nf-client-connection-ip') || 'unknown';
      const lockKey = `pin-attempt-${ip.replace(/[^a-zA-Z0-9_-]/g,'_')}`;
      const { getStore } = await import('@netlify/blobs'); const store=getStore('budget-analyzer-auth');
      const attempts = await store.get(lockKey,{type:'json'}) || {count:0,until:0};
      if (attempts.until > Date.now()) return json({error:'Too many attempts. Try again later.'},429);
      if (!await verifyPin(body.pin)) {
        attempts.count++;
        if (attempts.count >= 5) { attempts.count=0; attempts.until=Date.now()+15*60*1000; }
        await store.setJSON(lockKey,attempts);
        return json({error:'Incorrect PIN.'},401);
      }
      await store.delete(lockKey);
      return json({ok:true,...await issueSession()});
    }
    if (body.action === 'unlock') {
      if (!await redeemUnlockCode(body.code)) return json({error:'Invalid or expired Telegram unlock code.'},401);
      return json({ok:true,...await issueSession()});
    }
    if (body.action === 'validate') return json({ok:await validSession(body.token)});
    if (body.action === 'logout') { await revokeSession(body.token); return json({ok:true}); }
    return json({error:'Unknown action'},400);
  } catch (e) { return json({error:e.message || 'Authentication error'},500); }
};
