// Builds the static site from content/*.yml into dist/, plus the editor into dist/edit/.
// Usage: npm run build
const fs = require('fs'), path = require('path');
const yaml = require('js-yaml');
const { marked } = require('marked');
const { create, esc, href } = require('./render.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const at = (...p) => path.join(ROOT, ...p);
const read = f => yaml.load(fs.readFileSync(at(f), 'utf8')) || {};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const d of ['assets', 'uploads']) if (fs.existsSync(at(d))) fs.cpSync(at(d), path.join(OUT, d), { recursive: true });

const site = read('content/site.yml');
const r = create({ marked, site });
let count = 0;
for (const f of fs.readdirSync(at('content/pages')).filter(f => /\.ya?ml$/.test(f))) {
  const slug = f.replace(/\.ya?ml$/, '');
  fs.writeFileSync(path.join(OUT, slug + '.html'), r.page(slug, read('content/pages/' + f)));
  count++;
}

// addresses of the previous website lead to the matching page (a real page with that name always wins)
const has = f => fs.existsSync(path.join(OUT, f));
for (const [from, target] of Object.entries(read('content/redirects.yml'))) {
  let to = href(target);
  if (has(from + '.html')) continue;
  if (!/^https?:/.test(to) && !has(to)) { console.warn(`Old address "${from}": page "${target}" no longer exists, using the home page`); to = 'index.html'; }
  fs.writeFileSync(path.join(OUT, from + '.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(site.name)}</title><meta http-equiv="refresh" content="0; url=${esc(to)}"><link rel="canonical" href="${esc(to)}"></head><body><p><a href="${esc(to)}">Continue to ${esc(site.name)}</a></p></body></html>\n`);
}
// shown for addresses that don't exist, at any depth, on the studio's own domain and on github.io
fs.writeFileSync(path.join(OUT, '404.html'), r.page('404', {
  title: 'Page not found',
  hero: { crumbs: 'Page not found', title: 'This page has *moved on*', lede: 'The page you are looking for is not here. Try the menu above, or start from the home page.', buttons: [{ label: 'Go to the home page', link: 'index' }, { label: 'Contact us', link: 'contact', style: 'outline' }] }
}).replace('<head>', () => `<head><meta name="robots" content="noindex"><script>document.write('<base href="' + (/github\\.io$/.test(location.hostname) ? '/' + location.pathname.split('/')[1] + '/' : '/') + '">')</script>`));

// the editor, with the same renderer and libraries the build uses
fs.cpSync(at('editor'), path.join(OUT, 'edit'), { recursive: true });
fs.copyFileSync(at('scripts/render.js'), path.join(OUT, 'edit/render.js'));
fs.copyFileSync(at('node_modules/js-yaml/dist/js-yaml.min.js'), path.join(OUT, 'edit/js-yaml.js'));
fs.copyFileSync(at('node_modules/marked/lib/marked.umd.js'), path.join(OUT, 'edit/marked.js'));
// practice mode ("just look around") works on a copy of the content
const files = {}, list = d => fs.readdirSync(at(d)).filter(f => /\.ya?ml$/.test(f)).map(f => d + '/' + f);
for (const f of ['content/site.yml', ...list('content/pages')]) files[f] = fs.readFileSync(at(f), 'utf8');
fs.writeFileSync(path.join(OUT, 'edit/content.json'), JSON.stringify({ files, uploads: fs.readdirSync(at('uploads')).filter(f => !f.startsWith('.')).map(f => 'uploads/' + f) }));
// lets the editor tell when a publish has gone live
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ sha: process.env.GITHUB_SHA || 'local' }));
console.log(`Built ${count} pages into dist/`);
