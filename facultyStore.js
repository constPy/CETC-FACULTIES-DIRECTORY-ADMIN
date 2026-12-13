// Shared data layer for the public directory and the admin page.
// If nothing has been saved yet, the defaults below are used. Each entry is one instructor + one subject + one year.
(function () {
    const DEFAULTS = [
    { id: 's1', year: 1, name: 'Instr. Alfrasier K. Asaili', codes: ['5420', '5423', '5424'], subcode: 'CS 221', subject: 'Computer Programming 1' },
    { id: 's2', year: 1, name: 'Asst. Prof. Mariechelle H. Bantala', codes: ['5547', '5530', '5542'], subcode: 'CS125', subject: 'Fundamentals of Information System' },
    { id: 's3', year: 2, name: 'Instr. Rayyan Alim, MIT', codes: ['5412'], subcode: 'CSC 304', subject: 'Information Management' },
    { id: 's4', year: 3, name: 'Instr. Rohana L. Basman', codes: ['5444'], subcode: 'CS 311', subject: 'Automata Theory & Formal Language' },
    { id: 's5', year: 3, name: 'Asst. Prof. Nestor I. Dandang', codes: ['5531'], subcode: 'CS 314', subject: 'CS Elective 2' },
    { id: 's6', year: 3, name: 'Asst Prof. Amerhusein S. Amad', codes: ['5420'], subcode: 'CSC 331', subject: 'Application, development and Emerging Tech' },
    { id: 's7', year: 3, name: 'Asst. Prof. Anderson N. Rojas', codes: ['5349'], subcode: 'CS 225', subject: 'Software Engineer 1' },
    { id: 's8', year: 4, name: 'Asst Prof. Amerhusein S. Amad', codes: ['5448'], subcode: 'CSC 331', subject: 'Application, development and Emerging Tech' },
    { id: 's9', year: 4, name: 'Asst. Prof. Marichelle H. Bantala', codes: ['5447'], subcode: 'CS 313', subject: 'Information Assurance & Security' }
  ];

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const uid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function normalize(e) {
    const codes = Array.isArray(e.codes) ? e.codes : (e.code ? [e.code] : []);
    return {
      id: e.id || uid(),
      year: Number(e.year) || 1,
      name: String(e.name || '').trim(),
      subject: String(e.subject || '').trim(),
      subcode: String(e.subcode || '').trim(),
      codes: codes.map(c => String(c).trim()).filter(Boolean)
    };
  }

  // Data now lives on the server (/api/faculty). Falls back to DEFAULTS if
  // nothing has been saved yet or the server can't be reached.
  async function load() {
    try {
      const r = await fetch('/api/faculty', { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.data)) return j.data.map(normalize);
      }
    } catch (err) { /* use defaults */ }
    return clone(DEFAULTS);
  }

  async function send(method, body) {
    const r = await fetch('/api/faculty', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (r.status === 401) { const e = new Error('Not signed in'); e.code = 401; throw e; }
    if (!r.ok) {
      let detail = '';
      try { detail = (await r.json()).detail || ''; } catch (x) { /* not json */ }
      const e = new Error(detail || ('Request failed (' + r.status + ')'));
      e.status = r.status;
      throw e;
    }
  }

  const save = (list) => send('PUT', list.map(normalize));
  const reset = () => send('DELETE');

  window.FacultyStore = { load, save, reset, uid, normalize };
})();
