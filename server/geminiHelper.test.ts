import assert from 'node:assert/strict';
import {
  compactBlocksForTranslation,
  FREE_TIER_MODELS,
  formatGeminiError,
  GeminiFreeTierClient,
  realignTranslatedBlocks,
  TRANSLATION_MODELS
} from './geminiHelper';
import { stripBracketedChords } from '../src/utils/chordUtils';

async function runTests() {
  assert.deepEqual([...FREE_TIER_MODELS], ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.deepEqual([...TRANSLATION_MODELS], ['gemini-3.5-flash-lite']);

  // 1. Primary model success + cache hit + in-flight dedup
  let callCount = 0;
  const modelsCalled: string[] = [];
  const client = new GeminiFreeTierClient(
    async ({ model }) => {
      callCount++;
      modelsCalled.push(model);
      await new Promise((r) => setTimeout(r, 15));
      return { text: '{"ok":true}' };
    },
    { retryDelayMs: 0 }
  );

  const [r1, r2] = await Promise.all([
    client.generateJsonText({ taskKey: 'translate', prompt: 'Same prompt' }),
    client.generateJsonText({ taskKey: 'translate', prompt: 'Same prompt' })
  ]);
  assert.equal(r1, '{"ok":true}');
  assert.equal(r2, '{"ok":true}');
  assert.equal(callCount, 1);
  assert.deepEqual(modelsCalled, ['gemini-3.5-flash-lite']);

  // Subsequent identical call hits cache
  const r3 = await client.generateJsonText({ taskKey: 'translate', prompt: 'Same prompt' });
  assert.equal(r3, '{"ok":true}');
  assert.equal(callCount, 1);

  // 2. Transient 429 retry then fallback to gemini-4-hydrogen
  const fallbackModels: string[] = [];
  const fallbackClient = new GeminiFreeTierClient(
    async ({ model }) => {
      fallbackModels.push(model);
      if (model === 'gemini-3.5-flash-lite') {
        const err: any = new Error('RESOURCE_EXHAUSTED');
        err.status = 429;
        throw err;
      }
      return { text: '{"fallback":true}' };
    },
    { retryDelayMs: 0 }
  );

  const fallbackRes = await fallbackClient.generateJsonText({
    taskKey: 'changelog',
    prompt: 'Fallback prompt'
  });
  assert.equal(fallbackRes, '{"fallback":true}');
  // 2 attempts on flash-lite (initial + 1 retry) then 1 attempt on gemini-4-hydrogen
  assert.deepEqual(fallbackModels, [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen'
  ]);

  // 3. Error formatting
  const err429 = formatGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(err429.status, 429);
  assert.ok(err429.message.includes('Settings > Secrets'));

  const err403 = formatGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(err403.status, 403);
  assert.ok(err403.message.includes('Settings > Secrets'));

  const depletedMsg =
    'ApiError: {"error":{"code":402,"message":"Your prepayment credits are depleted.","status":"RESOURCE_EXHAUSTED"}}';
  const err402 = formatGeminiError({ message: depletedMsg });
  assert.equal(err402.status, 402);
  assert.ok(err402.message.toLowerCase().includes('crédits'));

  const depletedModels: string[] = [];
  const depletedClient = new GeminiFreeTierClient(
    async ({ model }) => {
      depletedModels.push(model);
      throw new Error(depletedMsg);
    },
    { retryDelayMs: 0 }
  );
  await assert.rejects(
    () =>
      depletedClient.generateJsonText({
        taskKey: 'align-linked-lyrics',
        prompt: 'Align test'
      }),
    /prepayment credits are depleted/
  );
  assert.deepEqual(depletedModels, ['gemini-3.5-flash-lite']);

  // 4. Forced TRANSLATION_MODELS: retries flash-lite once, NEVER falls back to gemini-4-hydrogen
  const forcedModels: string[] = [];
  const noFallbackClient = new GeminiFreeTierClient(
    async ({ model }) => {
      forcedModels.push(model);
      const err: any = new Error('RESOURCE_EXHAUSTED');
      err.status = 429;
      throw err;
    },
    { retryDelayMs: 0 }
  );

  await assert.rejects(
    () =>
      noFallbackClient.generateJsonText({
        taskKey: 'translate-lyrics',
        models: TRANSLATION_MODELS,
        prompt: 'Translate only with flash-lite'
      }),
    /RESOURCE_EXHAUSTED/
  );
  assert.deepEqual(forcedModels, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);

  // 5. Cache key isolates default model list from forced model list
  let isolatedCalls = 0;
  const cacheIsoClient = new GeminiFreeTierClient(
    async () => {
      isolatedCalls++;
      return { text: `{"call":${isolatedCalls}}` };
    },
    { retryDelayMs: 0 }
  );
  await cacheIsoClient.generateJsonText({
    taskKey: 'same-task',
    prompt: 'Same prompt'
  });
  await cacheIsoClient.generateJsonText({
    taskKey: 'same-task',
    models: TRANSLATION_MODELS,
    prompt: 'Same prompt'
  });
  assert.equal(isolatedCalls, 2);

  // 6. Bracketed chord stripping, compaction (skipping chord-only lines/blocks), and realignment
  assert.equal(stripBracketedChords('[G]Chantez  [D/F#]au Seigneur'), 'Chantez au Seigneur');
  assert.equal(stripBracketedChords('  [G] [D] [Em]  '), '');
  assert.equal(stripBracketedChords('A[C]men'), 'Amen');

  const sourceBlocks = [
    { index: 0, sectionTitle: 'Intro [G]', lines: ['[G] [D] [Em] [C]'] },
    {
      index: 1,
      sectionTitle: 'Couplet 1',
      lines: ['[G]Chantez au Seigneur', '[D] [C]', '[Em]Pour toujours']
    }
  ];
  const compacted = compactBlocksForTranslation(sourceBlocks);
  assert.deepEqual(compacted, [
    {
      index: 1,
      sectionTitle: 'Couplet 1',
      lines: ['Chantez au Seigneur', 'Pour toujours'],
      originalLineIndices: [0, 2]
    }
  ]);

  const realigned = realignTranslatedBlocks(sourceBlocks, compacted, [
    {
      index: 1,
      sectionTitle: 'Verse 1',
      lines: ['[G]Sing to the Lord', 'Forever']
    }
  ]);
  assert.deepEqual(realigned, [
    {
      sectionTitle: 'Intro [G]',
      originalLines: ['[G] [D] [Em] [C]'],
      translatedLines: ['']
    },
    {
      sectionTitle: 'Verse 1',
      originalLines: ['[G]Chantez au Seigneur', '[D] [C]', '[Em]Pour toujours'],
      translatedLines: ['Sing to the Lord', '', 'Forever']
    }
  ]);

  console.log('geminiHelper tests passed');
}

runTests();
