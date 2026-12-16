// Offline by default. Only an explicit --review without a base queries GitHub.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { projectRoot } = require('./paths.cjs');
const repo = 'cmyk-labs/DayMark';
const github = 'https://github.com/' + repo;
const stable = /^v(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/;

function checkBase(base, tag) {
  assert.ok(stable.test(base), 'Expected a stable previous release tag');
  const before = base.slice(1).split('.').map(Number);
  const after = tag.slice(1).split('.').map(Number);
  const i = before.findIndex((v, n) => v !== after[n]);
  assert.ok(i >= 0 && before[i] < after[i], 'Previous release must precede ' + tag);
}

function checkNotes(body, tag) {
  const text = body.replace(/\r\n/g, '\n').trim();
  assert.deepEqual(text.match(/^## .+$/gm), ['## 简体中文', '## English'], 'Expected Chinese and English sections');
  assert.ok(!/\b(?:TODO|TBD|FIXME)\b|待补充|待填写|待确认|尚未发布|�/i.test(text), 'Unfinished release notes');
  const [zh, en] = text.split('\n## English\n');
  assert.ok(zh && en, 'English must follow Chinese');
  for (const [section, headings] of [
    [zh, ['升级与数据兼容', '验证范围与已知限制']],
    [en, ['Upgrade and compatibility', 'Validation and known limitations']]
  ]) {
    const [intro, ...parts] = section.split(/^### /m);
    const summary = intro.split('\n').find(line => line.includes('DayMark ' + tag));
    assert.ok(summary && (section === zh ? /[\u4e00-\u9fff]/ : /[a-zA-Z]{3,}/).test(summary.replace('DayMark ' + tag, '')),
      'Missing version overview for ' + tag);
    for (const title of headings) {
      assert.ok(parts.some(p => p.startsWith(title + '\n') && p.slice(title.length).split('\n---')[0].trim()), 'Missing content for ' + title);
    }
    for (const file of ['DayMark.html', 'SHA256SUMS.txt']) {
      assert.ok(section.includes('](' + github + '/releases/download/' + tag + '/' + file + ')'), 'Missing versioned link for ' + file);
    }
  }
  const compare = text.match(/\]\(https:\/\/github\.com\/cmyk-labs\/DayMark\/compare\/(v[\d.]+)\.\.\.(v[\d.]+)\)$/);
  assert.ok(compare && compare[2] === tag, 'Missing or mismatched full changelog');
  checkBase(compare[1], tag);
  return compare[1];
}

async function latestRelease() {
  const response = await fetch(github + '/releases/latest', {
    method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15000)
  });
  const location = response.headers.get('location');
  const prefix = github + '/releases/tag/';
  const url = location && new URL(location, github).href;
  assert.ok([301, 302, 303, 307, 308].includes(response.status) && url?.startsWith(prefix),
    'Could not resolve the previous GitHub Release (HTTP ' + response.status + ')');
  return url.slice(prefix.length);
}

function review(base, tag) {
  checkBase(base, tag);
  const git = (...args) => execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' });
  const ref = 'refs/tags/' + base;
  git('merge-base', '--is-ancestor', ref, 'HEAD');
  console.log('Published baseline: ' + base + ' → ' + tag + ' (committed changes through HEAD)');
  console.log(git('log', '--format=%h %s', ref + '..HEAD').trim());
  console.log(git('diff', '--stat', ref, 'HEAD').trim());
}

async function main(args) {
  const reviewing = args[0] === '--review';
  assert.ok(!args.length || (reviewing && args.length <= 2), 'Usage: check-release.cjs [--review [vX.Y.Z]]');
  const read = file => fs.readFileSync(path.join(projectRoot, file), 'utf8');
  const tag = 'v' + JSON.parse(read('package.json')).version;
  assert.ok(stable.test(tag), 'Invalid package version');
  if (process.env.RELEASE_TAG !== undefined) assert.equal(process.env.RELEASE_TAG, tag, 'Git tag and package.json differ');
  const versions = [...read('DayMark.html').matchAll(/<meta\s+name="daymark-version"\s+content="([^"]+)"/g)];
  assert.deepEqual(versions.map(m => m[1]), [tag], 'DayMark.html and package.json differ');
  const file = 'docs/releases/' + tag + '.md';
  const base = reviewing ? (args[1] ?? await latestRelease()) : null;
  if (reviewing) review(base, tag);
  assert.ok(fs.existsSync(path.join(projectRoot, file)), 'Missing release notes: ' + file);
  const previous = checkNotes(read(file), tag);
  if (reviewing) assert.equal(previous, base, 'Changelog must start at the previous published release');
  console.log('Verified ' + file + ' (' + previous + ' → ' + tag + ')');
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
