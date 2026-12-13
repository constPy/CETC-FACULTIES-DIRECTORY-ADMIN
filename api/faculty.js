const { DATA_KEY, isAdmin, redis } = require('./_lib');

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function clean(list) {
  if (!Array.isArray(list) || list.length > 500) return null;
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') return null;
    const year = Number(e.year);
    const codes = (Array.isArray(e.codes) ? e.codes : []).map(c => str(c, 30)).filter(Boolean).slice(0, 20);
    const entry = {
      id: str(e.id, 40),
      year,
      name: str(e.name, 120),
      subject: str(e.subject, 160),
      subcode: str(e.subcode, 40),
      codes
    };
    if (!entry.id || !entry.name || !entry.subject || ![1, 2, 3, 4].includes(year)) return null;
    out.push(entry);
  }
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    // Public: anyone can read the directory.
    if (req.method === 'GET') {
      let data = null;
      try {
        const raw = await redis(['GET', DATA_KEY]);
        data = raw ? JSON.parse(raw) : null;
      } catch (err) {
        console.error('Read failed:', err.message); // page falls back to defaults
      }
      return res.status(200).json({ data });
    }

    // Everything below needs a valid admin session.
    if (!isAdmin(req)) return res.status(401).json({ error: 'Not signed in' });

    if (req.method === 'PUT') {
      const list = clean(req.body);
      if (!list) return res.status(400).json({ error: 'Invalid data' });
      await redis(['SET', DATA_KEY, JSON.stringify(list)]);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      await redis(['DEL', DATA_KEY]);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    // Only signed-in admins can reach this point for PUT/DELETE, so the detail is safe to show.
    return res.status(500).json({ error: 'Server error', detail: isAdmin(req) ? err.message : undefined });
  }
};
