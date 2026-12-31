// Reads and saves the website's files. Every publish is one saved version (a commit) that can be brought back later.
const GitHub = (() => {
  const OWNER = 'alwaysnandan', REPO = 'reshuartlobby', BRANCH = 'main';
  const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
  let key = '';
  const seen = new Map();                                // file contents by fingerprint, so nothing is fetched twice

  class Problem extends Error { constructor(kind, message) { super(message); this.kind = kind; } }

  async function call(path, { method = 'GET', body, raw } = {}) {
    let res;
    try {
      res = await fetch(API + path, {
        method, cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: 'Bearer ' + key, 'X-GitHub-Api-Version': '2022-11-28' }
      });
    } catch { throw new Problem('offline', 'There seems to be no internet connection. Your work is saved on this computer. Please try again in a moment.'); }
    if (res.ok) return raw ? res.text() : res.json();
    const info = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Problem('key', 'This access key no longer works. It may have expired or been removed.');
    if (res.status === 429 || res.headers.get('x-ratelimit-remaining') === '0') throw new Problem('busy', 'GitHub asks us to slow down. Please try again in a few minutes.');
    if (res.status === 403 || res.status === 404) throw new Problem('access', 'This access key is not allowed to change the website. The key needs “Contents: Read and write” for the reshuartlobby repository.');
    if (res.status === 409 || res.status === 422) throw new Problem('moved', info.message || 'The website changed in the meantime.');
    throw new Problem('other', `GitHub could not finish that (${res.status}). Your work is saved on this computer. Please try again in a moment.`);
  }

  const head = async () => (await call(`/git/ref/heads/${BRANCH}`)).object.sha;
  const blob = async sha => { if (!seen.has(sha)) seen.set(sha, await call(`/git/blobs/${sha}`, { raw: true })); return seen.get(sha); };

  // all editable files of one saved version
  async function version(commit) {
    const c = await call(`/git/commits/${commit}`);
    const t = await call(`/git/trees/${c.tree.sha}?recursive=1`);
    const blobs = t.tree.filter(x => x.type === 'blob');
    const text = blobs.filter(x => /^content\/(site|pages\/[^/]+)\.ya?ml$/.test(x.path));
    const files = {};
    await Promise.all(text.map(async x => { files[x.path] = { sha: x.sha, text: await blob(x.sha) }; }));
    return { commit, tree: c.tree.sha, files, uploads: blobs.filter(x => /^uploads\/[^.]/.test(x.path)).map(x => x.path) };
  }

  // changes: { path: text | null (delete) }, photos: { path: base64 }
  async function publish(base, changes, photos, message) {
    const tree = Object.entries(changes).map(([path, text]) => ({ path, mode: '100644', type: 'blob', ...(text === null ? { sha: null } : { content: text }) }));
    for (const [path, content] of Object.entries(photos)) tree.push({ path, mode: '100644', type: 'blob', sha: (await call('/git/blobs', { method: 'POST', body: { content, encoding: 'base64' } })).sha });
    const t = await call('/git/trees', { method: 'POST', body: { base_tree: base.tree, tree } });
    const c = await call('/git/commits', { method: 'POST', body: { message, tree: t.sha, parents: [base.commit] } });
    await call(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: { sha: c.sha, force: false } });
    return c.sha;
  }

  return {
    OWNER, REPO, Problem, head, version, publish,
    use: k => { key = k; },
    // saves an unused scrap of text: harmless, and proves the key can write before any work is done
    check: () => call('/git/blobs', { method: 'POST', body: { content: '', encoding: 'utf-8' } }),
    history: async () => (await call(`/commits?sha=${BRANCH}&path=content&per_page=40`)).map(c => ({ sha: c.sha, when: new Date(c.commit.committer.date), what: c.commit.message })),
    // did building the site fail? (null when unknown)
    failed: async sha => { try { const r = (await call(`/actions/runs?head_sha=${sha}`)).workflow_runs[0]; return r && r.status === 'completed' && r.conclusion === 'failure' ? r.html_url : null; } catch { return null; } }
  };
})();
