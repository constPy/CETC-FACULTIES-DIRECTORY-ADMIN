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

// Storage: Upstash Redis through its REST API (Vercel Marketplace integration).
async function redis(command) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Storage is not configured');
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(command)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'Storage error');
  return j.result;
}

module.exports = { COOKIE, DATA_KEY, safeEqual, makeToken, isAdmin, cookieString, redis, MAX_AGE };
