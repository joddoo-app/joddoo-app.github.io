import { execFileSync } from 'node:child_process';

const repo = 'repos/joddoo-app/joddoo-app.github.io';
const branch = 'download-history';
const identity = { name: 'JodDoo', email: 'rbblackhack0950@users.noreply.github.com' };
function api(path, method = 'GET', data) {
  const args = ['api', path, '-X', method];
  if (data) args.push('--input', '-');
  return JSON.parse(execFileSync('gh', args, {
    input: JSON.stringify(data), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
  }));
}

const parent = api(repo + '/git/ref/heads/' + branch).object.sha;
const tree = api(repo + '/git/trees/' + parent);
function read(name) {
  const entry = tree.tree.find(f => f.path === name);
  if (!entry) return null;
  const file = api(repo + '/git/blobs/' + entry.sha);
  return JSON.parse(Buffer.from(file.content, 'base64').toString());
}
const counts = read('downloads.json');
if (!counts?.['917655267'] || Object.entries(counts).some(([id,n]) =>
    !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(n) || n < 0)) throw Error('Invalid archive');
const before = JSON.stringify(counts);
const previous = read('latest.json');
const source = 'repos/joddoo-app/releases/releases';
if (!api(source + '?per_page=100').some(release => !release.draft && !release.prerelease)) {
  console.log('No public release. Kept the saved counts.');
  process.exit(0);
}
const latest = api(source + '/latest');
const notes = [];
for (let page = 1; ; page++) {
  const releases = api(source + '?per_page=100&page=' + page);
  for (const release of releases) {
    if (release.draft) continue;
    if (!release.prerelease && /^v\d+\.\d+\.\d+$/.test(release.tag_name) && notes.length < 4) {
      notes.push({tag_name: release.tag_name, body: (release.body || '').split(/\r?\n/)
        .filter(line => !/https?:|[a-f0-9]{64}|@/i.test(line)).join('\n').slice(0, 2400)});
    }
    for (const asset of release.assets) {
      if (!/\.apk$/i.test(asset.name) || asset.created_at < '2026-12-21T20:05:41Z') continue;
      if (!Number.isSafeInteger(asset.id) || !Number.isSafeInteger(asset.download_count) || asset.download_count < 0) throw Error('Invalid asset');
      counts[asset.id] = Math.max(counts[asset.id] || 0, asset.download_count);
    }
  }
  if (releases.length < 100) break;
}
const version = latest.tag_name.slice(1);
const asset = latest.assets.find(a => a.name === 'JodDoo-' + version + '.apk');
const expected = 'https://github.com/joddoo-app/releases/releases/download/v' + version + '/JodDoo-' + version + '.apk';
const changes = [];
function update(path, value) {
  changes.push({path, type:'blob', mode:'100644', content: JSON.stringify(value, null, 2) + '\n'});
}
if (JSON.stringify(counts) !== before) update('downloads.json', counts);
const valid = /^v\d+\.\d+\.\d+$/.test(latest.tag_name) && asset?.browser_download_url === expected &&
  asset.state === 'uploaded' && asset.size > 0 && counts[asset.id] != null && Date.parse(latest.published_at) > 0;
if (valid) {
  const downloads = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const snapshot = {version, size: asset.size, published: latest.published_at, downloads, notes};
  console.log(version, downloads);
  if (JSON.stringify(snapshot) !== JSON.stringify(previous)) update('latest.json', snapshot);
}
if (changes.length && !process.argv.includes('--dry-run')) {
  const next = api(repo + '/git/trees', 'POST', {base_tree:tree.sha, tree:changes});
  const commit = api(repo + '/git/commits', 'POST', {
    tree: next.sha, parents: [parent], message: 'Archive APK counts and refresh website release data',
    author: identity, committer: identity
  });
  api(repo + '/git/refs/heads/' + branch, 'PATCH', {sha:commit.sha, force:false});
}
if (!valid) throw Error('Latest APK not ready. Kept the previous website data.');
