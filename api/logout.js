const { cookieString } = require('./_lib');

module.exports = (req, res) => {
  res.setHeader('Set-Cookie', cookieString('', 0));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true });
};
