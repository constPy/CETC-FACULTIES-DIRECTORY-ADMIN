const { safeEqual, makeToken, cookieString, MAX_AGE } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const adminUser = process.env.ADMIN_USERNAME;
  const adminPass = process.env.ADMIN_PASSWORD;
  if (!adminUser || !adminPass || !process.env.SESSION_SECRET) {
    console.error('Missing ADMIN_USERNAME, ADMIN_PASSWORD or SESSION_SECRET');
    return res.status(500).json({ error: 'Sign-in is not configured' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const userOk = safeEqual(body.username || '', adminUser);
  const passOk = safeEqual(body.password || '', adminPass);

  if (!(userOk && passOk)) {
    await new Promise(r => setTimeout(r, 800)); // slow down guessing
    return res.status(401).json({ error: 'Incorrect username or password' });
  }

  res.setHeader('Set-Cookie', cookieString(makeToken(), MAX_AGE));
  return res.status(200).json({ ok: true });
};
