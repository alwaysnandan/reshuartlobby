// Checks the text conversion used by the editor: what is typed and styled must come out the same on the website.
// Usage: npm test
const assert = require('assert'), fs = require('fs'), path = require('path');
const { marked } = require('marked'), yaml = require('js-yaml');
const Txt = require('../editor/text.js'), { create } = require('./render.js');
const block = (type, runs, align = '') => ({ type, align, runs, len: runs.reduce((n, r) => n + r.t.length, 0) });
const plain = h => h.replace(/\n*<!--.*?-->\n*/g, '').replace(/\n+(?=<|$)/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<strong><em>(.*?)<\/em><\/strong>/g, '<em><strong>$1</strong></em>');
const same = (blocks, kind) => {
  const m = Txt.markdown(JSON.parse(JSON.stringify(blocks)), kind), shown = kind === 'rich' ? marked.parse(m) : marked.parseInline(m);
  assert.equal(plain(shown), plain(Txt.html(blocks, kind)), 'markdown was: ' + m);
};
const t = (t, m = {}) => ({ t, ...m });
let n = 0; const ok = (b, k = 'inline') => { same(b, k); n++; };

ok([block('p', [t('Art classes for '), t('kids & adults', { i: 1 })])]);
ok([block('p', [t('half'), t('bold', { b: 1 }), t('word')])]);
ok([block('p', [t('a ', { b: 1 }), t('b', { b: 1, i: 1 }), t('c', { i: 1 })])].map(b => (b.runs = [t('a', { b: 1 }), t(' '), t('b', { b: 1, i: 1 }), t('c', { i: 1 })], b)));
ok([block('p', [t('5 * 3 = 15, a_b, _x_, [ok], `code`, <b>, 1 < 2, AT&T &amp; ~~no~~, C:\\dir')])]);
ok([block('p', [t('costs '), t('$25', { b: 1 }), t(' per person')])]);
ok([block('p', [t('costs'), t('$25', { b: 1 }), t('each')])]);
ok([block('p', [t('red', { c: 'rose' }), t(' and '), t('big bold', { s: 'lg', b: 1 }), t('!', { c: 'gold', s: 'sm' })])]);
ok([block('p', [t('see '), t('our page', { a: 'contact.html' }), t(', '), t('or ', { a: 'https://x.com/a%28b%29' }), t('this', { b: 1, a: 'https://x.com/a%28b%29' })])].map(b => (b.runs = b.runs.slice(0, 2), b)));
for (const s of ['# not a heading', '- not a list', '1. not a list', '2026', '3) no', '> no quote', '+1 571 555 0100', '--- line', '***', '| a | b |'])
  ok([block('p', [t(s)])], 'rich');
ok([block('p', [t('one')]), block('h3', [t('A heading')]), block('ul', [t('x')]), block('ul', [t('- y', { b: 1 })]), block('ol', [t('first')]), block('ol', [t('second')]), block('p', [t('after')])], 'rich');
ok([block('p', [t('middle '), t('bold', { b: 1 })], 'center'), block('h3', [t('Right & <ok>')], 'right'), block('p', [t('line one\nline two')])], 'rich');
{ const b = [block('p', [t('hello world')])]; Txt.each(b, [0, 6], [0, 11], r => { r.b = 1; }); assert.equal(Txt.markdown(b, 'inline'), 'hello **world**'); n++; }
{ const b = [block('p', [t('hello world')])]; const c = Txt.insert(b, [0, 5], [0, 6], ' big\n\nwide ', 'rich'); assert.equal(Txt.markdown(b, 'rich'), 'hello big\n\nwide world'); assert.deepEqual(c, [1, 5]); n++; }
{ const b = [block('p', [t('ab')])]; Txt.insert(b, [0, 1], [0, 1], 'x\ny', 'inline'); assert.equal(Txt.markdown(b, 'inline'), 'ax yb'); n++; }

// every page builds, with and without editing hooks, and the published page has none of them
const read = f => yaml.load(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), site = read('content/site.yml');
for (const f of fs.readdirSync(path.join(__dirname, '../content/pages'))) {
  const p = read('content/pages/' + f), out = create({ marked, site }).page(f, p);
  assert.doesNotMatch(out, /data-(t|i|m|s|add|link|empty)=|class="ed-|undefined|\[object/); n++;
  assert.doesNotMatch(create({ marked, site, edit: true }).body(f, p), /undefined|\[object/); n++;
}

// addresses of the previous website lead to pages that exist
const slugs = fs.readdirSync(path.join(__dirname, '../content/pages')).map(f => f.replace('.yml', ''));
for (const [from, to] of Object.entries(read('content/redirects.yml'))) { assert.ok(/^https:/.test(to) || slugs.includes(to), `${from} leads to a missing page: ${to}`); n++; }
console.log(n + ' checks passed');
