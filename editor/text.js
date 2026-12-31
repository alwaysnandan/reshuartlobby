// Text editing: turns what is on screen into "runs" (pieces of text with their styling), changes them,
// and writes them back as HTML (for the screen) or Markdown (for the content files).
//   run   = { t: text, b: bold, i: italic accent, c: colour, s: size, a: link }
//   block = { type: 'p' | 'h3' | 'ul' | 'ol', align, runs, len }
// Works in the browser; the pure parts are also tested in Node (scripts/test.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Txt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MARKS = ['b', 'i', 'c', 's', 'a'];
  const same = (x, y) => MARKS.every(k => (x[k] || '') === (y[k] || ''));
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const push = (b, run) => {
    if (!run.t) return;
    const last = b.runs[b.runs.length - 1];
    if (last && same(last, run)) last.t += run.t; else b.runs.push({ ...run });
    b.len += run.t.length;
  };
  const block = (type = 'p', align = '') => ({ type, align, runs: [], len: 0 });

  /* ---------- screen -> blocks (and where the selection is) ---------- */
  function parse(el, kind, range) {
    const blocks = [], sel = {};
    let cur = null;
    const start = (type, align) => blocks.push(cur = block(type, align));
    const mark = (node, off, extra = 0) => {
      if (!range) return;
      for (const [k, n, o] of [['s', range.startContainer, range.startOffset], ['e', range.endContainer, range.endOffset]])
        if (n === node && (off === null || o === off) && !sel[k]) sel[k] = cur ? [blocks.length - 1, cur.len + (off === null ? o : extra)] : [blocks.length, 0];
    };
    const alignOf = n => (/ta-(center|right)/.exec(n.className) || [])[1] || '';
    const hasBlocks = n => [...n.children].some(c => /^(P|DIV|H\d|UL|OL|BLOCKQUOTE)$/.test(c.tagName));
    function kids(node, m, ctx) {
      const list = node.childNodes;
      for (let k = 0; k < list.length; k++) { mark(node, k); one(list[k], m, ctx); }
      mark(node, list.length);
    }
    function one(n, m, ctx) {
      if (n.nodeType === 3) {
        if (!cur && !/\S/.test(n.data)) return;
        if (!cur) start('p');
        mark(n, null);
        push(cur, { ...m, t: n.data.replace(/[\n\t\u00a0]/g, ' ').replace(/[\u200b\ufeff]/g, ' ') });
        return;
      }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'BR') { if (!cur) start('p'); push(cur, { ...m, t: '\n' }); return; }
      if (kind === 'rich' && !ctx.li) {
        if (/^H\d$/.test(tag)) { start('h3', alignOf(n)); kids(n, m, ctx); cur = null; return; }
        if (tag === 'UL' || tag === 'OL') { cur = null; kids(n, m, { list: tag.toLowerCase() }); cur = null; return; }
        if (tag === 'LI') { start(ctx.list || 'ul'); kids(n, m, { ...ctx, li: true }); cur = null; return; }
        if (/^(P|DIV|BLOCKQUOTE)$/.test(tag)) {
          if (hasBlocks(n)) { cur = null; kids(n, m, ctx); cur = null; return; }
          start('p', alignOf(n)); kids(n, m, ctx); cur = null; return;
        }
      } else if (kind === 'rich' && (tag === 'UL' || tag === 'OL')) { kids(n, m, { list: tag.toLowerCase() }); return; }
      if (/^(P|DIV|LI|H\d)$/.test(tag) && cur && cur.len) push(cur, { ...m, t: '\n' });
      const cls = n.className || '';
      kids(n, {
        ...m,
        ...(tag === 'B' || tag === 'STRONG' ? { b: 1 } : {}),
        ...(tag === 'I' || tag === 'EM' ? { i: 1 } : {}),
        ...(tag === 'A' && n.getAttribute('href') ? { a: n.getAttribute('href') } : {}),
        ...((/\bc-(\w+)/.exec(cls) || [])[1] ? { c: /\bc-(\w+)/.exec(cls)[1] } : {}),
        ...((/\bs-(\w+)/.exec(cls) || [])[1] ? { s: /\bs-(\w+)/.exec(cls)[1] } : {})
      }, ctx);
    }
    if (kind !== 'rich') start('p');
    kids(el, {}, {});
    if (!blocks.length) blocks.push(block());
    if (range) for (const k of ['s', 'e']) {
      let [b, o] = sel[k] || [0, 0];
      if (b >= blocks.length) { b = blocks.length - 1; o = blocks[b].len; }
      sel[k] = [b, Math.min(o, blocks[b].len)];
    }
    return { blocks, sel };
  }

  /* ---------- blocks -> HTML ---------- */
  function inlineHtml(runs) {
    return runs.map(r => {
      let h = esc(r.t).replace(/\n/g, '<br>');
      if (r.i) h = `<em>${h}</em>`;
      if (r.b) h = `<strong>${h}</strong>`;
      const cls = [r.c && 'c-' + r.c, r.s && 's-' + r.s].filter(Boolean).join(' ');
      if (cls) h = `<span class="${cls}">${h}</span>`;
      return r.a ? `<a href="${esc(r.a)}">${h}</a>` : h;
    }).join('');
  }
  function html(blocks, kind) {
    if (kind !== 'rich') return inlineHtml(blocks[0].runs);
    let out = '', list = '';
    for (const b of blocks) {
      const isList = b.type === 'ul' || b.type === 'ol', want = isList ? b.type : '';
      if (want !== list) { if (list) out += `</${list}>`; if (want) out += `<${want}>`; list = want; }
      const inner = inlineHtml(b.runs) + (b.runs.length && !/\n$/.test(b.runs[b.runs.length - 1].t) ? '' : '<br>');
      const tag = isList ? 'li' : b.type;
      out += `<${tag}${b.align && !isList ? ` class="ta-${b.align}"` : ''}>${inner}</${tag}>`;
    }
    return out + (list ? `</${list}>` : '');
  }

  /* ---------- blocks -> Markdown ---------- */
  const mdEsc = t => t.replace(/\\/g, '\\\\').replace(/[`*\[\]~]/g, '\\$&').replace(/(^|\W)_|_(?=\W|$)/g, m => m.replace('_', '\\_'))
    .replace(/&(?=#?\w+;)/g, '&amp;').replace(/</g, '&lt;');
  const trimRuns = runs => {
    runs = runs.map(r => ({ ...r, t: r.t.replace(/ {2,}/g, ' ') })).filter(r => r.t);
    while (runs.length && !runs[0].t.trim()) runs.shift();
    while (runs.length && !runs[runs.length - 1].t.trim()) runs.pop();
    if (runs.length) { runs[0].t = runs[0].t.replace(/^\s+/, ''); const l = runs[runs.length - 1]; l.t = l.t.replace(/\s+$/, ''); }
    return runs;
  };
  const link = u => u.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
  function inlineMd(runs, br) {
    let out = '';
    const list = trimRuns(runs);
    const edge = c => !c || /[\s.,!?;:()\u2014\u2013-]/.test(c);
    list.forEach((r, k) => {
      const [, pre, core, post] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.t);
      const sp = s => s.replace(/\n/g, br);
      if (!core) { out += sp(r.t); return; }
      const cont = r.a && k && list[k - 1].a === r.a, more = r.a && list[k + 1] && list[k + 1].a === r.a;   // same link, styling changes inside it
      if (r.a && !cont) out += sp(pre) + '[';
      else out += sp(pre);
      const cls = [r.c && 'c-' + r.c, r.s && 's-' + r.s].filter(Boolean).join(' ');
      let t = mdEsc(core).replace(/\n/g, br);
      if (r.b || r.i) {
        const before = cls || (r.a && !cont) ? '' : out.slice(-1), after = cls || r.a && !more ? '' : post[0] || (list[k + 1] ? list[k + 1].t[0] : '');
        const simple = edge(before) && edge(after) && /^[\w$\u00c0-\uffff]/.test(core) && !/<|\\$/.test(t);
        if (simple) t = (r.b ? '**' : '') + (r.i ? '*' : '') + t + (r.i ? '*' : '') + (r.b ? '**' : '');
        else t = (r.b ? '<strong>' : '') + (r.i ? '<em>' : '') + t + (r.i ? '</em>' : '') + (r.b ? '</strong>' : '');
      }
      if (cls) t = `<span class="${cls}">${t}</span>`;
      out += t;
      if (r.a && !more) out += `](${link(r.a)})`;
      out += sp(post);
    });
    return out;
  }
  function markdown(blocks, kind) {
    if (kind === 'plain') return blocks.map(b => b.runs.map(r => r.t).join('')).join(' ').replace(/\s+/g, ' ').trim();
    if (kind === 'inline') return inlineMd(blocks[0].runs, ' ');
    if (kind === 'lines') return inlineMd(blocks[0].runs, '\n');
    let out = '', prev = null, n = 0;
    for (const b of blocks) {
      const runs = trimRuns(b.runs);
      if (!runs.length) continue;
      const isList = b.type === 'ul' || b.type === 'ol';
      n = b.type === 'ol' ? (prev === 'ol' ? n + 1 : 1) : 0;
      let line;
      if (b.align && !isList) line = `<${b.type} class="ta-${b.align}">${inlineHtml(runs)}</${b.type}>`;
      else {
        line = inlineMd(runs, '<br>');
        if (b.type === 'p' || isList) line = line.replace(/^([#>+-])/, '\\$1').replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2');
        line = (b.type === 'h3' ? '### ' : b.type === 'ul' ? '- ' : b.type === 'ol' ? n + '. ' : '') + line;
      }
      out += (prev === null ? '' : isList && prev === b.type ? '\n' : isList && (prev === 'ul' || prev === 'ol') ? '\n\n<!-- -->\n\n' : '\n\n') + line;
      prev = b.type;
    }
    return out;
  }

  /* ---------- changes ---------- */
  // calls fn on every run between two positions, splitting runs at the edges
  function each(blocks, s, e, fn) {
    for (let k = s[0]; k <= e[0]; k++) {
      const b = blocks[k], from = k === s[0] ? s[1] : 0, to = k === e[0] ? e[1] : b.len, out = [];
      let pos = 0;
      for (const r of b.runs) {
        const a = Math.max(from - pos, 0), z = Math.min(to - pos, r.t.length);
        if (a >= z) out.push(r);
        else {
          if (a) out.push({ ...r, t: r.t.slice(0, a) });
          const mid = { ...r, t: r.t.slice(a, z) }; fn(mid); out.push(mid);
          if (z < r.t.length) out.push({ ...r, t: r.t.slice(z) });
        }
        pos += r.t.length;
      }
      b.runs = []; b.len = 0; out.forEach(r => push(b, r));
    }
  }
  const isCaret = (s, e) => s[0] === e[0] && s[1] === e[1];
  function word(b, o) {
    const t = b.runs.map(r => r.t).join(''); let a = o, z = o;
    while (a > 0 && /\S/.test(t[a - 1])) a--;
    while (z < t.length && /\S/.test(t[z])) z++;
    return [a, z];
  }
  // with nothing selected, bold/accent/link act on the word, colour and size on the whole paragraph
  function reach(blocks, s, e, wide) {
    if (!isCaret(s, e)) return [s, e];
    const b = blocks[s[0]], [a, z] = wide ? [0, b.len] : word(b, s[1]);
    return [[s[0], a], [s[0], z]];
  }
  function marks(blocks, s, e) {
    const seen = [];
    if (isCaret(s, e)) { const b = blocks[s[0]]; let pos = 0; for (const r of b.runs) { if (s[1] > pos && s[1] <= pos + r.t.length || (s[1] === 0 && !pos)) seen.push(r); pos += r.t.length; } }
    else each(blocks, s, e, r => seen.push(r));
    const all = k => seen.length && seen.every(r => (r[k] || '') === (seen[0][k] || '')) ? seen[0][k] || '' : '';
    return { b: !!all('b'), i: !!all('i'), c: all('c'), s: all('s'), a: all('a'), type: blocks[s[0]].type, align: blocks[s[0]].align };
  }
  // replaces the selection with plain text; line breaks start new paragraphs where that is possible
  function insert(blocks, s, e, text, kind) {
    const first = blocks[s[0]], last = blocks[e[0]], head = block(first.type, first.align), tail = block(first.type, first.align);
    const copy = (b, from, to, into) => { let p = 0; for (const r of b.runs) { push(into, { ...r, t: r.t.slice(Math.max(from - p, 0), Math.max(to - p, 0)) }); p += r.t.length; } };
    copy(first, 0, s[1], head); copy(last, e[1], last.len, tail);
    const m = head.runs.length ? { ...head.runs[head.runs.length - 1] } : {}; delete m.a;
    const lines = text.replace(/\r/g, '').split(/\n+/).map(l => l.replace(/[\t\u00a0]/g, ' '));
    const list = kind === 'rich' ? lines : [lines.filter(l => l.trim()).join(kind === 'lines' ? '\n' : ' ') || lines.join(' ')];
    push(head, { ...m, t: list[0] });
    const mid = list.slice(1).map(l => { const b = block(first.type, first.align); push(b, { ...m, t: l }); return b; });
    const end = mid.length ? mid[mid.length - 1] : head, at = end.len;
    tail.runs.forEach(r => push(end, r));
    blocks.splice(s[0], e[0] - s[0] + 1, head, ...mid);
    return [s[0] + mid.length, at];
  }

  return { parse, html, markdown, each, reach, marks, insert, isCaret, block };
});
