// Shared helpers for the API routes. The leading underscore keeps Vercel
// from exposing this file as a route.
const crypto = require('crypto');

const COOKIE = 'ite_admin';
const MAX_AGE = 60 * 60 * 8; // 8 hours
const DATA_KEY = 'ite:faculty:v1';

const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

function sign(value) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error('SESSION_SECRET is not set');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function makeToken() {
  const exp = String(Date.now() + MAX_AGE * 1000);
  return exp + '.' + sign(exp);
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function isAdmin(req) {
  try {
    const token = readCookie(req, COOKIE);
    if (!token) return false;
    const [exp, sig] = token.split('.');
    if (!exp || !sig || Number(exp) < Date.now()) return false;
    return safeEqual(sig, sign(exp));
  } catch (err) {
    return false;
  }
}

function cookieString(value, maxAge) {
  const secure = process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'development' ? '; Secure' : '';
  return `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

// Finds the Upstash REST url/token even when Vercel added a custom prefix
// (for example STORAGE_KV_REST_API_URL).
function storageEnv(readOnlyFirst) {
  const e = process.env;
  const keys = Object.keys(e);
  const find = (re, skipReadOnly) => {
    const k = keys.find(k => re.test(k) && !(skipReadOnly && /READ_ONLY/.test(k)));
    return k ? String(e[k]).trim().replace(/^["']|["']$/g, '') : '';
  };
  let url = e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL || find(/(REST_API_URL|REDIS_REST_URL)$/);
  let token = (readOnlyFirst && (e.KV_REST_API_READ_ONLY_TOKEN || find(/READ_ONLY_TOKEN$/))) ||
    e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN || find(/(REST_API_TOKEN|REDIS_REST_TOKEN)$/, true);
  url = String(url || '').trim();
  if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
  return { url, token: String(token || '').trim() };
}

async function redis(command) {
  const { url, token } = storageEnv(false);
  if (!url || !token) throw new Error('Storage is not configured (no Upstash REST url/token in this project)');
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(command)
  });
  let j = {};
  try { j = await r.json(); } catch (x) { /* not json */ }
  if (!r.ok || j.error) throw new Error('Storage error ' + r.status + ': ' + (j.error || 'no details'));
  return j.result;
}

module.exports = { COOKIE, DATA_KEY, safeEqual, makeToken, isAdmin, cookieString, redis, MAX_AGE };
