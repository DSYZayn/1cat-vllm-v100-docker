import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newest, stableWheel, v2Package } from '../.github/scripts/select-engine.mjs';

const uploaded = name => ({
  name, size: 100, state: 'uploaded', digest: `sha256:${'b'.repeat(64)}`,
});
const wheel = uploaded('1cat_vllm-1.6.1+cu128-cp312-cp312-linux_x86_64.whl');
const archive = 'onecat-v2-2.3.0-linux-x86_64-sm70-thin.tar.gz';
const source = 'a'.repeat(40);
const fixture = {
  tag_name: `onecat-v2.3.0-${'1'.repeat(20)}`,
  prerelease: true,
  body: `Engine source https://github.com/1CatAI/1Cat-vLLM/tree/${source}\n\nOther notes.`,
  assets: [uploaded(archive), uploaded(`${archive}.sha256`)],
};

test('future V2 stable releases and partial V1 uploads do not hide the last stable wheel', async () => {
  const pages = [
    Array(100).fill({ tag_name: 'v2.3.0', assets: [wheel] }),
    [fixture, { tag_name: 'v1.6.2', assets: [{ ...wheel, size: 0 }] },
      { tag_name: 'v1.6.1', assets: [wheel] }],
  ];
  const release = await newest('test/source', stableWheel, async () => pages.shift());
  assert.equal(release.tag_name, 'v1.6.1');
});

test('only published V2 pairs with an archive digest and source revision qualify', () => {
  assert.equal(v2Package(fixture).source, source);
  assert.equal(v2Package(fixture).digest, 'b'.repeat(64));
  for (const change of [
    { draft: true }, { prerelease: false }, { assets: [uploaded(archive)] },
    { assets: [{ ...uploaded(archive), digest: null }, uploaded(`${archive}.sha256`)] },
    { tag_name: 'v1.6.1-native-rolling-20261215' },
  ]) assert.equal(v2Package({ ...fixture, ...change }), undefined);
  assert.throws(() => v2Package({ ...fixture, body: '' }), /source SHA/);
});
