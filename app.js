import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';
import { loadBundle, matchBundle, findBundled } from './content-bundle.js';
import {
  esc, fmtBytes, timeAgo, starRow, toast, fileKind, initial, hueFor,
  CLASSES, SUBJECTS, MAX_FILE_BYTES, KINDS, kindShort, kindLabel
} from './helpers.js';

const view = document.getElementById('view');
const authSlot = document.getElementById('auth-slot');
const banner = document.getElementById('banner');
const nav = document.getElementById('nav');
const modeNote = document.getElementById('mode-note');

const REPO = 'https://github.com/ayparth24/notes-bazaar';

const state = {
  store: null,
  user: null,
  filter: { q: '', classLevel: '', sort: 'new', kind: 'notes' },
  authMode: 'login',
  isAdmin: false,
  bundle: [],
  busy: false
};

boot().catch((err) => {
  console.error(err);
  view.innerHTML = `<div class="panel"><h2>App load nahi hui</h2>
    <p class="notice err">${esc(err.message || String(err))}</p>
    <p class="small muted">Page refresh karke dekho. Bar bar aaye to GitHub par issue daal do.</p></div>`;
});

async function boot() {
  state.bundle = await loadBundle();

  if (isConfigured) {
    const { createSupabaseStore } = await import('./store-supabase.js');
    state.store = await createSupabaseStore(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else {
    const { createDemoStore } = await import('./store-demo.js');
    // Sample notes bhi rakhte hain: inhe rate/download kiya ja sakta hai,
    // official material read-only hai.
    state.store = await createDemoStore();
  }
  state.user = state.store.getUser();
  await refreshAdmin();
  state.store.onChange(async (user) => {
    state.user = user;
    await refreshAdmin();
    renderHeader();
    route();
  });
  renderBanner();
  renderHeader();
  await route();
  window.addEventListener('hashchange', () => { route(); });
}

/* ------------------------------- chrome ------------------------------- */

async function refreshAdmin() {
  try {
    state.isAdmin = await state.store.isAdmin();
  } catch (err) {
    state.isAdmin = false;
  }
}

function renderBanner() {
  const demo = state.store.mode === 'demo';
  modeNote.textContent = demo ? 'demo mode' : 'live';
  if (!demo) { banner.hidden = true; return; }
  banner.hidden = false;
  banner.innerHTML =
    '<b>Demo mode.</b> Backend abhi connect nahi hai — accounts aur notes isi browser me save ho rahe hain, ' +
    'doosre phone par nahi dikhenge. Asli login aur shared notes ke liye README ka ' +
    `<a href="${REPO}#live-backend" target="_blank" rel="noopener">live backend</a> step chahiye.`;
}

function renderHeader() {
  const u = state.user;
  authSlot.innerHTML = u
    ? `<span class="who" title="${esc(u.email)}"><span class="avatar">${esc(initial(u.name))}</span>${esc(
        u.name.split(' ')[0]
      )}</span>
       <button class="btn sm ghost" data-action="logout">Logout</button>`
    : '<a class="btn sm primary" href="#/auth">Login</a>';

  const existing = nav.querySelector('[data-nav="admin"]');
  if (state.isAdmin && !existing) {
    const link = document.createElement('a');
    link.href = '#/admin';
    link.dataset.nav = 'admin';
    link.textContent = 'Admin';
    nav.appendChild(link);
  } else if (!state.isAdmin && existing) {
    existing.remove();
  }
}

function markNav(page) {
  nav.querySelectorAll('a').forEach((a) => {
    a.classList.toggle('on', a.dataset.nav === page);
  });
}

/* -------------------------------- router ------------------------------- */

async function route() {
  const parts = location.hash.replace(/^#/, '').split('/').filter(Boolean);
  const page = parts[0] || 'browse';
  markNav(page);
  window.scrollTo(0, 0);
  if (page === 'auth') state.authMode = 'login';
  try {
    if (page === 'note' && parts[1]) return await renderNote(decodeURIComponent(parts[1]));
    if (page === 'upload') return renderUpload();
    if (page === 'mine') return await renderMine();
    if (page === 'admin') return await renderAdmin();
    if (page === 'auth') return renderAuth();
    return await renderBrowse();
  } catch (err) {
    view.innerHTML = `<div class="notice err">${esc(err.message || 'Kuch galat ho gaya.')}</div>`;
  }
}

/* -------------------------------- browse ------------------------------- */

function cardHtml(n) {
  return `
  <a class="card" style="--h:${hueFor(n.subject)}" href="#/note/${encodeURIComponent(n.id)}">
    <div class="title">${esc(n.title)}</div>
    <div class="chips">
      <span class="chip subject">${esc(n.subject)}</span>
      <span class="chip cls">${esc(n.classLevel)}</span>
      <span class="chip kind">${esc(kindShort(n.kind))}</span>
      <span class="chip file">${esc(fileKind(n.fileType))}</span>
    </div>
    <div class="bottom">
      ${n.official
        ? '<span class="chip official">Official</span><span class="muted">· ready to read</span>'
        : `<span class="rating-inline">★ ${n.ratingCount ? n.ratingAvg.toFixed(1) : '—'}
            <span class="count">(${n.ratingCount})</span></span>
          <span class="muted">· ${n.downloadCount} download${n.downloadCount === 1 ? '' : 's'}</span>`}
      <span class="spacer"></span>
      <span>${esc(n.ownerName)}</span>
    </div>
  </a>`;
}

function emptyHtml() {
  const filtered = state.filter.q || state.filter.classLevel;
  if (filtered) {
    return `<div class="empty" style="grid-column:1/-1">
      <h3>Is filter par kuch nahi mila</h3>
      <p>Search clear karke dekho, ya class badal do.</p>
      <button class="btn" data-action="clear-filters">Filter clear karo</button>
    </div>`;
  }
  return `<div class="empty" style="grid-column:1/-1">
    <h3>Is slot me abhi kuch nahi hai</h3>
    <p>${esc(kindLabel(state.filter.kind))} me pehla contribution tumhara ho sakta hai. Ek PDF, subject, aur bas.</p>
    <a class="btn primary" href="#/upload">Upload karo</a>
  </div>`;
}

async function renderBrowse() {
  view.innerHTML = `
    <h1>Notes Bazaar</h1>
    <p class="lede">Teen alag slots: notes, practice questions aur mind maps. Jo chahiye wahi kholo —
    rating aur download count se pata chalta hai kaun sa material actually kaam ka hai.</p>
    <div class="kinds" role="tablist" aria-label="Kya dekhna hai">
      ${KINDS.map(
        (k) => `<button role="tab" class="kind${state.filter.kind === k.id ? ' on' : ''}"
          aria-selected="${state.filter.kind === k.id}" data-action="set-kind" data-kind="${k.id}">${esc(k.label)}</button>`
      ).join('')}
    </div>
    <div class="filters">
      <div class="search-wrap">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input type="search" id="q" placeholder="Subject, chapter ya uploader dhundo…" value="${esc(state.filter.q)}" />
      </div>
      <select id="cls" aria-label="Class">
        <option value="">Sab classes</option>
        ${CLASSES.map((c) => `<option value="${esc(c)}"${state.filter.classLevel === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
      </select>
      <select id="sort" aria-label="Sort">
        <option value="new"${state.filter.sort === 'new' ? ' selected' : ''}>Naye pehle</option>
        <option value="top"${state.filter.sort === 'top' ? ' selected' : ''}>Top rated</option>
        <option value="downloads"${state.filter.sort === 'downloads' ? ' selected' : ''}>Sabse zyada download</option>
      </select>
    </div>
    <div id="notes" class="grid"><p class="loading">Notes aa rahi hain…</p></div>`;

  const search = view.querySelector('#q');
  let timer;
  search.addEventListener('input', () => {
    state.filter.q = search.value;
    clearTimeout(timer);
    timer = setTimeout(paintNotes, 220);
  });
  view.querySelector('#cls').addEventListener('change', (e) => {
    state.filter.classLevel = e.target.value;
    paintNotes();
  });
  view.querySelector('#sort').addEventListener('change', (e) => {
    state.filter.sort = e.target.value;
    paintNotes();
  });
  await paintNotes();
}

async function paintNotes() {
  const box = document.getElementById('notes');
  if (!box) return;
  try {
    const notes = await state.store.listNotes(state.filter);
    const official = matchBundle(state.bundle, state.filter);
    const all = official.concat(notes);
    box.innerHTML = all.length ? all.map(cardHtml).join('') : emptyHtml();
  } catch (err) {
    box.innerHTML = `<div class="notice err" style="grid-column:1/-1">${esc(err.message)}</div>`;
  }
}

/* --------------------------------- note -------------------------------- */

function starsControl(note, mine) {
  if (!state.user) {
    return `<p class="small muted">Rating dene ke liye <a href="#/auth">login</a> karo.</p>`;
  }
  if (mine) return `<p class="small muted">Apni hi note ko rate nahi kar sakte.</p>`;
  const current = note.myRating || 0;
  let buttons = '';
  for (let i = 1; i <= 5; i++) {
    buttons += `<button data-action="rate" data-id="${esc(note.id)}" data-stars="${i}"
      class="${i <= current ? 'on' : ''}" aria-label="${i} star${i > 1 ? 's' : ''}">★</button>`;
  }
  return `<div class="stars" data-note="${esc(note.id)}">${buttons}</div>
    <p class="small muted" style="margin:6px 0 0">${
      current ? `Tumne ${current} star diye. Badalna ho to dobara tap karo.` : 'Tap karke rating do.'
    }</p>`;
}

async function renderNote(id) {
  const isBundle = String(id).startsWith('bundle-');
  const note = isBundle ? findBundled(state.bundle, id) : await state.store.getNote(id);
  if (!note) {
    view.innerHTML = `<div class="empty"><h3>Ye note nahi mili</h3>
      <p>Ho sakta hai uploader ne delete kar di ho.</p>
      <a class="btn" href="#/">Browse par wapas</a></div>`;
    return;
  }
  const mine = !isBundle && Boolean(state.user && note.ownerId === state.user.id);
  const canDelete = !isBundle && (mine || state.isAdmin);

  view.innerHTML = `
    <a class="btn ghost sm" href="#/">← Wapas</a>
    <div class="detail" style="margin-top:14px">
      <div class="panel" style="--h:${hueFor(note.subject)}">
        <h1>${esc(note.title)}</h1>
        <p class="meta">
          <span class="chip subject">${esc(note.subject)}</span>
          <span class="chip cls">${esc(note.classLevel)}</span>
          <span class="chip kind">${esc(kindLabel(note.kind))}</span>
          &nbsp; <b>${esc(note.ownerName)}</b> · ${esc(timeAgo(note.createdAt))}
          ${mine ? ' · <span class="chip">tumhari note</span>' : ''}
        </p>
        <div class="row" style="margin-bottom:6px">
          ${note.official
            ? '<span class="chip official">Official material</span>'
            : `<span class="rating-inline" style="font-size:15px">${starRow(note.ratingAvg)}
                ${note.ratingCount ? note.ratingAvg.toFixed(1) : '—'}
                <span class="count">(${note.ratingCount} rating${note.ratingCount === 1 ? '' : 's'})</span></span>
               <span class="muted small" id="dl-count">· ${note.downloadCount} download${note.downloadCount === 1 ? '' : 's'}</span>`}
        </div>
        ${note.description ? `<p style="margin:12px 0 0">${esc(note.description)}</p>` : ''}
        <div class="actions">
          <button class="btn primary" data-action="download" data-id="${esc(note.id)}">⬇ Download</button>
          <button class="btn" data-action="preview" data-id="${esc(note.id)}">Preview</button>
          ${canDelete ? `<button class="btn danger" data-action="delete" data-id="${esc(note.id)}">Delete</button>` : ''}
        </div>
        <p class="small muted" style="margin:14px 0 0">${esc(note.fileName)} · ${esc(fileKind(note.fileType))}${
          note.fileSize ? ' · ' + esc(fmtBytes(note.fileSize)) : ''
        }</p>
      </div>
      <div class="panel">
        ${note.official
          ? `<h2>Official material</h2>
             <p class="small muted">Ye chapter Notes Bazaar ne khud banaya hai, isliye read-only hai.
             Rating aur delete sirf uploaded notes par milte hain.</p>`
          : `<h2>Rating</h2>
             ${starsControl(note, mine)}`}
        <div id="preview" style="margin-top:16px"></div>
      </div>
    </div>`;
}

async function doPreview(id) {
  const box = document.getElementById('preview');
  if (!box) return;
  box.innerHTML = '<p class="loading">Preview khul raha hai…</p>';
  try {
    const isBundle = String(id).startsWith('bundle-');
    const url = isBundle ? findBundled(state.bundle, id).fileUrl : await state.store.previewUrl(id);
    const note = isBundle ? findBundled(state.bundle, id) : await state.store.getNote(id);
    const kind = fileKind(note ? note.fileType : '');
    if (kind === 'PDF') {
      box.innerHTML = `<iframe class="preview-frame" src="${esc(url)}" title="Preview"></iframe>`;
    } else if (kind === 'PNG' || kind === 'JPG') {
      box.innerHTML = `<img class="preview-img" src="${esc(url)}" alt="Preview" />`;
    } else {
      box.innerHTML = `<p class="small muted">Is file ka preview nahi banta. Download karke dekho.</p>
        <a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Nayi tab me kholo</a>`;
    }
  } catch (err) {
    box.innerHTML = `<div class="notice err">${esc(err.message)}</div>`;
  }
}

/* -------------------------------- upload ------------------------------- */

function loginWall(text) {
  view.innerHTML = `<div class="empty">
    <h3>Pehle login karo</h3>
    <p>${esc(text)}</p>
    <a class="btn primary" href="#/auth">Login / Sign up</a>
  </div>`;
}

function renderUpload() {
  if (!state.user) return loginWall('Notes upload karne, rate karne aur download karne ke liye account chahiye.');
  const cap = state.store.mode === 'demo' ? '1.5 MB (demo)' : '20 MB';

  view.innerHTML = `
    <h1>Note upload karo</h1>
    <p class="lede">Ek PDF ya photo, sahi subject aur class — bas. Jitna saaf title, utna zyada download.</p>
    <form class="form" id="upload-form" novalidate>
      <div class="field">
        <label for="u-title">Title</label>
        <input id="u-title" type="text" maxlength="120" required
               placeholder="Jaise: Electrostatics — formula sheet ke saath" />
        <span class="hint">Chapter ka naam likho, "notes" mat likho.</span>
      </div>
      <div class="field">
        <label for="u-kind">Kya upload kar rahe ho?</label>
        <select id="u-kind">
          ${KINDS.map((k) => `<option value="${k.id}">${esc(k.label)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <div class="row2">
          <div class="field">
            <label for="u-subject">Subject</label>
            <input id="u-subject" type="text" maxlength="40" list="subject-list" required placeholder="Physics" />
            <datalist id="subject-list">
              ${SUBJECTS.map((s) => `<option value="${esc(s)}"></option>`).join('')}
            </datalist>
          </div>
          <div class="field">
            <label for="u-class">Class</label>
            <select id="u-class" required>
              ${CLASSES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
      <div class="field">
        <label for="u-desc">Kya hai isme? <span class="muted">(optional)</span></label>
        <textarea id="u-desc" rows="3" maxlength="600"
          placeholder="Kaun se topics hain, kaun se page par numericals hain…"></textarea>
      </div>
      <div class="field">
        <label for="u-file">File</label>
        <label class="dropzone" id="dropzone" for="u-file">
          <strong id="dz-title">File choose karo ya yahan drag karo</strong>
          <span id="dz-sub">PDF, JPG, PNG, TXT, DOCX · max ${cap}</span>
        </label>
        <input id="u-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.docx" hidden />
      </div>
      <div id="upload-error"></div>
      <div class="row">
        <button class="btn primary" type="submit" id="u-submit">Upload karo</button>
        <span class="small muted">Upload ke baad note turant browse me aa jayegi.</span>
      </div>
    </form>`;

  const fileInput = view.querySelector('#u-file');
  const dz = view.querySelector('#dropzone');
  const dzTitle = view.querySelector('#dz-title');
  const dzSub = view.querySelector('#dz-sub');

  const showFile = (file) => {
    if (!file) return;
    dzTitle.textContent = file.name;
    dzTitle.className = 'picked';
    dzSub.textContent = fmtBytes(file.size);
  };

  fileInput.addEventListener('change', () => showFile(fileInput.files[0]));
  ['dragenter', 'dragover'].forEach((ev) =>
    dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); })
  );
  dz.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) { fileInput.files = e.dataTransfer.files; showFile(file); }
  });

  view.querySelector('#upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = view.querySelector('#upload-error');
    errBox.innerHTML = '';
    const title = view.querySelector('#u-title').value.trim();
    const subject = view.querySelector('#u-subject').value.trim();
    const classLevel = view.querySelector('#u-class').value;
    const kind = view.querySelector('#u-kind').value;
    const description = view.querySelector('#u-desc').value.trim();
    const file = fileInput.files[0];
    const fail = (msg) => { errBox.innerHTML = `<div class="notice err">${esc(msg)}</div>`; };

    if (title.length < 3) return fail('Title kam se kam 3 letters ka hona chahiye.');
    if (subject.length < 2) return fail('Subject likho — jaise Physics ya Economics.');
    if (!file) return fail('File choose karo.');
    if (file.size > MAX_FILE_BYTES) return fail('File 20 MB se badi hai.');
    const okTypes = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (file.type && !okTypes.includes(file.type)) return fail('Sirf PDF, JPG, PNG, TXT ya DOCX chalega.');

    const btn = view.querySelector('#u-submit');
    btn.disabled = true;
    btn.textContent = 'Upload ho raha hai…';
    try {
      const note = await state.store.uploadNote({ title, subject, classLevel, kind, description, file });
      toast('Note upload ho gayi 🎉', 'ok');
      location.hash = '#/note/' + encodeURIComponent(note.id);
    } catch (err) {
      fail(err.message);
      btn.disabled = false;
      btn.textContent = 'Upload karo';
    }
  });
}

/* --------------------------------- mine -------------------------------- */

async function renderMine() {
  if (!state.user) return loginWall('Apni notes dekhne aur delete karne ke liye login karo.');
  view.innerHTML = `<h1>Meri notes</h1>
    <p class="lede">Sirf tumhari uploads. Delete karne par file bhi hat jayegi.</p>
    <div class="stack" id="mine-list"><p class="loading">Load ho raha hai…</p></div>
    <div class="row" style="margin-top:18px"><a class="btn primary" href="#/upload">Nayi note upload karo</a></div>`;

  const box = view.querySelector('#mine-list');
  try {
    const notes = await state.store.myNotes();
    if (!notes.length) {
      box.innerHTML = `<div class="empty"><h3>Abhi tumhari ek bhi note nahi</h3>
        <p>Pehli upload karo — 2 minute ka kaam hai.</p>
        <a class="btn primary" href="#/upload">Upload karo</a></div>`;
      return;
    }
    box.innerHTML = notes
      .map(
        (n) => `<div class="list-item">
          <a class="grow" href="#/note/${encodeURIComponent(n.id)}" style="text-decoration:none;min-width:0">
            <div class="t">${esc(n.title)}</div>
            <div class="small muted">${esc(n.subject)} · ${esc(n.classLevel)} · ★ ${
          n.ratingCount ? n.ratingAvg.toFixed(1) : '—'
        } (${n.ratingCount}) · ${n.downloadCount} download</div>
          </a>
          <button class="btn sm danger" data-action="delete" data-id="${esc(n.id)}">Delete</button>
        </div>`
      )
      .join('');
  } catch (err) {
    box.innerHTML = `<div class="notice err">${esc(err.message)}</div>`;
  }
}

/* -------------------------------- admin -------------------------------- */

async function renderAdmin() {
  if (!state.isAdmin) {
    view.innerHTML = `<div class="empty">
      <h3>Admin area</h3>
      <p>Ye sirf admin account ke liye hai. Admin rights server side set hote hain —
      database me alag admin table hai, browser me koi switch nahi.</p>
      <a class="btn" href="#/">Browse par wapas</a>
    </div>`;
    return;
  }
  view.innerHTML = `<h1>Admin</h1>
    <p class="lede">Moderation: yahan se kisi bhi note ko delete kar sakte ho. Delete database
    policy se hota hai, sirf button chhupane se nahi.</p>
    <div class="stack" id="admin-list"><p class="loading">Load ho raha hai…</p></div>`;

  const box = view.querySelector('#admin-list');
  try {
    const notes = await state.store.listNotes({ q: '', classLevel: '', sort: 'new' });
    box.innerHTML = notes.length
      ? notes
          .map(
            (n) => `<div class="list-item">
          <a class="grow" href="#/note/${encodeURIComponent(n.id)}" style="text-decoration:none;min-width:0">
            <div class="t">${esc(n.title)}</div>
            <div class="small muted">${esc(n.subject)} · ${esc(n.classLevel)} · ${esc(kindShort(n.kind))} · ${esc(n.ownerName)} ·
              ★ ${n.ratingCount ? n.ratingAvg.toFixed(1) : '—'} · ${n.downloadCount} download</div>
          </a>
          <button class="btn sm danger" data-action="delete" data-id="${esc(n.id)}">Delete</button>
        </div>`
          )
          .join('')
      : '<p class="muted">Koi note nahi hai.</p>';
  } catch (err) {
    box.innerHTML = `<div class="notice err">${esc(err.message)}</div>`;
  }
}

/* --------------------------------- auth -------------------------------- */

function renderAuth() {
  const mode = state.authMode;
  view.innerHTML = `
    <h1>${mode === 'login' ? 'Wapas swagat' : 'Naya account'}</h1>
    <p class="lede">${mode === 'login'
      ? 'Login karo, apni notes sambhalo, doosron ko rate karo.'
      : 'Ek email aur password — bas itna hi. Notes tumhare naam se judengi.'}</p>
    <div class="tabs">
      <button data-action="switch-auth" data-mode="login" class="${mode === 'login' ? 'on' : ''}">Login</button>
      <button data-action="switch-auth" data-mode="signup" class="${mode === 'signup' ? 'on' : ''}">Sign up</button>
    </div>
    <form class="form" id="auth-form" novalidate>
      ${mode === 'signup'
        ? `<div class="field"><label for="a-name">Naam</label>
             <input id="a-name" type="text" maxlength="40" required placeholder="Apna naam" autocomplete="name" /></div>`
        : ''}
      <div class="field"><label for="a-email">Email</label>
        <input id="a-email" type="email" required placeholder="tum@example.com" autocomplete="email" /></div>
      <div class="field"><label for="a-pass">Password</label>
        <input id="a-pass" type="password" required placeholder="Kam se kam 6 characters"
               autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" />
        ${state.store.mode === 'demo'
          ? '<span class="hint">Demo mode: password sirf isi browser me hash hokar rehta hai.</span>'
          : ''}</div>
      <div id="auth-error"></div>
      <div class="row">
        <button class="btn primary" type="submit" id="a-submit">
          ${mode === 'login' ? 'Login' : 'Account banao'}
        </button>
      </div>
    </form>`;

  view.querySelector('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = view.querySelector('#auth-error');
    errBox.innerHTML = '';
    const name = mode === 'signup' ? view.querySelector('#a-name').value.trim() : '';
    const email = view.querySelector('#a-email').value.trim();
    const password = view.querySelector('#a-pass').value;
    const fail = (msg) => { errBox.innerHTML = `<div class="notice err">${esc(msg)}</div>`; };

    if (mode === 'signup' && name.length < 2) return fail('Naam likho (kam se kam 2 letters).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Email theek nahi lag raha.');
    if (password.length < 6) return fail('Password kam se kam 6 characters ka rakho.');

    const btn = view.querySelector('#a-submit');
    btn.disabled = true;
    btn.textContent = 'Ruk jao…';
    try {
      if (mode === 'login') {
        await state.store.signIn({ email, password });
        toast('Login ho gaya', 'ok');
        location.hash = '#/';
      } else {
        const res = await state.store.signUp({ name, email, password });
        if (res && res.needsConfirm) {
          view.querySelector('#auth-error').innerHTML =
            '<div class="notice ok">Account ban gaya. Email par confirmation link aaya hai — usko kholne ke baad login hoga.</div>';
          btn.disabled = false;
          btn.textContent = 'Account banao';
          return;
        }
        toast('Account ban gaya 🎉', 'ok');
        location.hash = '#/';
      }
    } catch (err) {
      fail(err.message);
      btn.disabled = false;
      btn.textContent = mode === 'login' ? 'Login' : 'Account banao';
    }
  });
}

/* ------------------------------- actions ------------------------------- */

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  if (action === 'logout') {
    e.preventDefault();
    try {
      await state.store.signOut();
      toast('Logout ho gaya');
      location.hash = '#/';
    } catch (err) { toast(err.message, 'err'); }
    return;
  }

  if (action === 'switch-auth') {
    e.preventDefault();
    state.authMode = el.dataset.mode;
    renderAuth();
    return;
  }

  if (action === 'set-kind') {
    e.preventDefault();
    state.filter.kind = el.dataset.kind;
    await renderBrowse();
    return;
  }

  if (action === 'clear-filters') {
    state.filter = { q: '', classLevel: '', sort: 'new', kind: state.filter.kind };
    renderBrowse();
    return;
  }

  if (action === 'preview') {
    e.preventDefault();
    doPreview(id);
    return;
  }

  if (action === 'download') {
    e.preventDefault();
    el.disabled = true;
    const label = el.textContent;
    el.textContent = 'Download ho raha hai…';
    try {
      if (String(id).startsWith('bundle-')) {
        const item = findBundled(state.bundle, id);
        if (!item) throw new Error('File nahi mili.');
        const link = document.createElement('a');
        link.href = item.fileUrl;
        link.download = item.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else {
        await state.store.download(id);
      }
      toast('Download shuru', 'ok');
      const note = String(id).startsWith('bundle-') ? null : await state.store.getNote(id);
      const counter = document.getElementById('dl-count');
      if (note && counter) {
        counter.textContent = `· ${note.downloadCount} download${note.downloadCount === 1 ? '' : 's'}`;
      }
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      el.disabled = false;
      el.textContent = label;
    }
    return;
  }

  if (action === 'rate') {
    e.preventDefault();
    const stars = Number(el.dataset.stars);
    try {
      const updated = await state.store.rate(id, stars);
      toast('Rating save ho gayi', 'ok');
      if (updated && location.hash.includes('/note/')) renderNote(id);
      else if (location.hash === '' || location.hash === '#/') paintNotes();
    } catch (err) {
      toast(err.message, 'err');
    }
    return;
  }

  if (action === 'delete') {
    e.preventDefault();
    const ok = window.confirm('Ye note delete karni hai? File bhi hat jayegi, undo nahi hoga.');
    if (!ok) return;
    try {
      await state.store.deleteNote(id);
      toast('Note delete ho gayi', 'ok');
      if (location.hash.startsWith('#/note/')) location.hash = '#/mine';
      else if (location.hash === '#/mine') renderMine();
      else if (location.hash === '#/admin') renderAdmin();
      else paintNotes();
    } catch (err) {
      toast(err.message, 'err');
    }
  }
});
