(function () {
  const $ = (id) => document.getElementById(id);
  const YEAR_LABELS = { 1: '1st year', 2: '2nd year', 3: '3rd year', 4: '4th year' };
  const esc = (v) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let list = [];
  let editId = null;

  // ---------- Auth (checked on the server; see /api/login) ----------
  async function showAdmin(on) {
    $('loginView').hidden = on;
    $('adminView').hidden = !on;
    document.body.className = on ? 'lookup-page' : 'login-page';
    if (on) {
      $('adminCount').textContent = 'Loading...';
      list = await FacultyStore.load();
      render();
    }
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('loginError');
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: $('loginUser').value.trim(), password: $('loginPass').value })
      });
      if (r.ok) {
        err.classList.remove('show');
        $('loginPass').value = '';
        showAdmin(true);
        return;
      }
      err.textContent = r.status === 401 ? 'Incorrect username or password.' : 'Sign-in is unavailable. Try again later.';
    } catch (x) {
      err.textContent = 'Could not reach the server. Check your connection.';
    }
    err.classList.add('show');
    $('loginPass').select();
  });

  $('logoutBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    try { await fetch('/api/logout', { method: 'POST' }); } catch (x) { /* ignore */ }
    showAdmin(false);
  });

  // ---------- Helpers ----------
  let toastTimer;
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
  }

  async function persist() {
    render();
    try {
      await FacultyStore.save(list);
      return true;
    } catch (err) {
      if (err.code === 401) {
        toast('Session expired. Sign in again.');
        showAdmin(false);
      } else {
        toast('Could not save: ' + err.message, 12000);
        list = await FacultyStore.load();
        render();
      }
      return false;
    }
  }

  function askConfirm({ title, text, okLabel }) {
    return new Promise((resolve) => {
      const dlg = $('confirmDialog');
      $('confirmTitle').textContent = title;
      $('confirmText').textContent = text;
      $('confirmOk').textContent = okLabel;
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
      dlg.returnValue = 'cancel';
      dlg.showModal();
    });
  }

  function parseCodes(str) {
    const out = [];
    str.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).forEach(c => {
      if (!out.some(x => x.toLowerCase() === c.toLowerCase())) out.push(c);
    });
    return out;
  }

  // ---------- Render ----------
  function render() {
    const q = $('adminSearch').value.trim().toLowerCase();
    const year = $('adminYear').value;

    const rows = list
      .filter(e => year === 'all' || e.year === Number(year))
      .filter(e => !q || [e.name, e.subject, e.subcode, ...e.codes].some(v => String(v).toLowerCase().includes(q)))
      .sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));

    $('adminCount').textContent = rows.length + ' of ' + list.length + ' entr' + (list.length === 1 ? 'y' : 'ies');

    if (!rows.length) {
      $('adminList').innerHTML = `
        <div class="empty">
          <div class="msg">${list.length ? 'No entries match.' : 'The directory is empty.'}</div>
          <div class="hint">${list.length ? 'Try a different search or year.' : 'Select Add instructor to create the first entry.'}</div>
        </div>`;
      return;
    }

    $('adminList').innerHTML = rows.map(e => `
      <div class="row admin-row">
        <div class="who">
          <div class="name">${esc(e.name)}</div>
          <div class="subject">${esc(e.subject)}</div>
          <div class="subcode">${esc(e.subcode)}</div>
        </div>
        <span class="year-badge">${YEAR_LABELS[e.year] || 'Year ' + e.year}</span>
        <div class="codes">${e.codes.map(c => `<span class="code">${esc(c)}</span>`).join('')}</div>
        <div class="row-actions">
          <button type="button" class="btn-ghost" data-edit="${esc(e.id)}">Edit</button>
          <button type="button" class="btn-danger" data-del="${esc(e.id)}">Delete</button>
        </div>
      </div>`).join('');
  }

  $('adminSearch').addEventListener('input', render);
  $('adminYear').addEventListener('change', render);

  // ---------- Add / edit ----------
  function openForm(entry) {
    editId = entry ? entry.id : null;
    $('editTitle').textContent = entry ? 'Edit instructor' : 'Add instructor';
    $('fName').value = entry ? entry.name : '';
    $('fSubject').value = entry ? entry.subject : '';
    $('fSubcode').value = entry ? entry.subcode : '';
    $('fYear').value = entry ? entry.year : ($('adminYear').value === 'all' ? '1' : $('adminYear').value);
    $('fCodes').value = entry ? entry.codes.join(', ') : '';
    $('formError').classList.remove('show');
    $('editDialog').showModal();
    $('fName').focus();
  }

  $('addBtn').addEventListener('click', () => openForm(null));
  $('cancelBtn').addEventListener('click', () => $('editDialog').close());

  $('editForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: $('fName').value.trim(),
      subject: $('fSubject').value.trim(),
      subcode: $('fSubcode').value.trim(),
      year: Number($('fYear').value),
      codes: parseCodes($('fCodes').value)
    };

    let problem = '';
    if (!data.name) problem = 'Enter the instructor name.';
    else if (!data.subject) problem = 'Enter the subject.';
    else if (!data.codes.length) problem = 'Enter at least one instructor code.';
    if (problem) {
      $('formError').textContent = problem;
      $('formError').classList.add('show');
      return;
    }

    const wasEdit = !!editId;
    if (editId) {
      list = list.map(x => x.id === editId ? { ...x, ...data } : x);
    } else {
      list.push({ id: FacultyStore.uid(), ...data });
    }
    $('editDialog').close();
    if (await persist()) toast(wasEdit ? 'Changes saved' : 'Instructor added');
  });

  // ---------- Row actions ----------
  $('adminList').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit]');
    const delBtn = e.target.closest('[data-del]');
    if (editBtn) {
      openForm(list.find(x => x.id === editBtn.dataset.edit));
    } else if (delBtn) {
      const entry = list.find(x => x.id === delBtn.dataset.del);
      if (!entry) return;
      const ok = await askConfirm({
        title: 'Delete this entry?',
        text: entry.name + ' (' + entry.subject + ', ' + (YEAR_LABELS[entry.year] || '') + ') will be removed from the directory.',
        okLabel: 'Delete'
      });
      if (ok) {
        list = list.filter(x => x.id !== entry.id);
        if (await persist()) toast('Entry deleted');
      }
    }
  });

  // ---------- Export / import / reset ----------
  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ite-faculty-directory.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data) || !data.every(x => x && x.name && x.subject)) throw new Error('bad');
      const ok = await askConfirm({
        title: 'Replace all data?',
        text: 'This replaces the current ' + list.length + ' entries with ' + data.length + ' from the file.',
        okLabel: 'Replace'
      });
      if (!ok) return;
      list = data.map(FacultyStore.normalize);
      if (await persist()) toast('Data imported');
    } catch (err) {
      toast('That file is not a valid directory export');
    }
  });

  $('resetBtn').addEventListener('click', async () => {
    const ok = await askConfirm({
      title: 'Reset to defaults?',
      text: 'All your changes will be discarded and the original faculty list restored.',
      okLabel: 'Reset'
    });
    if (ok) {
      try {
        await FacultyStore.reset();
        list = await FacultyStore.load();
        render();
        toast('Defaults restored');
      } catch (err) {
        toast(err.code === 401 ? 'Session expired. Sign in again.' : 'Could not reset the data.');
      }
    }
  });

  // ---------- Start ----------
  fetch('/api/session', { cache: 'no-store' })
    .then(r => r.json())
    .then(j => showAdmin(!!j.admin))
    .catch(() => showAdmin(false));
})();
