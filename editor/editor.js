// The website editor: the real page in the middle, click anything to change it, one Publish button.
(() => {
  const { href, arr, clean, hasMedia, hasText, isPicture } = RALRender;
  const SITE = 'content/site.yml', PAGE = s => `content/pages/${s}.yml`;
  const slugOf = p => (/^content\/pages\/(.+)\.ya?ml$/.exec(p) || [])[1];
  const ROOT = new URL('../', location.href).href;
  const app = document.getElementById('app');
  const $ = s => app.querySelector(s);

  const S = {
    docs: {},            // what is on screen: { path: content }
    base: { files: {} }, // what is published: { commit, tree, files: { path: { sha, json } } }
    photos: {},          // photos not published yet, or published moments ago: { path: { url, data } }
    uploads: [],         // photos already on the website
    slug: 'index', sec: null, item: null, practice: false, name: '', preview: false, phone: false
  };
  const site = () => S.docs[SITE];
  const page = (s = S.slug) => S.docs[PAGE(s)];
  const slugs = () => Object.keys(S.docs).map(slugOf).filter(Boolean);
  const titleOf = s => (page(s) && page(s).title) || s;

  /* ---------- small storage: the draft (with photos) lives in this browser until it is published ---------- */
  const store = (() => {
    const db = new Promise((ok, no) => { const r = indexedDB.open('ral-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const run = (mode, fn) => db.then(d => new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }));
    return { get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)), del: k => run('readwrite', s => s.delete(k)) };
  })();
  const local = {
    get: k => { try { return localStorage.getItem(k) || sessionStorage.getItem(k) || ''; } catch { return ''; } },
    set: (k, v, keep) => { try { (keep ? localStorage : sessionStorage).setItem(k, v); } catch { /* private window: stays signed in until the tab closes */ } },
    del: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* nothing stored */ } }
  };

  /* ---------- content files ---------- */
  const LISTS = ['sections', 'blocks', 'list', 'prices', 'schedule', 'chips', 'facts', 'cards', 'stats', 'numbers', 'features', 'timeline', 'awards', 'gallery', 'buttons', 'words', 'nav', 'items', 'locations', 'social', 'footer_columns', 'links'];
  const tidy = v => {                                             // lists are always lists, empty values are left out
    if (Array.isArray(v)) return v.map(tidy).filter(x => x !== null && x !== undefined);
    if (!v || typeof v !== 'object') return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === null || x === undefined || x === '') continue;
      o[k] = LISTS.includes(k) && !Array.isArray(x) ? [tidy(x)] : tidy(x);
    }
    return o;
  };
  const readDoc = (path, text) => {
    try { return tidy(jsyaml.load(text) || {}); }
    catch { throw new Error(`The file ${path} can’t be read. Please ask your developer to look at it.`); }
  };
  const write = doc => jsyaml.dump(doc, { lineWidth: 100, noRefs: true });
  function readVersion(v) {
    const files = {};
    for (const [path, f] of Object.entries(v.files)) files[path] = { sha: f.sha, json: JSON.stringify(readDoc(path, f.text)) };
    if (!files[SITE] || !files[PAGE('index')]) throw new Error('The website’s files could not be found.');
    return { commit: v.commit, tree: v.tree, files };
  }
  const json = path => S.docs[path] ? JSON.stringify(tidy(S.docs[path])) : null;
  const baseJson = path => S.base.files[path] ? S.base.files[path].json : null;
  const changes = () => [...new Set([...Object.keys(S.docs), ...Object.keys(S.base.files)])].filter(p => json(p) !== baseJson(p));
  const usedPhotos = () => { const all = JSON.stringify(S.docs); return Object.keys(S.photos).filter(p => S.photos[p].data && all.includes(p)); };

  // brings in what others published since. Returns the files both sides changed.
  function catchUp(latest) {
    const clash = [];
    for (const path of new Set([...Object.keys(latest.files), ...Object.keys(S.base.files), ...Object.keys(S.docs)])) {
      const mine = json(path), before = baseJson(path), theirs = latest.files[path] ? latest.files[path].json : null;
      if (theirs === before || mine === theirs) continue;
      if (mine === before) { if (theirs === null) delete S.docs[path]; else S.docs[path] = JSON.parse(theirs); }
      else clash.push(path);
    }
    S.base = latest;
    return clash;
  }
  async function settle(clash) {
    for (const path of clash) {
      const mine = await UI.ask('Two people changed the same page', [
        `“${docName(path)}” was also changed by someone else since you started. Which one should the website use?`,
        'The other one is not lost: it stays under History if it was published.'], 'Use mine', { no: 'Use theirs' });
      if (mine === null) return false;
      if (!mine) { const t = baseJson(path); if (t === null) delete S.docs[path]; else S.docs[path] = JSON.parse(t); }
    }
    return true;
  }
  const docName = path => path === SITE ? 'Menu, contact details & footer' : path === PAGE('index') ? 'Home' : (S.docs[path] || JSON.parse(baseJson(path) || '{}')).title || slugOf(path);

  /* ---------- changing content, undo ---------- */
  const at = (path, root = page()) => path.split('.').reduce((o, k) => o === undefined || o === null ? undefined : o[k], root);
  const split = path => { const i = path.lastIndexOf('.'); return i < 0 ? ['', path] : [path.slice(0, i), path.slice(i + 1)]; };
  function put(path, value) {
    const [p, k] = split(path), o = p ? at(p) : page();
    if (!o) return;
    if (Array.isArray(o)) o[+k] = value; else if (value === '' || value === undefined) delete o[k]; else o[k] = value;
  }
  const snap = () => JSON.stringify({ docs: S.docs, slug: S.slug });
  let last = '', undos = [], redos = [], lastGroup = '', lastTime = 0;
  function changed({ draw = true, group = '' } = {}) {
    const now = snap();
    if (now !== last) {
      if (!(group && group === lastGroup && Date.now() - lastTime < 2500)) { undos.push(last); if (undos.length > 150) undos.shift(); lastTime = Date.now(); }
      lastGroup = group; redos = []; last = now;
      saveDraft();
    }
    if (draw) { drawPages(); drawPage(); }
    drawBar();
  }
  function travel(from, to) {
    flush();
    if (!from.length) return;
    to.push(last); last = from.pop(); lastGroup = '';
    const s = JSON.parse(last); S.docs = s.docs; S.slug = page(s.slug) ? s.slug : 'index';
    saveDraft(); drawPages(); drawPage(); drawBar();
  }
  let draftTimer, draftJob = Promise.resolve();
  function saveDraft() {
    if (S.practice) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(storeDraft, 400);
  }
  function storeDraft() {
    clearTimeout(draftTimer); draftTimer = null;
    if (S.practice) return draftJob;
    const work = changes().length ? { docs: clone(S.docs), base: S.base, photos: Object.fromEntries(usedPhotos().map(p => [p, S.photos[p]])) } : null;
    draftJob = draftJob.then(() => work ? store.set('draft', work) : store.del('draft'))
      .catch(() => UI.toast('This browser can’t keep a safety copy of your work. Please publish before closing this page.', true));
    return draftJob;
  }

  /* ---------- the page in the middle ---------- */
  let win, doc, root;
  const renderer = (edit = true) => RALRender.create({ marked, site: site(), edit, resolve: p => S.photos[p] ? S.photos[p].url : p });
  const frameDoc = (head, body, cls = '') => `<!doctype html><html lang="en"><head><base href="${ROOT}">${head}</head><body class="${cls}">${body}</body></html>`;
  function openCanvas() {
    return new Promise(ok => {
      const f = $('#canvas');
      f.onload = () => {
        win = f.contentWindow; doc = f.contentDocument; root = doc.getElementById('ed-root');
        if (!root) return;
        wire(); ok();
      };
      f.srcdoc = frameDoc(renderer().head(S.slug, page()) + `<link rel="stylesheet" href="${new URL('canvas.css', location.href).href}">`,
        '<div id="ed-root"><button class="burger"></button><nav class="main"></nav></div><div id="ed-ui"></div><script src="assets/site.js"><\/script>', 'editing');
    });
  }
  function drawPage(focus) {
    if (S.preview) return drawPreview();
    const y = win.scrollY;
    root.innerHTML = renderer().body(S.slug, page());
    root.querySelectorAll('[data-art]').forEach(e => { e.classList.add('art'); e.innerHTML = win.RAL.art(e.dataset.art, +e.dataset.seed || 1); });
    root.querySelectorAll('[data-t]').forEach(e => { e.contentEditable = 'true'; e.spellcheck = true; if (!e.textContent) e.innerHTML = ''; });
    root.querySelectorAll('a,img').forEach(e => { e.draggable = false; });
    root.querySelectorAll('form.f input,form.f textarea,form.f select,form.f button').forEach(e => { e.tabIndex = -1; });
    for (const [k, label] of [['announce', 'Change this strip'], ['menu', 'Change the menu'], ['details', 'Change contact details & footer']]) {
      const e = root.querySelector(`[data-site="${k}"]`);
      if (e) e.append(btn(label, () => siteForm[k](), 'ed-site'));
    }
    const end = doc.createElement('div'); end.className = 'ed-end'; end.append(btn('+ Add a section', () => addSection(arr(page().sections).length)));
    root.querySelector('footer.site').before(end);
    if (S.sec !== null && !secEl()) S.sec = null;
    if (S.item && !root.querySelector(`[data-i="${S.item}"]`)) S.item = null;
    select(S.sec, S.item);
    win.scrollTo({ top: y, behavior: 'instant' });
    if (focus) focusOn(focus);
    drawFormat();
  }
  const btn = (label, fn, cls = '', title) => { const b = doc.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); flush(); fn(); }); return b; };
  const secEl = (s = S.sec) => s === null ? null : root.querySelector(`[data-s="${s}"]`);
  function focusOn(path, all = true) {
    const e = root.querySelector(`[data-t="${path}"]`) || root.querySelector(`[data-t^="${path}."]`);
    if (!e) return;
    const sec = e.closest('[data-s]'), it = e.closest('[data-i]');
    select(sec ? sec.dataset.s : null, it ? it.dataset.i : null);
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    win.focus(); e.focus({ preventScroll: true });
    if (all) win.getSelection().selectAllChildren(e);
  }

  /* selection: the chosen section shows its empty places and its buttons */
  function select(sec, item) {
    S.sec = sec; S.item = item;
    root.querySelectorAll('.ed-on').forEach(e => { if (e.dataset.s !== String(sec)) e.classList.remove('ed-on'); });
    root.querySelectorAll('.ed-item').forEach(e => e.classList.remove('ed-item'));
    const e = secEl(); if (e) e.classList.add('ed-on');
    const i = item && root.querySelector(`[data-i="${item}"]`); if (i) i.classList.add('ed-item');
    drawTools();
  }
  function drawTools() {
    const ui = doc.getElementById('ed-ui'); ui.replaceChildren();
    const e = secEl(); if (!e) return;
    const n = +S.sec, list = page().sections || [], s = list[n];
    const bar = doc.createElement('div'); bar.className = 'ed-bar'; bar.id = 'ed-sec';
    const name = doc.createElement('b'); name.textContent = S.sec === 'hero' ? 'Top of the page' : SECTION_NAMES[s.layout] || 'Section'; bar.append(name);
    if (S.sec !== 'hero') {
      const up = btn('↑', () => moveSection(n, -1), '', 'Move this section up'), down = btn('↓', () => moveSection(n, 1), '', 'Move this section down');
      up.disabled = !n; down.disabled = n === list.length - 1;
      bar.append(up, down, btn('Style', () => styleSection(n), '', 'Background, spacing and layout'), btn('Copy', () => { list.splice(n + 1, 0, clone(s)); S.sec = String(n + 1); S.item = null; changed(); reveal(); }, '', 'Make a copy of this section'),
        btn('Delete', () => { list.splice(n, 1); S.sec = S.item = null; changed(); UI.toast('Section deleted. Press Undo to bring it back.'); }, 'del', 'Delete this section'));
    }
    const plus = doc.createElement('div'); plus.id = 'ed-plus'; plus.append(btn('+ Add a section here', () => addSection(S.sec === 'hero' ? 0 : n + 1)));
    ui.append(bar, plus);
    const it = S.item && root.querySelector(`[data-i="${S.item}"]`);
    if (it) {
      const [lp, k] = split(S.item), items = at(lp), kind = split(lp)[1] || lp, o = items[+k];
      const b = doc.createElement('div'); b.className = 'ed-bar small'; b.id = 'ed-it';
      const mv = d => { const [x] = items.splice(+k, 1); items.splice(+k + d, 0, x); S.item = `${lp}.${+k + d}`; changed(); };
      const back = btn('←', () => mv(-1), '', 'Move earlier'), fwd = btn('→', () => mv(1), '', 'Move later'); back.disabled = +k === 0; fwd.disabled = +k === items.length - 1;
      b.append(back, fwd);
      if (kind === 'cards') b.append(btn('Photo', () => pictureForm(S.item)), btn('Link', () => cardLink(S.item)));
      if (kind !== 'blocks') b.append(btn('Copy', () => { items.splice(+k + 1, 0, clone(o)); S.item = `${lp}.${+k + 1}`; changed(); }, '', 'Make a copy'));
      b.append(btn('Delete', () => removeItem(lp, +k), 'del', 'Delete this one'));
      ui.append(b);
    }
    place();
  }
  function place() {
    const e = secEl(), bar = doc && doc.getElementById('ed-sec'); if (!e || !bar) return;
    const y = win.scrollY, r = e.getBoundingClientRect(), W = doc.documentElement.clientWidth;
    const hh = root.querySelector('header.site'), top = hh ? Math.max(hh.getBoundingClientRect().bottom, 0) : 0;
    const t = Math.min(Math.max(r.top + 8, top + 6), Math.max(r.bottom - 50, r.top + 8));
    bar.style.top = t + y + 'px'; bar.style.left = Math.min(12, W) + 'px';
    const plus = doc.getElementById('ed-plus'); plus.style.top = r.bottom + y + 'px';
    const b = doc.getElementById('ed-it'), it = b && root.querySelector(`[data-i="${S.item}"]`);
    if (it) {
      const q = it.getBoundingClientRect();
      let yy = q.top - 40; const left = Math.max(8, Math.min(q.right - b.offsetWidth, W - b.offsetWidth - 8));
      if (Math.abs(yy - t) < 40 && left < bar.offsetWidth + 20) yy = q.bottom + 6;
      b.style.top = yy + y + 'px'; b.style.left = left + 'px';
    }
  }
  const reveal = () => { const e = secEl(); if (e) e.scrollIntoView({ block: 'center', behavior: 'instant' }); };
  function removeItem(lp, k) {
    const items = at(lp), sec = /^sections\.(\d+)\.(\w+)$/.exec(lp);
    items.splice(k, 1); S.item = null;
    if (!items.length) {
      if (sec && LIST_OF[page().sections[+sec[1]].layout] === sec[2]) { page().sections.splice(+sec[1], 1); S.sec = null; }
      else { const [p, key] = split(lp); delete at(p)[key]; }
    }
    changed(); UI.toast('Deleted. Press Undo to bring it back.');
  }
  function moveSection(n, d) { const l = page().sections, [x] = l.splice(n, 1); l.splice(n + d, 0, x); S.sec = String(n + d); S.item = null; changed(); reveal(); }

  /* ---------- typing ---------- */
  let active = null, dirty = false, typeTimer;
  function flush() {
    clearTimeout(typeTimer);
    if (!active || !dirty) return;
    dirty = false;
    put(active.dataset.t, Txt.markdown(Txt.parse(active, active.dataset.k).blocks, active.dataset.k));
    changed({ draw: false, group: S.slug + active.dataset.t });
    if (active.dataset.t.startsWith('hero.title')) drawPages();
  }
  function typed(el) {
    active = el; dirty = true;
    const empty = !el.textContent.trim();
    el.toggleAttribute('data-empty', empty);
    if (empty && el.dataset.k !== 'rich' && el.innerHTML) el.innerHTML = '';
    clearTimeout(typeTimer); typeTimer = setTimeout(flush, 350);
    place();
  }
  const rangeIn = el => { const s = win.getSelection(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); return el.contains(r.commonAncestorContainer) ? r : null; };
  const lineEls = (el, kind) => kind === 'rich' ? [...el.querySelectorAll('p,h3,li')] : [el];
  function spot(el, kind, [b, o]) {
    const box = lineEls(el, kind)[b] || el, walk = doc.createTreeWalker(box, 5);
    let n, pos = 0;
    while ((n = walk.nextNode())) {
      if (n.nodeType === 3) { if (o <= pos + n.length) return [n, o - pos]; pos += n.length; }
      else if (n.tagName === 'BR') { const i = [...n.parentNode.childNodes].indexOf(n); if (o <= pos) return [n.parentNode, i]; pos++; }
    }
    return [box, box.childNodes.length];
  }
  function caret(el, kind, s, e) {
    const a = spot(el, kind, s), z = spot(el, kind, e), sel = win.getSelection();
    el.focus({ preventScroll: true }); sel.setBaseAndExtent(a[0], a[1], z[0], z[1]);
  }
  // runs a change on the text being edited and puts the selection back
  function edit(fn) {
    const el = active, r = el && rangeIn(el); if (!r) return;
    flush(); lastGroup = '';                                          // each styling step can be undone on its own
    const kind = el.dataset.k, { blocks, sel } = Txt.parse(el, kind, r);
    const out = fn(blocks, sel.s, sel.e, kind) || [sel.s, sel.e];
    el.innerHTML = Txt.html(blocks, kind); caret(el, kind, ...out); typed(el); flush(); lastGroup = ''; drawFormat();
  }
  const toggle = k => edit((b, s, e) => { const [a, z] = Txt.reach(b, s, e), on = Txt.marks(b, a, z)[k]; Txt.each(b, a, z, r => { if (on) delete r[k]; else r[k] = 1; }); });
  const paint = (k, v) => edit((b, s, e) => { const [a, z] = Txt.reach(b, s, e, true); Txt.each(b, a, z, r => { if (v) r[k] = v; else delete r[k]; }); });
  const shape = type => edit((b, s, e) => { const on = b.slice(s[0], e[0] + 1).every(x => x.type === type); for (let k = s[0]; k <= e[0]; k++) { b[k].type = on ? 'p' : type; if (/l$/.test(b[k].type)) b[k].align = ''; } });
  const align = v => edit((b, s, e) => { for (let k = s[0]; k <= e[0]; k++) if (/^(p|h3)$/.test(b[k].type)) b[k].align = v; });
  const plain = () => edit((b, s, e) => { const [a, z] = Txt.reach(b, s, e, true); Txt.each(b, a, z, r => { delete r.b; delete r.i; delete r.c; delete r.s; delete r.a; }); for (let k = a[0]; k <= z[0]; k++) { b[k].align = ''; b[k].type = 'p'; } });
  async function linkForm() {
    const el = active, r = el && rangeIn(el); if (!r) return;
    const kind = el.dataset.k, { blocks, sel } = Txt.parse(el, kind, r), [s, e] = Txt.reach(blocks, sel.s, sel.e);
    if (Txt.isCaret(s, e)) return UI.toast('First select the words that should become a link.');
    const now = Txt.marks(blocks, s, e).a, path = el.dataset.t;
    const v = await UI.form('Link', [{ k: 'link', label: 'Where should these words lead?', type: 'dest' }], { link: now }, { remove: now && 'Remove link', check: o => o.link ? '' : 'Please choose where the link goes.' });
    const again = root.querySelector(`[data-t="${path}"]`); if (!again) return;
    active = again; caret(again, kind, s, e);
    if (v) edit((b, x, y) => Txt.each(b, x, y, q => { if (v === 'remove') delete q.a; else q.a = href(v.link); }));
  }

  /* ---------- clicks and keys inside the page ---------- */
  function wire() {
    doc.addEventListener('click', e => {
      const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
      if (!t || t.closest('#ed-ui')) return;
      if (t.closest('a,button,label,input,select,form')) e.preventDefault();
      const f = s => t.closest(s);
      if (f('.burger')) { root.querySelector('nav.main').classList.toggle('open'); f('.burger').classList.toggle('x'); return; }
      if (f('[data-site]')) {
        const a = f('a'); if (!a) return;
        const s = href(a.getAttribute('href')).replace(/\.html$/, '');
        if (page(s)) open(s); else UI.toast('This leads to ' + a.getAttribute('href').replace(/^(mailto|tel):/, ''));
        return;
      }
      const sec = f('[data-s]'), it = f('[data-i]');
      if (!sec) { if (!f('.ed-end')) { flush(); select(null, null); } return; }
      const before = t.getBoundingClientRect().top;
      const nowS = sec.dataset.s, nowI = it ? it.dataset.i : null;
      if (nowS !== S.sec || nowI !== S.item) {
        select(nowS, nowI);
        const d = t.getBoundingClientRect().top - before;            // empty places just appeared: keep what was clicked under the mouse
        if (Math.abs(d) > 1) win.scrollBy({ top: d, behavior: 'instant' });
      }
      if (f('[data-add]')) { flush(); return addItem(f('[data-add]').dataset.add); }
      if (f('[data-photos]')) { flush(); return addPhotos(f('[data-photos]').dataset.photos); }
      if (f('[data-piece]')) { flush(); return addPiece(f('[data-block]').dataset.block, f('[data-piece]').dataset.piece); }
      if (f('[data-link]')) { flush(); return buttonForm(JSON.parse(f('[data-link]').dataset.link), f('[data-link]').dataset.li); }
      if (f('[data-t]')) return;
      if (f('[data-m]')) { flush(); return pictureForm(f('[data-m]').dataset.m); }
      if (f('.crumbs a')) return open('index');
      if (f('form.f')) UI.toast('Visitors fill in this form. Their message goes to the email address in your contact details.');
    });
    doc.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-t]'); if (!el) return; if (active !== el) { flush(); active = el; }
      const sec = el.closest('[data-s]'), it = el.closest('[data-i]'), i = it ? it.dataset.i : null; if (sec && (sec.dataset.s !== S.sec || i !== S.item) && !pointer) select(sec.dataset.s, i); drawFormat(); });
    let pointer = false;
    doc.addEventListener('pointerdown', () => { pointer = true; }, true);
    doc.addEventListener('pointerup', () => { setTimeout(() => { pointer = false; }, 50); }, true);
    doc.addEventListener('focusout', e => {
      const el = e.target.closest && e.target.closest('[data-t]'); if (!el) return;
      flush();
      const [p, k] = split(el.dataset.t);                             // an emptied tag or word disappears
      if (!dirty && /^\d+$/.test(k) && !el.textContent.trim() && Array.isArray(at(p)) && at(p)[+k] === '') setTimeout(() => { if (at(el.dataset.t) === '') removeItem(p, +k); });
    });
    doc.addEventListener('input', e => { const el = e.target.closest && e.target.closest('[data-t]'); if (el) typed(el); });
    doc.addEventListener('beforeinput', e => { if (/^format|^insertFrom(Drop|Yank)|^deleteByDrag|^history/.test(e.inputType)) e.preventDefault(); });
    doc.addEventListener('paste', e => {
      const el = e.target.closest && e.target.closest('[data-t]') || active; if (!el) return;
      e.preventDefault(); active = el;
      const text = e.clipboardData.getData('text/plain');
      if (text) edit((b, s, x, kind) => { const c = Txt.insert(b, s, x, text, kind); return [c, c]; });
      else if (e.clipboardData.files.length) UI.toast('To add a photo, click a picture or use “+ Photo”.');
    });
    for (const n of ['dragover', 'drop', 'dragstart', 'submit']) doc.addEventListener(n, e => e.preventDefault());
    doc.addEventListener('keydown', e => {
      if (keys(e)) return;
      const el = e.target.closest && e.target.closest('[data-t]'); if (!el || e.isComposing) return;
      const k = el.dataset.k;
      if (e.key === 'Enter') {
        if (k === 'lines') { e.preventDefault(); edit((b, s, x) => { const at = b[0]; const c = Txt.insert(b, s, x, '\u0001', 'inline'); b[0].runs.forEach(r => { r.t = r.t.replace('\u0001', '\n'); }); return at && [c, c]; }); }
        else if (k !== 'rich') { e.preventDefault(); el.blur(); }
      }
      if (e.key === 'Escape') { el.blur(); select(S.sec, null); }
    });
    doc.addEventListener('selectionchange', drawFormat);
    doc.addEventListener('error', e => {                               // published moments ago: the website itself may not have the photo yet
      const i = e.target; if (i.tagName !== 'IMG' || i.dataset.tried || !i.src.startsWith(ROOT)) return;
      i.dataset.tried = 1; i.src = `https://raw.githubusercontent.com/${GitHub.OWNER}/${GitHub.REPO}/main/${i.src.slice(ROOT.length)}`;
    }, true);
    win.addEventListener('scroll', place, { passive: true }); win.addEventListener('resize', place);
    new win.ResizeObserver(place).observe(root);
  }
  function keys(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
    const k = e.key.toLowerCase(), text = active && rangeIn(active) && active.dataset.k !== 'plain';
    const act = { z: () => e.shiftKey ? travel(redos, undos) : travel(undos, redos), y: () => travel(redos, undos), s: () => { flush(); UI.toast('Your work is saved on this computer. Press Publish to put it on the website.'); },
      b: () => text && toggle('b'), i: () => text && toggle('i'), k: () => text && linkForm(), u: () => {} }[k];
    if (!act || document.querySelector('dialog[open]')) return false;
    e.preventDefault(); act(); return true;
  }

  /* ---------- adding things ---------- */
  function addItem(path) {
    const [p, key] = split(path), o = p ? at(p) : page(), list = o[key] = arr(o[key]);
    const x = NEW_ITEM[key](), prev = list[list.length - 1];
    if (key === 'cards' && prev && !hasMedia(prev)) delete x.art;
    if (key === 'cards' && prev && hasMedia(prev)) { x.art = 'abstract'; x.art_seed = list.length + 1; }
    if (key === 'prices' && prev && !prev.note) delete x.note;
    if (key === 'buttons' && page().sections && signupButton(site()).link !== 'contact') Object.assign(x, signupButton(site()));
    list.push(x); S.item = key === 'buttons' ? S.item : `${path}.${list.length - 1}`;
    changed();
    if (key === 'buttons') return buttonForm({ label: `${path}.${list.length - 1}.label`, link: `${path}.${list.length - 1}.link`, style: `${path}.${list.length - 1}.style` }, `${path}.${list.length - 1}`);
    focusOn(`${path}.${list.length - 1}`);
  }
  function addPiece(p, piece) {
    const b = at(p);
    if (piece === 'photo') return pictureForm(p);
    if (piece === 'button') { Object.assign(b, { button_label: 'Button', button_link: 'contact' }); changed(); return buttonForm({ label: p + '.button_label', link: p + '.button_link', style: p + '.button_style' }); }
    b[piece] = [NEW_ITEM[piece](), NEW_ITEM[piece]()]; changed(); focusOn(`${p}.${piece}.0`);
  }
  async function addSection(index) {
    const s = await UI.dialog('Add a section', close => h('div', { cls: 'body picks' }, SECTIONS.map(x => h('button', { type: 'button', onclick: () => close(x.make()) }, h('span', { html: x.pic }), x.name))), { wide: true });
    if (!s) return;
    page().sections = arr(page().sections); page().sections.splice(index, 0, s);
    S.sec = String(index); S.item = null; changed(); reveal();
  }
  async function styleSection(n) {
    const s = page().sections[n], two = s.layout === 'columns';
    const defs = [
      s.layout !== 'marquee' && { k: 'tint', label: 'Background', type: 'choice', options: [['none', 'Plain', '#FCF1F1'], ['tint', 'Pink', '#f6e3e3'], ['dark', 'Dark', '#231a24']] },
      s.layout !== 'marquee' && { k: 'space', label: 'Space above and below', type: 'choice', options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']] },
      !['columns', 'facts', 'quote', 'cta', 'notice', 'marquee'].includes(s.layout) && { k: 'align', label: 'Heading', type: 'choice', options: [['left', 'Left'], ['center', 'Centre']] },
      s.layout === 'cards' && { k: 'columns', label: 'Cards next to each other', type: 'choice', options: [['3', 'Up to 3'], ['4', 'Up to 4']] },
      two && { k: 'side', label: 'Columns', type: 'choice', options: [['1', 'One column'], ['2', 'Two columns']].slice(s.blocks.length > 1 ? 1 : 0) },
      two && s.blocks.length === 2 && { k: 'swap', label: 'Order', type: 'choice', options: [['no', 'Keep as it is'], ['yes', 'Swap left and right']] },
      s.layout === 'marquee' && { type: 'note', label: 'Click a word to change it. This strip has no other style choices.' }
    ].filter(Boolean);
    const v = await UI.form('Style: ' + (SECTION_NAMES[s.layout] || 'Section'), defs, { ...s, tint: s.tint || ({ quote: 'dark', cta: 'tint' }[s.layout] || 'none'), space: s.space || 'normal', align: s.align || 'left', columns: String(s.columns || 3), side: String(s.blocks ? Math.min(s.blocks.length, 2) : 1), swap: 'no' });
    if (!v) return;
    const set = (k, val, normal) => { if (val === normal) delete s[k]; else s[k] = val; };
    set('tint', v.tint, { quote: 'dark', cta: 'tint' }[s.layout] || 'none'); set('space', v.space, 'normal'); set('align', v.align, 'left');
    if (s.layout === 'cards') set('columns', +v.columns, 3);
    if (two && v.side === '2' && s.blocks.length === 1) s.blocks.push(NEW_ITEM.blocks());
    if (v.swap === 'yes') s.blocks.reverse();
    S.item = null; changed();
  }

  /* ---------- buttons, links, pictures ---------- */
  async function buttonForm(paths, li) {
    const now = { label: at(paths.label), link: at(paths.link), style: paths.style ? at(paths.style) || (/^sections\.\d+\.button_style$/.test(paths.style) ? 'link' : 'solid') : undefined };
    const v = await UI.form('Button', [
      { k: 'label', label: 'Words on the button', autofocus: true }, { k: 'link', label: 'When clicked, go to', type: 'dest' },
      paths.style && { k: 'style', label: 'Look', type: 'choice', options: [['solid', 'Filled'], ['outline', 'Outline'], ['link', 'Underlined words']] }
    ].filter(Boolean), now, { remove: 'Remove button', check: o => !o.label ? 'Please write the words on the button.' : !o.link ? 'Please choose where the button goes.' : '' });
    if (!v) return;
    if (v === 'remove') { if (li) { const [p, k] = split(li); at(p).splice(+k, 1); } else for (const p of Object.values(paths)) put(p, ''); }
    else for (const k of Object.keys(paths)) put(paths[k], v[k]);
    changed();
  }
  async function cardLink(p) {
    const c = at(p), v = await UI.form('Card link', [{ k: 'link', label: 'When the card is clicked, go to', type: 'dest', none: 'Nowhere (not clickable)' }], { link: c.link });
    if (v) { if (v.link) c.link = v.link; else delete c.link; changed(); }
  }

  const HEIC = 'This photo is in the iPhone “HEIC” format, which browsers can’t show. On the iPhone, go to Settings → Camera → Formats → Most Compatible for new photos. For this one, open it on the phone, take a screenshot of it, and use that.';
  async function readPhoto(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { throw new Error(/hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type) ? HEIC : `“${file.name}” is not a picture this browser can open. Please use a JPG or PNG.`); }
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = h('canvas', {});
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
    let clear = false;
    if (/png|webp/.test(file.type)) { const t = h('canvas', {}); t.width = t.height = 64; const q = t.getContext('2d'); q.drawImage(bmp, 0, 0, 64, 64); const d = q.getImageData(0, 0, 64, 64).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; } }
    const url = clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .86);
    const path = `uploads/${slugify(file.name.replace(/\.\w+$/, '')) || 'photo'}-${Math.random().toString(36).slice(2, 7)}.${clear ? 'png' : 'jpg'}`;
    S.photos[path] = { url, data: url.split(',')[1] };
    return path;
  }
  const pickFiles = multiple => new Promise(ok => { const i = h('input', { type: 'file', accept: 'image/*', multiple }); i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.id = 'picker'; i.hidden = true; (document.getElementById('picker') || { remove() {} }).remove(); (document.querySelector('dialog[open]') || document.body).append(i); i.click(); });
  async function takePhotos(multiple) {
    const out = [];
    for (const f of await pickFiles(multiple)) try { out.push([await readPhoto(f), f]); } catch (e) { UI.toast(e.message, true); }
    return out;
  }
  const photoUrl = p => S.photos[p] ? S.photos[p].url : ROOT + p;

  async function pictureForm(p) {
    const o = at(p), inBlock = /blocks\.\d+$/.test(p), only = inBlock && isPicture(o);
    const v = await UI.dialog(hasMedia(o) ? 'Change picture' : 'Add a picture', close => {
      const x = { image: o.image ? clean(o.image) : '', art: o.art, art_seed: o.art_seed, caption: o.caption || '', image_focus: o.image_focus || 'center', shape: o.shape || '' };
      const body = h('div', { cls: 'body picture' }), all = [...new Set([...Object.keys(S.photos), ...S.uploads])];
      const draw = () => {
        const chosen = x.image ? h('img', { src: photoUrl(x.image), alt: '', style: 'object-position:center ' + x.image_focus }) : x.art ? h('div', { html: win.RAL.art(x.art, +x.art_seed || 1) }) : h('span', {}, 'No picture yet');
        const desc = h('input', { placeholder: 'e.g. Children painting at a round table' }); desc.value = x.caption; desc.oninput = () => { x.caption = desc.value; };
        const pick = (k, opts, cur) => h('div', { cls: 'choice' }, opts.map(([val, l]) => h('button', { type: 'button', cls: cur === val ? 'on' : '', onclick: () => { x[k] = val; draw(); } }, l)));
        body.replaceChildren(
          h('div', { cls: 'now' }, h('div', { cls: 'shot' }, chosen), h('div', {},
            h('button', { type: 'button', cls: 'btn main', onclick: async () => { const [f] = await takePhotos(false); if (f) { x.image = f[0]; draw(); } } }, 'Choose a photo from this device'),
            x.image && h('div', { cls: 'field' }, h('span', {}, 'If it is cut off, keep the'), pick('image_focus', [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']], x.image_focus)),
            only && h('div', { cls: 'field' }, h('span', {}, 'Shape'), pick('shape', [['', 'Tall'], ['sq', 'Square'], ['wide', 'Wide']], x.shape)),
            x.image && h('label', { cls: 'field' }, h('span', {}, 'What is in the photo?'), desc, h('small', {}, 'Read aloud to visitors who can’t see it.')))),
          all.length ? h('h3', {}, 'Photos already on the website') : '', h('div', { cls: 'thumbs' }, all.map(u => h('button', { type: 'button', title: u.replace('uploads/', ''), cls: x.image === u ? 'on' : '', onclick: () => { x.image = u; draw(); } }, h('img', { src: photoUrl(u), alt: u.replace('uploads/', ''), loading: 'lazy' })))),
          h('h3', {}, 'Or a drawing'), h('div', { cls: 'thumbs art' }, DRAWINGS.map(([k, l]) => h('button', { type: 'button', title: l, cls: !x.image && x.art === k ? 'on' : '', onclick: () => { x.art_seed = !x.image && x.art === k ? (+x.art_seed || 1) + 1 : +x.art_seed || 1; x.art = k; x.image = ''; draw(); } }, h('span', { html: win.RAL.art(k, 2) }), l))),
          h('p', { cls: 'hint' }, 'Click the same drawing again for another variation.'));
      };
      draw();
      return [body, h('footer', {}, hasMedia(o) && !/gallery\.\d+$/.test(p) && !(p === 'hero' && o.style === 'home') && h('button', { cls: 'btn danger left', onclick: () => close('remove') }, 'Remove picture'), h('button', { cls: 'btn', onclick: () => close(null) }, 'Cancel'), h('button', { cls: 'btn main', onclick: () => close(x) }, 'Use this'))];
    }, { wide: true });
    if (!v) return;
    if (v === 'remove') {
      if (only) { const [lp, k] = split(p); return removeItem(lp, +k); }
      for (const k of ['image', 'art', 'art_seed', 'caption', 'image_focus', 'shape']) delete o[k];
    } else {
      const set = (k, val) => { if (val) o[k] = val; else delete o[k]; };
      set('image', v.image); set('art', v.art); set('art_seed', v.art_seed); set('caption', v.image && v.caption); set('image_focus', v.image && v.image_focus !== 'center' && v.image_focus); set('shape', v.shape);
    }
    changed();
  }
  async function addPhotos(path) {
    const list = at(path), cat = list.length ? list[list.length - 1].category : 'Gallery', got = await takePhotos(true);
    if (!got.length) return;
    for (const [image, f] of got) { const name = f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim(); list.push(tidy({ title: /^(img|dsc|pxl|photo|image|screenshot|whatsapp)?[\s\d()]*/i.exec(name)[0] === name ? 'Untitled' : name, category: cat, image })); }
    S.item = `${path}.${list.length - 1}`; changed(); UI.toast(`${got.length === 1 ? 'Photo' : got.length + ' photos'} added. Click a title to change it.`); focusOn(S.item + '.title');
  }

  /* ---------- pages ---------- */
  const isPageLink = (link, s) => link !== undefined && href(link) === s + '.html';
  const menuSpot = s => { const nav = arr(site().nav); for (let i = 0; i < nav.length; i++) { if (nav[i].items) { if (nav[i].items.some(x => isPageLink(x.link, s))) return String(i); } else if (isPageLink(nav[i].link, s)) return 'main'; } return 'none'; };
  const menuItem = s => arr(site().nav).flatMap(n => n.items || [n]).find(x => isPageLink(x.link, s));
  function setMenu(s, where, label) {
    const nav = site().nav = arr(site().nav), now = menuSpot(s);
    if (now === where) { const m = menuItem(s); if (m) m.label = label; return; }
    const target = /^\d+$/.test(where) ? nav[+where] : null;
    if (now === 'main') nav.splice(nav.findIndex(n => !n.items && isPageLink(n.link, s)), 1);
    else if (now !== 'none') { const g = nav[+now]; g.items = g.items.filter(x => !isPageLink(x.link, s)); if (!g.items.length) nav.splice(+now, 1); }
    if (target) target.items.push({ label, link: s }); else if (where === 'main') nav.push({ label, link: s });
  }
  // every link to one page becomes a link to another (or is counted)
  function relink(from, to) {
    let n = 0;
    const re = new RegExp(`(\\]\\(|href=")/?${from}(\\.html)?(?=[)"#])`, 'g');
    const walk = (o, own) => { for (const k of Object.keys(o)) { const v = o[k];
      if (v && typeof v === 'object') walk(v, own);
      else if (typeof v === 'string') { if (/(^|_)link$/.test(k) && isPageLink(v, from)) { n++; if (to) o[k] = to; } else if (re.test(v)) { re.lastIndex = 0; n++; if (to) o[k] = v.replace(re, `$1${to}.html`); } re.lastIndex = 0; } } };
    for (const [p, d] of Object.entries(S.docs)) if (slugOf(p) !== from || to) walk(d);
    return n;
  }
  const menuOptions = () => [['none', 'Not in the menu'], ['main', 'In the main menu'], ...arr(site().nav).map((n, i) => n.items ? [String(i), `Under “${n.label}”`] : null).filter(Boolean)];
  const freeSlug = (name, own) => { const b = slugify(name) || 'page'; let s = b, n = 2; while ((slugs().includes(s) && s !== own) || ['edit', 'assets', 'uploads'].includes(s)) s = `${b}-${n++}`; return s; };

  async function newPage(copyOf) {
    const v = await UI.form(copyOf ? `Copy “${titleOf(copyOf)}”` : 'New page', [
      { k: 'title', label: 'Name of the page', ph: 'e.g. Clay modelling workshop', autofocus: true },
      !copyOf && { k: 'start', label: 'Start with', type: 'select', options: [...Object.entries(PAGE_STARTS).map(([k, x]) => [k, x[0]]), ...slugs().filter(s => s !== 'index').map(s => ['copy:' + s, `A copy of “${titleOf(s)}”`])] },
      { k: 'where', label: 'Where should visitors find it?', type: 'select', options: menuOptions(), hint: 'You can change this later.' }
    ].filter(Boolean), { start: copyOf ? 'copy:' + copyOf : 'workshop', where: copyOf ? menuSpot(copyOf) : 'none' }, { ok: 'Create page', check: o => (o.title || '').trim() ? '' : 'Please give the page a name.' });
    if (!v) return;
    const title = v.title.trim(), slug = freeSlug(title), from = /^copy:(.+)/.exec(v.start);
    S.docs[PAGE(slug)] = from ? Object.assign(clone(page(from[1])), { title }) : { title, hero: { crumbs: title, title, lede: 'Write one or two sentences about this page.' }, sections: PAGE_STARTS[v.start][1](site()) };
    const p = page(slug); if (from) { p.hero = p.hero || {}; p.hero.title = title; if (p.hero.crumbs) p.hero.crumbs = title; delete p.description; }
    if (v.where !== 'none') setMenu(slug, v.where, title);
    S.slug = slug; S.sec = S.item = null; changed(); win.scrollTo(0, 0); UI.toast(`“${title}” is ready. Click any words to change them.`);
  }
  async function pageForm(s) {
    const p = page(s), home = s === 'index', m = menuItem(s);
    const v = await UI.form('Page settings', [
      { k: 'title', label: home ? 'Name shown in the browser tab and on Google' : 'Name of the page', hint: home ? '' : 'Shown in the browser tab and on Google. The big heading on the page is changed on the page itself.' },
      { k: 'description', label: 'Short description for Google', type: 'area', rows: 2 },
      !home && { k: 'where', label: 'Place in the menu', type: 'select', options: menuOptions(), redraw: true },
      !home && { k: 'label', label: 'Name in the menu', show: o => o.where !== 'none' },
      !home && { k: 'slug', label: 'Web address', hint: `The page opens at ${ROOT.replace(/^https?:\/\//, '')}…  Links on this website follow a change by themselves, but links people saved or shared will stop working.` }
    ].filter(Boolean), { title: p.title, description: p.description, where: menuSpot(s), label: m ? m.label : p.title, slug: s }, { remove: !home && 'Delete page', check: o => (o.title || '').trim() ? '' : 'Please give the page a name.' });
    if (!v) return;
    if (v === 'remove') return deletePage(s);
    p.title = v.title.trim(); if (v.description) p.description = v.description.trim(); else delete p.description;
    if (!home) {
      setMenu(s, v.where, (v.label || p.title).trim());
      const next = freeSlug(v.slug || p.title, s);
      if (next !== s) { S.docs[PAGE(next)] = p; delete S.docs[PAGE(s)]; relink(s, next); if (S.slug === s) S.slug = next; }
    }
    changed();
  }
  async function deletePage(s) {
    const name = titleOf(s), before = snap();
    setMenu(s, 'none'); for (const c of arr(site().footer_columns)) c.links = arr(c.links).filter(l => !isPageLink(l.link, s));
    const n = relink(s);
    const ok = await UI.ask(`Delete “${name}”?`, ['The page and its place in the menu will be removed.', n ? `${n === 1 ? 'One button or link' : n + ' buttons or links'} on other pages lead here. They will go to the home page instead.` : '', 'Nothing changes on the website until you publish, and you can bring the page back with Undo or from History.'].filter(Boolean), 'Delete page', { danger: true });
    if (!ok) { S.docs = JSON.parse(before).docs; return; }
    relink(s, 'index'); delete S.docs[PAGE(s)];
    if (S.slug === s) S.slug = 'index';
    S.sec = S.item = null; changed(); UI.toast(`“${name}” deleted. Press Undo to bring it back.`);
  }
  function open(s) { flush(); S.slug = s; S.sec = S.item = null; active = null; last = snap(); document.body.classList.remove('drawer'); drawPages(); drawPage(); if (win) win.scrollTo({ top: 0, behavior: 'instant' }); drawBar(); }

  /* ---------- menu, contact details, announcement ---------- */
  const linkFields = [{ k: 'label', label: 'Words' }, { k: 'link', label: 'Goes to', type: 'dest' }];
  const applySite = (v, keys) => { if (!v) return; for (const k of keys) { const x = tidy({ [k]: v[k] })[k]; if (x === undefined || (typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length)) delete site()[k]; else site()[k] = x; } changed(); };
  const siteForm = {
    async menu() {
      const v = await UI.form('Menu', [
        { k: 'nav', type: 'list', of: n => n.items ? [{ k: 'label', label: 'Drop-down name' }, { k: 'items', type: 'list', of: linkFields, add: [{ label: 'Add a link here', value: { label: '' } }] }] : linkFields, add: [{ label: 'Add a link', value: { label: '' } }, { label: 'Add a drop-down', value: { label: '', items: [] } }] },
        { type: 'title', label: 'Red button on the right' }, { k: 'reg_label', label: 'Words', hint: 'Leave empty to hide the button.' }, { k: 'reg_link', label: 'Goes to', type: 'dest' }
      ], { nav: arr(site().nav), reg_label: (site().register_button || {}).label, reg_link: (site().register_button || {}).link }, { wide: true, check: o => o.nav.some(n => !n.label || (n.items || []).some(x => !x.label)) ? 'One of the menu entries has no words yet.' : o.nav.some(n => n.items ? n.items.some(x => !x.link) : !n.link) ? 'One of the menu entries doesn’t lead anywhere yet.' : '' });
      if (v) applySite({ nav: v.nav.filter(n => !n.items || n.items.length), register_button: v.reg_label ? { label: v.reg_label, link: v.reg_link || 'contact' } : undefined }, ['nav', 'register_button']);
    },
    async details() {
      const v = await UI.form('Contact details & footer', [
        { k: 'name', label: 'Studio name' }, { k: 'tagline', label: 'Small line under the name' },
        { k: 'phone_display', label: 'Phone number', type: 'tel' }, { k: 'email', label: 'Email address', type: 'email', hint: 'Messages from the contact form go here.' },
        { k: 'locations', label: 'Addresses', type: 'list', of: [{ k: 'name', label: 'Name' }, { k: 'address', label: 'Address', type: 'area', rows: 2 }], add: [{ label: 'Add an address', value: {} }] },
        { type: 'note', label: 'These appear at the bottom of every page. The Contact page has its own text, so change that there too.' },
        { k: 'social', label: 'Social media', type: 'list', of: [{ k: 'label', label: 'Name', ph: 'Instagram' }, { k: 'link', label: 'Web address', ph: 'https://…' }], add: [{ label: 'Add', value: {} }] },
        { k: 'footer_text', label: 'Text in the footer', type: 'area', rows: 2 }, { k: 'copyright', label: 'Copyright line' },
        { k: 'footer_columns', label: 'Link columns in the footer', type: 'list', of: [{ k: 'title', label: 'Column heading' }, { k: 'links', type: 'list', of: linkFields, add: [{ label: 'Add a link', value: { label: '' } }] }], add: [{ label: 'Add a column', value: { title: '', links: [] } }] }
      ], site(), { wide: true, check: o => !o.name ? 'Please enter the studio name.' : o.email && !/^\S+@\S+\.\S+$/.test(o.email) ? 'The email address doesn’t look right.' : arr(o.social).some(s => !/^https?:\/\/\S+$/.test(s.link || '')) ? 'Each social media entry needs a web address starting with https://' : '' });
      if (!v) return;
      if (v.phone_display !== site().phone_display) v.phone = (v.phone_display || '').replace(/[^\d+]/g, '');
      for (const l of arr(v.locations)) if (l.address) { const old = arr(site().locations).find(x => x.address === l.address); if (!old) l.map_link = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.address.replace(/\s+/g, ' ')).replace(/%20/g, '+'); }
      applySite(v, ['name', 'tagline', 'phone', 'phone_display', 'email', 'locations', 'social', 'footer_text', 'copyright', 'footer_columns']);
    },
    async announce() {
      const v = await UI.form('Announcement strip', [{ type: 'note', label: 'The dark strip at the very top of every page. Leave the text empty to hide it.' }, { k: 'text', label: 'Text' }, { k: 'link_label', label: 'Link words', ph: 'Enrol now' }, { k: 'link', label: 'Link goes to', type: 'dest', none: 'No link' }], site().announcement || {}, { check: o => o.link_label && !o.link ? 'Please choose where the link goes.' : '' });
      if (v) applySite({ announcement: v.text ? v : undefined }, ['announcement']);
    }
  };

  /* ---------- screen: page list, top bar, text tools ---------- */
  function drawPages() {
    const box = $('#pages'), used = new Set(), row = s => { used.add(s); return h('li', { cls: s === S.slug ? 'on' : '' }, h('button', { cls: 'go', onclick: () => open(s) }, h('span', {}, s === 'index' ? 'Home' : titleOf(s)), json(PAGE(s)) !== baseJson(PAGE(s)) && h('i', { title: 'Changed, not published yet' })), h('button', { cls: 'more', title: 'Page settings', 'aria-label': 'Settings for ' + titleOf(s), onclick: () => { flush(); pageForm(s); } }, '⋯')); };
    const s = l => { const x = href(l).replace(/\.html$/, ''); return page(x) && !used.has(x) ? x : null; };
    const out = [row('index')];
    for (const n of arr(site().nav)) {
      if (n.items) { const rows = n.items.map(i => s(i.link)).filter(Boolean).map(row); if (rows.length) out.push(h('li', { cls: 'cap' }, n.label), ...rows); }
      else { const x = s(n.link); if (x) out.push(row(x)); }
    }
    const rest = slugs().filter(x => !used.has(x));
    if (rest.length) out.push(h('li', { cls: 'cap' }, 'Not in the menu'), ...rest.map(row));
    const y = box.scrollTop; box.replaceChildren(...out); box.scrollTop = y;
  }
  function drawBar() {
    const n = changes().length;
    $('#undo').disabled = !undos.length; $('#redo').disabled = !redos.length;
    $('#title').textContent = S.slug === 'index' ? 'Home' : titleOf(S.slug);
    $('#publish').disabled = !n || busy; $('#publish').textContent = busy ? 'Publishing…' : 'Publish';
    if (!live) $('#state').textContent = S.practice ? 'Practice: nothing is saved' : n ? 'Changes not published yet' : 'Everything is published';
    $('#state').className = n && !live ? 'due' : '';
    document.body.classList.toggle('previewing', S.preview); document.body.classList.toggle('phone', S.phone);
    $('#look').textContent = S.preview ? 'Back to editing' : 'Preview'; $('#look').classList.toggle('on', S.preview);
    $('#size').textContent = S.phone ? 'Computer view' : 'Phone view';
  }
  const tool = (id, label, title, fn, inner) => { const b = h('button', { type: 'button', id: 't-' + id, title, 'aria-label': title, disabled: true, onclick: fn }, inner || label); b.addEventListener('mousedown', e => e.preventDefault()); return b; };
  const COLOURS = [['', 'Normal colour', '#6f6168'], ['ink', 'Black', '#241a1f'], ['wine', 'Wine', '#8c3550'], ['rose', 'Rose', '#b04a68'], ['gold', 'Gold', '#8a6a3c'], ['sage', 'Green', '#56664f'], ['plum', 'Purple', '#6a4a78']];
  const SIZES = [['sm', 'Small', 'A'], ['', 'Normal size', 'A'], ['lg', 'Large', 'A'], ['xl', 'Very large', 'A']];
  const lines = d => h('span', { html: `<svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="1.6"/></svg>` });
  const formatBar = () => h('div', { id: 'format', role: 'toolbar', 'aria-label': 'Text style' },
    h('div', { cls: 'g' }, tool('b', 'B', 'Bold', () => toggle('b')), tool('i', 'I', 'Slanted accent', () => toggle('i'))),
    h('div', { cls: 'g' }, SIZES.map(([k, l, a]) => tool('s-' + k, a, l, () => paint('s', k)))),
    h('div', { cls: 'g dots' }, COLOURS.map(([k, l, c]) => tool('c-' + k, '', l, () => paint('c', k), h('i', { style: 'background:' + c })))),
    h('div', { cls: 'g' }, tool('h3', 'Heading', 'Small heading', () => shape('h3')), tool('ul', '•—', 'Bullet list', () => shape('ul')), tool('ol', '1—', 'Numbered list', () => shape('ol'))),
    h('div', { cls: 'g' }, tool('a-', '', 'Left', () => align(''), lines('M0 1h16M0 5h10M0 9h16M0 13h8')), tool('a-center', '', 'Centre', () => align('center'), lines('M0 1h16M3 5h10M0 9h16M4 13h8')), tool('a-right', '', 'Right', () => align('right'), lines('M0 1h16M6 5h10M0 9h16M8 13h8'))),
    h('div', { cls: 'g' }, tool('a', 'Link', 'Turn words into a link', linkForm), tool('x', 'Clear style', 'Remove all styling', plain)),
    h('span', { id: 'tip' }, 'Click any words on the page to change them'));
  function drawFormat() {
    const box = $('#format'); if (!box) return;
    const r = active && doc.contains(active) && doc.activeElement === active ? rangeIn(active) : null, k = r && active.dataset.k;
    const styled = !!r && k !== 'plain', rich = k === 'rich', m = styled ? (p => Txt.marks(p.blocks, p.sel.s, p.sel.e))(Txt.parse(active, k, r)) : {};
    const inLinkedCard = r && active.closest('a.card');
    for (const b of box.querySelectorAll('button')) {
      const id = b.id.slice(2), [g, v] = [id.split('-')[0], id.slice(id.indexOf('-') + 1)];
      b.disabled = !(styled && (/^(b|i|s|c|x)$/.test(g) || (id === 'a' && !inLinkedCard) || rich));
      b.classList.toggle('on', styled && (id === 'b' ? m.b : id === 'i' ? m.i : id === 'a' ? !!m.a : /^(h3|ul|ol)$/.test(id) ? m.type === id : g === 's' ? m.s === v : g === 'c' ? m.c === v : g === 'a' && rich ? m.align === v : false));
    }
    $('#tip').hidden = !!r;
  }
  function drawPreview() {
    const f = $('#look-frame');
    f.onload = () => {
      const d = f.contentDocument; if (!d || !d.body) return;
      d.addEventListener('click', e => { const a = e.target.closest('a'); if (!a || a.getAttribute('href').startsWith('#')) return; e.preventDefault(); const s = href(a.getAttribute('href')).replace(/\.html$/, ''); if (page(s)) open(s); else UI.toast('On the website this opens ' + a.getAttribute('href').replace(/^(mailto|tel):/, '')); }, true);
      d.addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); }, true);
      d.addEventListener('keydown', keys);
    };
    f.srcdoc = renderer(false).page(S.slug, page()).replace('<head>', () => `<head><base href="${ROOT}">`);
  }

  /* ---------- publishing ---------- */
  let busy = false, live = null;
  function summary() {
    const ch = changes(), names = f => ch.filter(f).map(docName).map(n => `“${n}”`).join(', ');
    const isPage = p => p !== SITE, isNew = p => isPage(p) && !S.base.files[p], isGone = p => isPage(p) && !S.docs[p];
    // a page whose web address changed is one file gone and one new with the same name
    const moved = p => isNew(p) && ch.some(q => isGone(q) && docName(q) === docName(p)), left = p => isGone(p) && ch.some(q => isNew(q) && docName(q) === docName(p));
    const added = p => isNew(p) && !moved(p), gone = p => isGone(p) && !left(p);
    return [['New: ', names(added)], ['Changed: ', names(p => isPage(p) && !isNew(p) && !isGone(p))], ['New web address: ', names(moved)], ['Deleted: ', names(gone)], ['Also: ', ch.includes(SITE) ? 'menu, contact details or footer' : ''], ['Photos: ', usedPhotos().length ? String(usedPhotos().length) + ' new' : '']].filter(x => x[1]).map(x => x[0] + x[1]);
  }
  async function publish() {
    flush();
    if (S.practice) return UI.ask('This is practice mode', 'Nothing you do here changes the website. To publish, go back and sign in with your access key.', 'OK', { no: '' });
    if (!changes().length) return;
    const list = summary();
    if (!await UI.ask('Publish to the website?', [h('ul', {}, list.map(x => h('li', {}, x))), 'Visitors will see this in a minute or two. You can always go back to an earlier version under History.'], 'Publish now', { no: 'Not yet' })) return;
    busy = true; drawBar();
    try {
      for (let tries = 0; ; tries++) {
        const headNow = await GitHub.head();
        if (headNow !== S.base.commit) {
          const v = await GitHub.version(headNow); S.uploads = v.uploads;
          if (!await settle(catchUp(readVersion(v)))) { changed(); return; }
          changed();
        }
        const files = Object.fromEntries(changes().map(p => [p, S.docs[p] ? write(tidy(S.docs[p])) : null]));
        if (!Object.keys(files).length) { UI.toast('The website already has all of this.'); return; }
        const photos = Object.fromEntries(usedPhotos().map(p => [p, S.photos[p].data]));
        try {
          const sent = Object.fromEntries(Object.keys(files).map(p => [p, json(p)]));
          const sha = await GitHub.publish(S.base, files, photos, `Website update by ${S.name || 'the editor'}\n\n${list.join('\n')}`);
          for (const p of Object.keys(photos)) { delete S.photos[p].data; if (!S.uploads.includes(p)) S.uploads.push(p); }
          for (const [p, j] of Object.entries(sent)) if (j === null) delete S.base.files[p]; else S.base.files[p] = { sha: '', json: j };
          S.base.commit = sha; S.base.tree = (await GitHub.version(sha)).tree;
          await storeDraft(); watch(sha);
          break;
        } catch (e) { if (e.kind !== 'moved' || tries > 1) throw e; }
      }
    } catch (e) { trouble(e); }
    finally { busy = false; drawPages(); drawBar(); }
  }
  // waits until the website itself says it was built from this version
  async function watch(sha) {
    live = sha; const t0 = Date.now(), say = (text, cls = '') => { $('#state').replaceChildren(text); $('#state').className = cls; };
    say('Published. Updating the website…', 'wait');
    while (live === sha) {
      await new Promise(r => setTimeout(r, 6000));
      const now = await fetch(ROOT + 'version.json?' + Date.now(), { cache: 'no-store' }).then(r => r.json()).catch(() => ({}));
      if (live !== sha) return;
      if (now.sha === sha) { live = null; drawBar(); if (!changes().length) $('#state').replaceChildren('Your changes are live ✓'); UI.toast('Your changes are now on the website.'); return; }
      if (Date.now() - t0 > 40000 && await GitHub.failed(sha)) { live = null; drawBar(); return void UI.ask('The website could not be updated', 'Your changes are saved, but building the website failed, so visitors still see the previous version. Please tell your developer, or bring back an earlier version under History.', 'OK', { no: '' }); }
      if (Date.now() - t0 > 6 * 60000) { live = null; drawBar(); UI.toast('Your changes are saved, but the website is taking longer than usual to update. Please look again in a few minutes.', true); return; }
    }
  }
  async function trouble(e) {
    console.error(e);
    if (e.kind === 'key') { await UI.ask('Please sign in again', [e.message, 'Your work is saved on this computer and will be here after you sign in.'], 'Sign in', { no: '' }); await storeDraft(); local.del('ral-key'); location.reload(); return; }
    await UI.ask('That didn’t work', e.message || 'Something went wrong. Your work is saved on this computer.', 'OK', { no: '' });
  }

  async function history() {
    flush();
    if (S.practice) return UI.toast('History is available after signing in.');
    let list; try { list = await GitHub.history(); } catch (e) { return trouble(e); }
    const day = d => d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const pick = await UI.dialog('Earlier versions', close => h('div', { cls: 'body versions' }, h('p', { cls: 'hint' }, 'Opening an earlier version shows it here first. The website only changes when you press Publish.'), list.map((c, i) => { const [first, ...rest] = c.what.split('\n').filter(Boolean); return h('div', { cls: 'li' }, h('div', { cls: 'in' }, h('b', {}, day(c.when)), h('p', {}, first), rest.filter(x => !/^co-authored-by/i.test(x)).slice(0, 4).map(x => h('small', {}, x))), i === 0 ? h('span', { cls: 'cap' }, 'Published now') : h('button', { cls: 'btn', onclick: () => close(c) }, 'Open')); })), { wide: true });
    if (!pick) return;
    if (changes().length && !await UI.ask('Replace what you are working on?', 'You have changes that are not published yet. Opening an earlier version replaces them. You can still use Undo.', 'Open earlier version')) return;
    try {
      const v = readVersion(await GitHub.version(pick.sha));
      S.docs = Object.fromEntries(Object.entries(v.files).map(([p, f]) => [p, JSON.parse(f.json)]));
      if (!page()) S.slug = 'index'; S.sec = S.item = null; changed(); UI.toast('This is the version from ' + day(pick.when) + '. Press Publish to use it, or Undo to go back.');
    } catch (e) { trouble(e); }
  }
  async function discard() {
    flush();
    if (!changes().length) return UI.toast('There is nothing to throw away. Everything is published.');
    if (!await UI.ask('Throw away your changes?', 'Everything goes back to what is on the website now.', 'Throw away', { danger: true })) return;
    S.docs = Object.fromEntries(Object.entries(S.base.files).map(([p, f]) => [p, JSON.parse(f.json)]));
    if (!page()) S.slug = 'index'; S.sec = S.item = null; changed();
  }
  async function signOut() {
    flush();
    if (!S.practice && changes().length && !await UI.ask('Sign out?', 'Your unpublished changes stay on this computer and will be here when you sign in again.', 'Sign out')) return;
    await storeDraft(); local.del('ral-key'); location.reload();
  }
  const help = () => UI.dialog('How it works', close => [h('div', { cls: 'body' }, h('dl', { cls: 'help' }, [
    ['Change words', 'Click them and type. The bar at the top changes their style.'],
    ['Change a photo or button', 'Click it.'],
    ['Move, copy, restyle or delete a section', 'Click inside the section. Its buttons appear at its top left.'],
    ['Add a section', 'Click a section and press “+ Add a section here” below it.'],
    ['Add, rename or delete a page', 'Use “+ New page”, or the ⋯ next to a page on the left.'],
    ['Put it on the website', 'Press Publish. Until then only you see your changes, and they are kept on this computer.'],
    ['Made a mistake?', 'Press Undo. For something already published, open History in the ⋯ menu at the top right.']
  ].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))), h('footer', {}, h('button', { cls: 'btn main', autofocus: true, onclick: () => close() }, 'OK'))]);

  /* ---------- start ---------- */
  async function start() {
    UI.setup({ pages: () => slugs().map(s => ({ slug: s, title: s === 'index' ? 'Home' : titleOf(s) })).sort((a, b) => a.slug === 'index' ? -1 : b.slug === 'index' ? 1 : a.title.localeCompare(b.title)), signup: () => { const l = (site().register_button || {}).link || ''; return /^https?:/.test(l) ? l : ''; } });
    const more = h('div', { id: 'menu', hidden: true }, [['History', history], ['Throw away my changes', discard], ['How it works', help], ['Open the website', () => window.open(ROOT, '_blank', 'noopener')], [S.practice ? 'Leave practice mode' : 'Sign out', signOut]].map(([l, f]) => h('button', { onclick: () => { more.hidden = true; f(); } }, l)));
    app.replaceChildren(
      h('header', { id: 'bar' }, h('button', { id: 'burger', title: 'Pages', 'aria-label': 'Show pages', onclick: () => document.body.classList.toggle('drawer') }, '☰ Pages'), h('b', { id: 'title' }), h('span', { id: 'state', role: 'status' }), h('span', { cls: 'grow' }),
        h('button', { id: 'undo', onclick: () => travel(undos, redos) }, 'Undo'), h('button', { id: 'redo', onclick: () => travel(redos, undos) }, 'Redo'),
        h('button', { id: 'size', onclick: () => { S.phone = !S.phone; drawBar(); setTimeout(place, 300); } }), h('button', { id: 'look', onclick: () => { flush(); S.preview = !S.preview; drawBar(); drawPage(); } }),
        h('button', { id: 'publish', cls: 'btn main', onclick: publish }), h('button', { id: 'dots', title: 'More', 'aria-label': 'More', onclick: e => { e.stopPropagation(); more.hidden = !more.hidden; } }, '⋯'), more),
      formatBar(),
      h('div', { id: 'main' }, h('nav', { id: 'side' }, h('button', { cls: 'btn main', onclick: () => { flush(); newPage(); } }, '+ New page'), h('ul', { id: 'pages' }),
        h('div', { id: 'site' }, h('span', { cls: 'cap' }, 'On every page'), h('button', { onclick: () => siteForm.menu() }, 'Menu'), h('button', { onclick: () => siteForm.details() }, 'Contact details & footer'), h('button', { onclick: () => siteForm.announce() }, 'Announcement strip'))),
        h('div', { id: 'shade', onclick: () => document.body.classList.remove('drawer') }),
        h('main', {}, h('iframe', { id: 'canvas', title: 'The page you are editing' }), h('iframe', { id: 'look-frame', title: 'Preview' }))));
    document.addEventListener('click', () => { more.hidden = true; }); document.addEventListener('keydown', keys);
    window.addEventListener('beforeunload', e => { flush(); if (S.practice) return; if (draftTimer || busy) { storeDraft(); e.preventDefault(); } });
    window.addEventListener('pagehide', () => { flush(); if (draftTimer) storeDraft(); });
    last = snap(); drawPages(); drawBar();
    await openCanvas(); win.addEventListener('pointerdown', () => { more.hidden = true; }); drawPage(); drawFormat();
    if (!local.get('ral-seen')) { local.set('ral-seen', '1', true); help(); }
  }
  async function load() {
    const v = await GitHub.version(await GitHub.head()), latest = readVersion(v), draft = await store.get('draft').catch(() => null);
    S.uploads = v.uploads; S.base = latest; S.docs = Object.fromEntries(Object.entries(latest.files).map(([p, f]) => [p, JSON.parse(f.json)]));
    if (!draft) return [];
    S.docs = draft.docs; S.base = draft.base; S.photos = draft.photos || {};
    return catchUp(latest);
  }
  async function enter(clash = []) {
    await start();
    if (clash.length) { await settle(clash); S.slug = page() ? S.slug : 'index'; changed(); }
    else if (!S.practice && changes().length) UI.toast('Welcome back. Your unpublished changes are still here.');
  }

  const KEY_LINK = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent('Reshu Art Lobby website')}&description=${encodeURIComponent('Lets the website editor save changes')}&target_name=${GitHub.OWNER}&expires_in=366&contents=write`;
  function welcome(message) {
    const name = h('input', { autocomplete: 'name', placeholder: 'Your first name' }), key = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Paste your access key' }), keep = h('input', { type: 'checkbox', checked: true });
    name.value = local.get('ral-name');
    const err = h('p', { cls: 'err', role: 'alert' }, message || ''), go = h('button', { cls: 'btn main', type: 'submit' }, 'Start editing');
    const form = h('form', { onsubmit: async e => {
      e.preventDefault(); const k = key.value.trim(); if (!k) { err.textContent = 'Please paste your access key.'; return; }
      go.disabled = true; go.textContent = 'Opening…'; err.textContent = ''; GitHub.use(k);
      try { await GitHub.check(); const clash = await load(); S.name = name.value.trim().replace(/[\r\n]+/g, ' '); local.set('ral-name', S.name, true); local.set('ral-key', k, keep.checked); await enter(clash); }
      catch (x) { go.disabled = false; go.textContent = 'Start editing'; err.textContent = x.message; }
    } }, h('label', { cls: 'field' }, h('span', {}, 'Your name'), name), h('label', { cls: 'field' }, h('span', {}, 'Access key'), key), h('label', { cls: 'check' }, keep, 'Stay signed in on this device (only on your own)'), err, go);
    app.replaceChildren(h('div', { id: 'welcome' }, h('h1', {}, 'Reshu Art Lobby'), h('p', {}, 'Edit the website: click anything on a page to change it.'), form,
      h('button', { cls: 'plain', type: 'button', onclick: practice }, 'Just try it out, without a key'),
      h('details', {}, h('summary', {}, 'I don’t have an access key'), h('p', {}, 'The key is like a house key: whoever has it can change this website. The website’s owner makes it once, and gives each person their own.'),
        h('ol', {}, h('li', {}, 'Open ', h('a', { href: KEY_LINK, target: '_blank', rel: 'noopener noreferrer' }, 'this GitHub page'), ' and sign in as ', h('b', {}, GitHub.OWNER), '. The name, the one-year limit and the permission are already filled in.'), h('li', {}, 'Under “Repository access” choose “Only select repositories”, then pick ', h('b', {}, GitHub.REPO), '.'), h('li', {}, 'Press “Generate token”, copy the key, and paste it above.')))));
  }
  async function practice() {
    try {
      const c = await fetch('content.json', { cache: 'no-store' }).then(r => r.json());
      S.practice = true; S.uploads = c.uploads;
      S.base = readVersion({ commit: '', tree: '', files: Object.fromEntries(Object.entries(c.files).map(([p, text]) => [p, { sha: '', text }])) });
      S.docs = Object.fromEntries(Object.entries(S.base.files).map(([p, f]) => [p, JSON.parse(f.json)]));
      await enter();
    } catch (e) { welcome('Practice mode could not be opened. ' + e.message); }
  }
  (async () => {
    const k = local.get('ral-key');
    if (!k) return welcome();
    app.replaceChildren(h('div', { id: 'welcome' }, h('h1', {}, 'Reshu Art Lobby'), h('p', {}, 'Opening the website…')));
    GitHub.use(k); S.name = local.get('ral-name');
    try { await enter(await load()); } catch (e) { if (e.kind === 'key') local.del('ral-key'); welcome(e.message); }
  })();
})();
