// Turns content (site settings + one page) into HTML.
// Shared by the build (Node) and the editor (browser), so the editor shows exactly what gets published.
// With { edit: true } the same markup also carries data-* hooks the editor uses:
//   data-s  section index     data-t  editable text (path)   data-i  list item (path)
//   data-m  picture (path)    data-link  button/link (paths) data-add  "add another" (list path)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RALRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const arr = v => Array.isArray(v) ? v : (v ? [v] : []);
  const isExt = u => /^(https?:|mailto:|tel:)/.test(u || '');
  const clean = u => String(u).trim().replace(/^\/+/, '').replace(/^reshuartlobby\//, '');
  const href = u => {
    u = String(u || '#').trim();
    if (isExt(u) || u.startsWith('#')) return u;
    u = clean(u);
    if (!u) return 'index.html';
    return /\.|\?/.test(u) ? u : u + '.html';            // "classes" -> "classes.html"
  };
  // the studio's own registration app opens in the same tab; other web addresses open a new one
  const ext = u => /^https?:/.test(u || '') && !/brightpanda\.app/.test(u) ? ' target="_blank" rel="noopener"' : '';
  const hasMedia = o => !!(o && (o.image || o.art));
  const hasText = b => !!(b.eyebrow || b.heading || b.body || arr(b.list).length || arr(b.prices).length || arr(b.schedule).length || arr(b.chips).length || b.button_label || b.footnote);
  const hasForm = b => !!(b.form && b.form !== 'none');
  const isPicture = b => !hasText(b) && !hasForm(b) && hasMedia(b);

  function create({ marked, site, edit = false, resolve = x => x }) {
    const md = s => s ? marked.parse(String(s).trim()) : '';
    const mdi = s => s ? marked.parseInline(String(s).trim()) : '';
    const format = (v, k) => k === 'plain' ? esc(v) : k === 'lines' ? mdi(v).replace(/\n/g, '<br>') : k === 'rich' ? md(v) : mdi(v);

    /* ---------- editing hooks (all empty strings on the published site) ---------- */
    const hook = (path, k, ph, v) => edit ? ` data-t="${path}" data-k="${k}" data-ph="${esc(ph)}"${v ? '' : ' data-empty'}` : '';
    const item = path => edit ? ` data-i="${path}"` : '';
    const pic = path => edit ? ` data-m="${path}"` : '';
    const add = (path, label, tag = 'div') => edit ? `<${tag} class="ed-add" data-add="${path}">+ ${label}</${tag}>` : '';
    // an element holding one editable text; left out when empty (the editor keeps a faint placeholder)
    const T = (tag, path, v, { k = 'inline', attr = '', ph = 'Text', nolink = false } = {}) =>
      v || edit ? `<${tag}${attr ? ' ' + attr : ''}${hook(path, k, ph, v)}>${nolink ? format(v, k).replace(/<\/?a\b[^>]*>/g, '') : format(v, k)}</${tag}>` : '';
    // text that sits directly inside its parent
    const X = (path, v, k = 'inline', ph = 'Text') => edit ? `<span${hook(path, k, ph, v)}>${format(v, k)}</span>` : format(v, k);

    /* ---------- pictures: photo if there is one, otherwise the drawn illustration ---------- */
    const media = o => {
      if (o.image) return `<img src="${esc(resolve(clean(o.image)))}" alt="${esc(o.caption || String(o.title || '').replace(/\*/g, ''))}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;${o.image_focus ? `object-position:center ${esc(o.image_focus)}` : ''}">`;
      return `<div data-art="${esc(o.art || 'abstract')}" data-seed="${esc(o.art_seed || 1)}" style="height:100%"></div>`;
    };

    /* ---------- small components ---------- */
    const button = (b, paths, kind, li) => {
      if (!b.label && !edit) return '';
      const style = b.style || kind || 'solid';
      const cls = style === 'link' ? 'link' : style === 'outline' ? 'btn' : 'btn solid';
      return `<a class="${cls}" href="${esc(href(b.link))}"${ext(b.link)}${edit ? ` data-link="${esc(JSON.stringify(paths))}"${li ? ` data-li="${li}"` : ''}` : ''}>${esc(b.label || (edit ? 'Button' : ''))}</a>`;
    };
    const buttons = (list, path, wrapStyle = '') => {
      list = arr(list);
      const h = list.map((b, i) => button(b, { label: `${path}.${i}.label`, link: `${path}.${i}.link`, style: `${path}.${i}.style` }, null, `${path}.${i}`)).filter(Boolean).join(' ');
      return h || edit ? `<div class="cta" style="${wrapStyle}"${edit && !h ? ' data-empty' : ''}>${h}${edit ? `<span class="ed-add ed-inline" data-add="${path}" data-empty>+ Button</span>` : ''}</div>` : '';
    };
    const ownButton = (o, p, kind) => o.button_label ? button({ label: o.button_label, link: o.button_link, style: o.button_style || kind }, { label: p + '.button_label', link: p + '.button_link', style: p + '.button_style' }, kind) : '';

    const list = (v, path, open, close, one, addLabel, addTag) => !arr(v).length ? '' :
      open + arr(v).map((x, i) => one(x, `${path}.${i}`)).join('') + add(path, addLabel, addTag) + close;

    const prices = (v, path) => list(v, path, '<div class="prices rv">', '</div>', (r, p) =>
      `<div class="row"${item(p)}><div>${T('h4', p + '.title', r.title, { ph: 'Name' })}${T('small', p + '.note', r.note, { k: 'lines', ph: 'Details' })}</div>${
        r.link_label ? `<a class="link"${ext(r.link)} href="${esc(href(r.link))}"${edit ? ` data-link="${esc(JSON.stringify({ label: p + '.link_label', link: p + '.link' }))}"` : ''}>${esc(r.link_label)}</a>`
        : r.amount || edit ? `<div class="amt"${edit && !r.amount ? ' data-empty' : ''}>${X(p + '.amount', r.amount, 'plain', '$0')}${T('small', p + '.unit', r.unit, { k: 'plain', ph: '/ week' })}</div>` : ''}</div>`, 'Add a row');
    const facts = (v, path) => list(v, path, '<dl class="facts">', '</dl>', (x, p) =>
      `<div${item(p)}>${T('dt', p + '.label', x.label, { k: 'plain', ph: 'Label' })}${T('dd', p + '.value', x.value, { ph: 'Detail' })}</div>`, 'Add a fact');
    const schedule = (v, path) => list(v, path, '<div class="sched">', '</div>', (x, p) =>
      `<div class="s"${item(p)}>${T('b', p + '.label', x.label, { k: 'plain', ph: 'Place' })}${T('span', p + '.text', x.text, { ph: 'Days and times' })}</div>`, 'Add a line');
    const checklist = (v, path) => list(v, path, '<ul>', '</ul>', (x, p) =>
      `<li${item(p)}>${T('b', p + '.title', x.title, { ph: 'Bold start' })}${x.title || edit ? ' ' : ''}${X(p + '.text', x.text)}</li>`, 'Add a line', 'li');
    const chips = (v, path) => list(v, path, '<div class="chips">', '</div>', (c, p) =>
      `<span class="chip"${item(p)}>${X(p, c, 'plain')}</span>`, 'Add', 'span');

    const eyebrow = (o, p) => T('div', p + '.eyebrow', o.eyebrow, { k: 'plain', attr: 'class="eyebrow"', ph: 'Small heading' });
    const sechead = (s, p) => {
      if (!(s.eyebrow || s.heading || s.intro) && !edit) return '';
      const empty = !(s.eyebrow || s.heading || s.intro);
      return `<div class="sec-head rv${s.align === 'center' ? ' center' : ''}"${edit && empty ? ' data-empty' : ''}>${eyebrow(s, p)}${T('h2', p + '.heading', s.heading, { ph: 'Heading' })}${T('p', p + '.intro', s.intro, { attr: 'class="lede"', ph: 'Short introduction' })}</div>`;
    };
    const open = (s, fallback, extra = '') => {
      const tint = s.tint || fallback || 'none';
      const cls = [tint === 'none' ? '' : tint, s.space === 'small' ? 'sp-sm' : s.space === 'large' ? 'sp-lg' : ''].filter(Boolean).join(' ');
      return `<section${cls ? ` class="${cls}"` : ''}${extra}>`;
    };
    const notice = (text, path) => edit ? `<div class="notice rv"${text ? '' : ' data-empty'}><div${hook(path, 'rich', 'Note', text)}>${md(text)}</div></div>`
      : text ? `<div class="notice rv">${md(text).replace(/^<p>|<\/p>\s*$/g, '')}</div>` : '';

    const forms = {
      contact: () => `<form class="f rv" data-mailto data-to="${esc(site.email)}" data-subject="Enquiry from website"><div class="two"><div><label>Name</label><input name="Name" required></div><div><label>Email</label><input name="Email" type="email" required></div></div><div><label>Message</label><textarea name="Message" rows="5" required></textarea></div><div><button class="btn solid" type="submit">Send message</button></div><div class="ok">Your email app should open with the message ready to send.</div></form>`,
      register: () => `<form class="f rv" data-mailto data-to="${esc(site.email)}" data-subject="Registration request"><div class="two"><div><label>Your name</label><input name="Name" required></div><div><label>Email</label><input name="Email" type="email" required></div></div>
<div class="two"><div><label>Student’s name</label><input name="Student"></div><div><label>Student’s age</label><input name="Age" type="number" min="3"></div></div>
<div class="two"><div><label>Location</label><select name="Location">${arr(site.locations).map(l => `<option>${esc(l.name)}</option>`).join('')}<option>Online</option></select></div><div><label>I would like</label><select name="Interest"><option>Free trial class</option><option>Enrol in a session</option><option>Adult class</option><option>Workshop</option><option>Summer camp</option></select></div></div>
<div><label>Anything we should know?</label><textarea name="Notes" rows="3"></textarea></div><div><button class="btn solid" type="submit">Send request</button></div><div class="ok">Your email app should open with the request ready to send.</div></form>`
    };

    /* ---------- a column ---------- */
    function block(b, p) {
      if (hasForm(b)) {
        const head = (b.eyebrow || b.heading) ? `<div class="sec-head rv" style="margin-bottom:34px">${eyebrow(b, p)}${T('h2', p + '.heading', b.heading, { attr: 'style="font-size:2.4rem"', ph: 'Heading' })}</div>` : '';
        return `<div${item(p)}>${head}${(forms[b.form] || (() => ''))()}</div>`;
      }
      if (isPicture(b)) return `<div class="frame pad${b.shape ? ' ' + esc(b.shape) : ''} rv"${item(p)}${pic(p)}>${media(b)}</div>`;
      const body = edit ? `<div${hook(p + '.body', 'rich', 'Write your text here', b.body)}>${md(b.body)}</div>` : md(b.body);
      const photo = b.image ? `<div class="frame wide" style="margin-bottom:30px"${pic(p)}>${media(b)}</div>` : '';
      const btn = b.button_label ? `<div style="margin-top:30px">${ownButton(b, p, 'solid')}</div>` : '';
      const more = !edit ? '' : `<div class="ed-more" data-empty data-block="${p}"><em>Add here:</em>${[
        ['photo', 'Photo', b.image], ['list', 'Bullet list', arr(b.list).length], ['prices', 'Price list', arr(b.prices).length],
        ['schedule', 'Days &amp; times', arr(b.schedule).length], ['chips', 'Tags', arr(b.chips).length], ['button', 'Button', b.button_label]
      ].filter(x => !x[2]).map(x => `<button type="button" data-piece="${x[0]}">+ ${x[1]}</button>`).join('')}</div>`;
      return `<div class="prose rv"${item(p)}>${photo}${eyebrow(b, p)}${T('h2', p + '.heading', b.heading, { ph: 'Heading' })}${body}${checklist(b.list, p + '.list')}${schedule(b.schedule, p + '.schedule')}${chips(b.chips, p + '.chips')}${prices(b.prices, p + '.prices')}${T('p', p + '.footnote', b.footnote, { attr: 'class="muted" style="margin-top:20px;font-size:.93rem"', ph: 'Small print' })}${btn}${more}</div>`;
    }

    /* ---------- section types ---------- */
    const L = {
      columns(s, p) {
        const bs = arr(s.blocks), cols = bs.map((b, i) => block(b, `${p}.blocks.${i}`)).join('');
        if (bs.length === 1) return `${open(s)}<div class="narrow">${cols}</div></section>`;
        return `${open(s)}<div class="wrap split${bs.some(isPicture) ? '' : ' top'}">${cols}</div></section>`;
      },
      facts: (s, p) => `${open(s, null, s.space ? '' : ' style="padding:60px 0"')}<div class="wrap"><div class="rv">${facts(s.facts, p + '.facts')}</div></div></section>`,
      cards(s, p) {
        const cards = arr(s.cards).map((c, i) => {
          const q = `${p}.cards.${i}`;
          const inner = `${hasMedia(c) ? `<div class="thumb"${pic(q)}>${media(c)}</div>` : ''}<div class="body">${T('div', q + '.kicker', c.kicker, { k: 'plain', attr: 'class="kicker"', ph: 'Small label' })}${T('h3', q + '.title', c.title, { ph: 'Title', nolink: !!c.link })}${T('p', q + '.text', c.text, { ph: 'Description', nolink: !!c.link })}${c.link ? `<div class="more">Discover →</div>` : ''}</div>`;
          return c.link ? `<a class="card rv" href="${esc(href(c.link))}"${ext(c.link)}${item(q)}>${inner}</a>` : `<div class="card rv"${item(q)}>${inner}</div>`;
        }).join('');
        const stats = list(s.stats, p + '.stats', '<div class="stats">', '</div>', (x, q) => `<div${item(q)}>${T('b', q + '.number', x.number, { k: 'plain', ph: '0' })}${T('span', q + '.label', x.label, { k: 'plain', ph: 'Label' })}</div>`, 'Add');
        const more = s.button_label ? `<div style="text-align:center;margin-top:50px">${ownButton(s, p, 'link')}</div>` : '';
        return `${open(s)}<div class="wrap">${sechead(s, p)}<div class="grid ${+s.columns === 4 ? 'g4' : 'g3'}">${cards}${add(p + '.cards', 'Add a card')}</div>${stats}${more}</div></section>`;
      },
      numbers: (s, p) => `${open(s)}<div class="wrap">${sechead(s, p)}<div class="grid g4">${arr(s.numbers).map((x, i) => { const q = `${p}.numbers.${i}`; return `<div class="rv"${item(q)}>${T('div', q + '.number', x.number, { k: 'plain', attr: 'class="num"', ph: '1' })}${T('h3', q + '.title', x.title, { ph: 'Title' })}${T('p', q + '.text', x.text, { attr: 'class="muted"', ph: 'Description' })}</div>`; }).join('')}${add(p + '.numbers', 'Add')}</div></div></section>`,
      features: (s, p) => `${open(s)}<div class="wrap">${sechead(s, p)}<div class="grid g4">${arr(s.features).map((x, i) => { const q = `${p}.features.${i}`; return `<div class="rv"${item(q)}><div class="num" style="font-size:1.8rem">◆</div>${T('h3', q + '.title', x.title, { attr: 'style="font-size:1.45rem"', ph: 'Title' })}${T('p', q + '.text', x.text, { attr: 'class="muted" style="font-size:.95rem"', ph: 'Description' })}</div>`; }).join('')}${add(p + '.features', 'Add')}</div></div></section>`,
      prices: (s, p) => `${open(s)}<div class="narrow">${sechead(s, p)}${prices(s.prices, p + '.prices') || add(p + '.prices', 'Add a row')}${T('p', p + '.footnote', s.footnote, { attr: 'class="muted rv" style="margin-top:24px"', ph: 'Small print' })}${notice(s.notice, p + '.notice')}</div></section>`,
      timeline: (s, p) => `${open(s)}<div class="narrow">${sechead(s, p)}<div class="tl">${arr(s.timeline).map((t, i) => { const q = `${p}.timeline.${i}`; return `<div class="t rv"${item(q)}>${T('small', q + '.date', t.date, { k: 'plain', ph: 'Date' })}${T('h3', q + '.title', t.title, { ph: 'Title' })}${T('p', q + '.text', t.text, { ph: 'Description' })}</div>`; }).join('')}${add(p + '.timeline', 'Add an entry')}</div></div></section>`,
      awards: (s, p) => `${open(s)}<div class="narrow">${sechead(s, p)}${arr(s.awards).map((a, i) => { const q = `${p}.awards.${i}`; return `<div class="award rv"${item(q)}>${T('div', q + '.year', a.year, { k: 'plain', attr: 'class="yr"', ph: 'Year' })}<div>${T('span', q + '.badge', a.badge, { k: 'plain', attr: 'class="medal"', ph: 'Prize' })}${T('h3', q + '.title', a.title, { ph: 'Title' })}${T('p', q + '.text', a.text, { ph: 'Description' })}</div></div>`; }).join('')}${add(p + '.awards', 'Add an achievement')}</div></section>`,
      gallery(s, p) {
        const items = arr(s.gallery);
        const note = T('p', p + '.footnote', s.footnote, { attr: 'class="muted" style="text-align:center;margin-top:40px;font-size:.9rem"', ph: 'Small print' });
        if (edit) return `${open(s)}<div class="wrap">${sechead(s, p)}<div class="ed-gallery">${items.map((g, i) => { const q = `${p}.gallery.${i}`; return `<figure${item(q)}><div class="ed-pic"${pic(q)}>${media(g)}</div><figcaption>${T('b', q + '.title', g.title, { k: 'plain', ph: 'Title' })}${T('small', q + '.category', g.category, { k: 'plain', ph: 'Group, e.g. Acrylic' })}</figcaption></figure>`; }).join('')}<div class="ed-add" data-photos="${p}.gallery">+ Add photos</div></div>${note}</div></section>`;
        const data = items.map(g => [esc(g.title || ''), g.art || 'abstract', esc(g.category || 'Gallery'), g.image ? esc(resolve(clean(g.image))) : '']);
        const cats = ['All', ...new Set(items.map(g => g.category || 'Gallery'))];
        return `${open(s)}<div class="wrap">${sechead(s, p)}<div class="chips" style="justify-content:center;margin:0 0 50px">${cats.map((c, k) => `<button class="chip${k ? '' : ' on'}" data-filter="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="masonry" data-gallery="${esc(JSON.stringify(data))}"></div>${note}</div></section>`;
      },
      quote: (s, p) => `${open(s, 'dark')}<div class="wrap rv"><blockquote>${X(p + '.text', s.text, 'inline', 'Quote')}${T('cite', p + '.cite', s.cite, { k: 'plain', ph: 'Who said it' })}</blockquote></div></section>`,
      cta: (s, p) => `${open(s, 'tint')}<div class="wrap band rv"><div class="ornament" style="margin-bottom:30px"><i></i></div>${T('h2', p + '.heading', s.heading, { ph: 'Heading' })}${T('p', p + '.body', s.body, { attr: 'class="lede"', ph: 'One short sentence' })}${buttons(s.buttons, p + '.buttons', 'justify-content:center')}</div></section>`,
      notice: (s, p) => `${open(s, null, s.space ? '' : ' style="padding:0 0 60px"')}<div class="narrow">${notice(s.text, p + '.text')}</div></section>`,
      marquee(s, p) {
        if (edit) return `<div class="marquee"><div>${arr(s.words).map((x, i) => `<span${item(`${p}.words.${i}`)}>${X(`${p}.words.${i}`, x, 'plain', 'Word')}</span> <i>◆</i> `).join('')}${add(p + '.words', 'Add a word', 'span')}</div></div>`;
        const w = arr(s.words).map(x => `${esc(x)} <i>◆</i> `).join(''); return `<div class="marquee"><div>${w}${w}</div></div>`;
      }
    };

    /* ---------- page header, footer and banner ---------- */
    function header(slug) {
      const on = h => href(h) === slug + '.html' ? ' on' : '';
      const a = site.announcement || {};
      const nav = arr(site.nav).map(n => n.items
        ? `<div class="dd${arr(n.items).some(i => on(i.link)) ? ' on' : ''}"><button>${esc(n.label)}</button><div class="menu">${arr(n.items).map(i => `<a class="${on(i.link).trim()}" href="${esc(href(i.link))}"${ext(i.link)}>${esc(i.label)}</a>`).join('')}</div></div>`
        : `<a class="${on(n.link).trim()}" href="${esc(href(n.link))}"${ext(n.link)}>${esc(n.label)}</a>`).join('');
      const reg = site.register_button || {};
      return `${a.text ? `<div class="announce"${edit ? ' data-site="announce"' : ''}>${esc(a.text)}${a.link_label ? ` <a href="${esc(href(a.link))}">${esc(a.link_label)}</a>` : ''}</div>` : ''}
<header class="site"${edit ? ' data-site="menu"' : ''}><div class="wrap">
<a class="brand" href="index.html">${esc(site.name)}<small>${esc(site.tagline)}</small></a>
<button class="burger" aria-label="Menu" aria-expanded="false"><span></span><span></span></button>
<nav class="main">${nav}${reg.label ? `<a class="btn solid sm" href="${esc(href(reg.link))}">${esc(reg.label)}</a>` : ''}</nav></div></header>`;
    }
    function footer() {
      const cols = arr(site.footer_columns).map(c => `<div><h5>${esc(c.title)}</h5><ul>${arr(c.links).map(l => `<li><a href="${esc(href(l.link))}"${ext(l.link)}>${esc(l.label)}</a></li>`).join('')}</ul></div>`).join('');
      const visit = `<div><h5>Visit</h5><ul>${arr(site.locations).map(l => `<li>${esc(l.address).replace(/\n/g, '<br>')}</li>`).join('')}<li><a href="tel:${esc(site.phone)}">${esc(site.phone_display)}</a></li><li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li></ul></div>`;
      const soc = arr(site.social).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' &nbsp;&middot;&nbsp; ');
      return `<footer class="site"${edit ? ' data-site="details"' : ''}><div class="wrap"><div class="cols"><div><div class="brand">${esc(site.name)}</div><p style="max-width:22em;font-size:.95rem">${mdi(site.footer_text)}</p></div>${cols}${visit}</div><div class="base"><span>${esc(site.copyright)}</span><span>${soc}</span></div></div></footer>`;
    }
    function hero(h) {
      h = h || {};
      const s = edit ? ' data-s="hero"' : '';
      const more = !edit || hasMedia(h) ? '' : `<div class="ed-more" data-empty data-block="hero"><em>Add here:</em><button type="button" data-piece="photo">+ Photo</button></div>`;
      const title = T('h1', 'hero.title', h.title, { ph: 'Page title' }), lede = T('p', 'hero.lede', h.lede, { attr: 'class="lede"', ph: 'One or two sentences about this page' });
      if (h.style === 'home') {
        return `<section class="hero"${s}><div class="wrap">
<div>${eyebrow(h, 'hero')}${title}${lede}${buttons(h.buttons, 'hero.buttons')}</div>
<div class="arch-wrap"><div class="arch"><div class="inner"${pic('hero')}>${media(h)}</div></div>${h.seal_text || edit ? `<div class="seal"${edit && !h.seal_text ? ' data-empty' : ''}><div>${T('b', 'hero.seal_label', h.seal_label, { k: 'plain', ph: 'Label' })}${X('hero.seal_text', h.seal_text, 'plain', 'Badge')}</div></div>` : ''}</div></div></section>`;
      }
      const crumbs = h.crumbs || edit ? ` &nbsp;/&nbsp; ${X('hero.crumbs', h.crumbs, 'plain', 'Where this page sits')}` : '';
      return `<section class="page-hero${hasMedia(h) ? '' : ' solo'}"${s}><div class="wrap"><div>
<div class="crumbs"><a href="index.html">Home</a>${crumbs}</div>${eyebrow(h, 'hero')}${title}${lede}${buttons(h.buttons, 'hero.buttons', 'margin-top:34px')}${more}</div>
${hasMedia(h) ? `<div class="frame pad"${pic('hero')}>${media(h)}</div>` : ''}</div></section>`;
    }

    const sections = p => arr(p.sections).map((s, i) => {
      const h = L[s.layout] ? L[s.layout](s, 'sections.' + i) : `<!-- unknown section type ${esc(s.layout)} -->`;
      return edit ? h.replace(/^<(\w+)/, `<$1 data-s="${i}"`) : h;
    }).join('\n');
    const body = (slug, p) => `${header(slug)}\n${hero(p.hero)}\n${sections(p)}\n${footer()}`;
    const head = (slug, p) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(slug === 'index' ? p.title : `${p.title} — ${site.name}`)}</title><meta name="description" content="${esc(p.description || site.description || '')}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/style.css">`;
    const page = (slug, p) => `<!doctype html>
<html lang="en"><head>${head(slug, p)}</head><body>
${body(slug, p)}
<script src="assets/site.js"></script></body></html>
`;
    return { page, body, head, md, mdi };
  }

  return { create, esc, arr, href, isExt, clean, hasMedia, hasText, isPicture };
});
