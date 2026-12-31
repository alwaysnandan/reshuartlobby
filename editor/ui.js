// Small building blocks for the editor's own screens: elements, pop-up forms, messages.
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return el;
};
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const slugify = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

const UI = (() => {
  let toastTimer;
  function toast(text, bad) {
    let t = document.getElementById('toast') || document.body.appendChild(h('div', { id: 'toast', role: 'status' }));
    t.textContent = text; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, bad ? 9000 : 4500);
  }

  // A pop-up window. build(close) returns its content; resolves with whatever close() is given (null when dismissed).
  function dialog(title, build, { wide } = {}) {
    return new Promise(resolve => {
      const d = h('dialog', { cls: wide ? 'wide' : '' });
      const close = v => { d.close(); d.remove(); resolve(v === undefined ? null : v); };
      d.addEventListener('cancel', e => { e.preventDefault(); close(null); });
      d.append(h('header', {}, h('h2', {}, title), h('button', { cls: 'x', type: 'button', 'aria-label': 'Close', onclick: () => close(null) }, '×')), ...[build(close)].flat());
      document.body.append(d); d.showModal();
      const first = d.querySelector('[autofocus],.body input:not([type=radio]),.body textarea'); if (first) first.focus();
    });
  }
  const ask = (title, text, yes = 'OK', { danger, no = 'Cancel' } = {}) => dialog(title, close => [
    h('div', { cls: 'body' }, [].concat(text).map(t => typeof t === 'string' ? h('p', {}, t) : t)),
    h('footer', {}, no && h('button', { cls: 'btn', onclick: () => close(false) }, no), h('button', { cls: 'btn ' + (danger ? 'danger' : 'main'), autofocus: true, onclick: () => close(true) }, yes))]);

  /* ---------- where a link goes ---------- */
  let pages = () => [], signup = () => '';
  const splitDest = v => {
    v = String(v || '').trim();
    if (!v) return ['', ''];
    if (v === signup()) return ['signup', ''];
    if (/^mailto:/.test(v)) return ['email', v.slice(7)];
    if (/^tel:/.test(v)) return ['phone', v.slice(4)];
    if (/^https?:/.test(v)) return ['web', v];
    const s = RALRender.href(v).replace(/\.html$/, '');
    return pages().some(p => p.slug === s) ? ['page:' + s, ''] : ['web', v];
  };
  const joinDest = (kind, x) => {
    x = x.trim();
    if (kind.startsWith('page:')) return kind.slice(5);
    if (kind === 'signup') return signup();
    if (!x) return '';
    if (kind === 'email') return 'mailto:' + x.replace(/^mailto:/i, '');
    if (kind === 'phone') return 'tel:' + x.replace(/[^\d+]/g, '');
    if (kind === 'web') return /^https?:\/\//i.test(x) ? x : 'https://' + x.replace(/^\/+/, '');
    return '';
  };
  function dest(value, onchange, { none } = {}) {
    let [kind, extra] = splitDest(value);
    const box = h('div', { cls: 'dest' });
    const input = h('input', { value: extra });
    input.value = extra;
    const sel = h('select', {},
      none && h('option', { value: '' }, none), !none && !kind && h('option', { value: '' }, 'Choose…'),
      signup() && h('option', { value: 'signup' }, 'Registration site (sign up & pay)'),
      h('optgroup', { label: 'A page on this website' }, pages().map(p => h('option', { value: 'page:' + p.slug }, p.title))),
      h('optgroup', { label: 'Somewhere else' }, h('option', { value: 'web' }, 'Another website…'), h('option', { value: 'email' }, 'Write an email to…'), h('option', { value: 'phone' }, 'Call a phone number…')));
    sel.value = kind;
    const show = () => {
      const p = { web: 'https://www.example.com', email: 'name@example.com', phone: '(571) 555-0100' }[sel.value];
      input.hidden = !p; input.placeholder = p || '';
    };
    const upd = () => onchange(joinDest(sel.value, input.value));
    sel.onchange = () => { input.value = ''; show(); upd(); if (!input.hidden) input.focus(); };
    input.oninput = upd; show();
    box.append(sel, input);
    return box;
  }

  /* ---------- forms made from a list of fields ---------- */
  function fields(box, defs, obj, redraw) {
    for (const f of defs) {
      if (f.show && !f.show(obj)) continue;
      const set = v => { if (v === '' || v === undefined) delete obj[f.k]; else obj[f.k] = v; };
      if (f.type === 'note') { box.append(h('p', { cls: 'hint' }, f.label)); continue; }
      if (f.type === 'title') { box.append(h('h3', {}, f.label)); continue; }
      if (f.type === 'list') { box.append(list(f, obj, redraw)); continue; }
      let input;
      if (f.type === 'area') { input = h('textarea', { rows: String(f.rows || 3), placeholder: f.ph }); input.value = obj[f.k] ?? ''; input.oninput = () => set(input.value); }
      else if (f.type === 'choice') input = h('div', { cls: 'choice' }, f.options.map(([v, label, swatch]) => h('button', { type: 'button', cls: String(obj[f.k] ?? f.options[0][0]) === String(v) ? 'on' : '', onclick: e => { obj[f.k] = v; for (const b of e.currentTarget.parentNode.children) b.classList.toggle('on', b === e.currentTarget); if (f.redraw) redraw(); } }, swatch && h('i', { style: 'background:' + swatch }), label)));
      else if (f.type === 'select') { input = h('select', {}, f.options.map(([v, l]) => h('option', { value: v }, l))); input.value = obj[f.k] ?? f.options[0][0]; input.onchange = () => { obj[f.k] = input.value; if (f.redraw) redraw(); }; }
      else if (f.type === 'dest') input = dest(obj[f.k], set, f);
      else { input = h('input', { type: f.type || 'text', placeholder: f.ph }); input.value = obj[f.k] ?? ''; input.oninput = () => { set(input.value); if (f.oninput) f.oninput(obj, box); }; input.dataset.k = f.k; }
      if (f.autofocus) input.setAttribute('autofocus', '');
      box.append(h(f.type === 'choice' ? 'div' : 'label', { cls: 'field' }, h('span', {}, f.label), input, f.hint && h('small', {}, f.hint)));
    }
  }
  function list(f, obj, redraw) {
    const items = obj[f.k] = Array.isArray(obj[f.k]) ? obj[f.k] : [];
    const move = (i, d) => { const [x] = items.splice(i, 1); items.splice(i + d, 0, x); redraw(); };
    return h('div', { cls: 'list' }, f.label && h('span', { cls: 'cap' }, f.label),
      items.map((x, i) => {
        const body = h('div', { cls: 'in' }); fields(body, typeof f.of === 'function' ? f.of(x) : f.of, x, redraw);
        return h('div', { cls: 'li' }, body, h('div', { cls: 'tools' },
          h('button', { type: 'button', title: 'Move up', 'aria-label': 'Move up', disabled: !i, onclick: () => move(i, -1) }, '↑'),
          h('button', { type: 'button', title: 'Move down', 'aria-label': 'Move down', disabled: i === items.length - 1, onclick: () => move(i, 1) }, '↓'),
          h('button', { type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: () => { items.splice(i, 1); redraw(); } }, '×')));
      }),
      h('div', { cls: 'adds' }, f.add.map(a => h('button', { type: 'button', cls: 'add', onclick: () => { items.push(clone(a.value)); redraw(); } }, '+ ' + a.label))));
  }
  // resolves with the changed copy, null when cancelled, or 'remove' when the red button was used
  const form = (title, defs, value, { ok = 'Done', remove, check, wide } = {}) => dialog(title, close => {
    const obj = clone(value), body = h('div', { cls: 'body' }), err = h('p', { cls: 'err', role: 'alert' });
    const draw = () => { const y = body.scrollTop; body.replaceChildren(); fields(body, defs, obj, draw); body.scrollTop = y; };
    draw();
    const done = () => { const e = check && check(obj); if (e) { err.textContent = e; return; } close(obj); };
    body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); done(); } });
    return [body, err, h('footer', {}, remove && h('button', { cls: 'btn danger left', onclick: () => close('remove') }, remove), h('button', { cls: 'btn', onclick: () => close(null) }, 'Cancel'), h('button', { cls: 'btn main', onclick: done }, ok))];
  }, { wide });

  return { toast, dialog, ask, form, setup: o => { pages = o.pages; signup = o.signup; } };
})();
