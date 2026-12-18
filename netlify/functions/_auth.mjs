import { getStore } from '@netlify/blobs';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const store = getStore('budget-analyzer-auth');
const hash = value => createHash('sha256').update(String(value)).digest('hex');
const pinRecord = async () => await store.get('pin-config', { type: 'json' });
export const isValidPin = pin => /^\d{6}$/.test(String(pin || ''));
export async function savePin(pin) {
  if (!isValidPin(pin)) throw new Error('PIN must contain exactly 6 digits.');
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(String(pin), salt, 64).toString('hex');
  await store.setJSON('pin-config', { salt, derived, updatedAt: Date.now() });
}
export async function verifyPin(pin) {
  const cfg = await pinRecord();
  if (!cfg?.salt || !cfg?.derived || !isValidPin(pin)) return false;
  const candidate = scryptSync(String(pin), cfg.salt, 64);
  const expected = Buffer.from(cfg.derived, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
export async function issueSession() {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000;
  const cfg = await pinRecord();
  await store.setJSON(`session-${hash(token)}`, { expiresAt, pinUpdatedAt: cfg?.updatedAt || 0 });
  return { token, expiresAt };
}
export async function validSession(token) {
  if (!token || typeof token !== 'string') return false;
  const key = `session-${hash(token)}`;
  const session = await store.get(key, { type: 'json' });
  if (!session || session.expiresAt <= Date.now()) { if (session) await store.delete(key); return false; }
  const cfg = await pinRecord();
  if (!cfg || session.pinUpdatedAt !== cfg.updatedAt) { await store.delete(key); return false; }
  return true;
}
export async function revokeSession(token) {
  if (token) await store.delete(`session-${hash(token)}`);
}
export async function issueUnlockCode() {
  const code = String(randomBytes(4).readUInt32BE(0) % 1000000).padStart(6, '0');
  const salt = randomBytes(16).toString('hex');
  const digest = scryptSync(code, salt, 32).toString('hex');
  await store.setJSON('telegram-unlock-code', { salt, digest, expiresAt: Date.now() + 5 * 60 * 1000, used: false });
  return code;
}
export async function redeemUnlockCode(code) {
  if (!isValidPin(code)) return false;
  const rec = await store.get('telegram-unlock-code', { type: 'json' });
  if (!rec || rec.used || rec.expiresAt < Date.now()) return false;
  const candidate = scryptSync(code, rec.salt, 32), expected = Buffer.from(rec.digest, 'hex');
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) return false;
  await store.delete('telegram-unlock-code');
  return true;
}
export async function pinIsConfigured() { const cfg = await pinRecord(); return !!(cfg?.salt && cfg?.derived); }
