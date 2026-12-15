import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { githubApi } from './resolve-rolling-release.mjs';

const complete = a => a.state === 'uploaded' && a.size > 0;

export function stableWheel(release) {
  if (release.draft || release.prerelease ||
      !/^v1\.\d+\.\d+[a-zA-Z]*$/.test(release.tag_name)) return;
  const wheel = release.assets?.find(a => complete(a) &&
    /^1cat_vllm-1\..+-cp312-cp312-linux_x86_64\.whl$/.test(a.name));
  if (wheel) return { ...release, assets: [wheel] };
}

export function v2Package(release) {
  const match = /^onecat-v(2\.\d+\.\d+)-[0-9a-f]{20}$/.exec(release.tag_name);
  if (!match || release.draft || !release.prerelease) return;
  const archive = `onecat-v2-${match[1]}-linux-x86_64-sm70-thin.tar.gz`;
  const assets = release.assets.filter(complete);
  const digest = assets.find(a => a.name === archive)?.digest;
  if (!/^sha256:[0-9a-f]{64}$/.test(digest) ||
      !assets.some(a => a.name === `${archive}.sha256`)) return;
  const source = release.body?.match(
    /^Engine source https:\/\/github\.com\/1CatAI\/1Cat-vLLM\/tree\/([a-f0-9]{40})\s*$/m);
  if (!source) throw new Error(`Missing V2 source SHA in ${release.tag_name}`);
  return { tag: release.tag_name, archive, digest: digest.slice(7),
    source: source[1], version: match[1] };
}

export async function newest(repository, select, api = githubApi) {
  for (let page = 1; ; page++) {
    const batch = await api(`repos/${repository}/releases?per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error(`Cannot list releases for ${repository}`);
    for (const release of batch) {
      const result = select(release);
      if (result) return result;
    }
    if (batch.length < 100) return;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'v1') {
    const stable = await newest('1CatAI/1Cat-vLLM', stableWheel);
    if (!stable) throw new Error('No compatible stable V1 wheel');
    console.log(JSON.stringify(stable));
  } else if (process.argv[2] === 'v2') {
    const result = await newest('DSYZayn/1Cat-vLLM', v2Package);
    if (!result) console.log('No complete OneCat V2 archive yet.');
    for (const [key, value] of Object.entries(result ?? {})) {
      appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
    }
  } else {
    throw new Error('Choose v1 or v2');
  }
}
