import { execFileSync } from 'node:child_process';

const repo = 'repos/joddoo-app/joddoo-app.github.io';
const branch = 'download-history';
const file = repo + '/contents/downloads.json';
const identity = { name: 'JodDoo', email: 'rbblackhack0950@users.noreply.github.com' };
function api(path, method = 'GET', data) {
  const args = ['api', path, '-X', method];
  if (data) args.push('--input', '-');
  return JSON.parse(execFileSync('gh', args, {
    input: JSON.stringify(data), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
  }));
}

const refs = api(repo + '/git/matching-refs/heads/' + branch);
const exists = refs.some(r => r.ref === 'refs/heads/' + branch);
const current = exists ? api(file + '?ref=' + branch) : null;
const counts = current ? JSON.parse(Buffer.from(current.content, 'base64').toString()) : { '917655267': 1 };
if (!Number.isSafeInteger(counts['917655267']) || counts['917655267'] < 1) throw Error('Invalid archive');
const before = JSON.stringify(counts);
for (let page = 1; ; page++) {
  const releases = api('repos/joddoo-app/releases/releases?per_page=100&page=' + page);
  for (const release of releases) {
    if (release.draft) continue;
    for (const asset of release.assets) {
      if (!/\.apk$/i.test(asset.name) || asset.created_at < '2026-12-21T20:05:41Z') continue;
      if (!Number.isSafeInteger(asset.id) || !Number.isSafeInteger(asset.download_count)) throw Error('Invalid asset');
      counts[asset.id] = Math.max(counts[asset.id] || 0, asset.download_count);
    }
  }
  if (releases.length < 100) break;
}
if (exists && JSON.stringify(counts) === before) process.exit(0);
const message = 'Archive APK download counts';
const content = JSON.stringify(counts, null, 2) + '\n';
if (exists) {
  api(file, 'PUT', { branch, message, sha: current.sha, content: Buffer.from(content).toString('base64'),
    author: identity, committer: identity });
} else {
  const tree = api(repo + '/git/trees', 'POST', {
    tree: [{ path: 'downloads.json', type: 'blob', mode: '100644', content }]
  });
  const commit = api(repo + '/git/commits', 'POST', {
    tree: tree.sha, parents: [], message, author: identity, committer: identity
  });
  api(repo + '/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha: commit.sha });
}
