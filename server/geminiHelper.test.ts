import assert from 'node:assert/strict';
import {
  FREE_TIER_MODELS,
  formatGeminiError,
  GeminiFreeTierClient
} from './geminiHelper';

async function runTests() {
  assert.deepEqual([...FREE_TIER_MODELS], ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);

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

  console.log('geminiHelper tests passed');
}

runTests();
