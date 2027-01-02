import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

import { stripBracketedChords } from '../src/utils/chordUtils';

export const FREE_TIER_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
export const TRANSLATION_MODELS = ['gemini-3.5-flash-lite'] as const;

const CACHE_MAX_ENTRIES = 200;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const TRANSIENT_RETRY_DELAY_MS = 900;

interface CacheEntry {
  text: string;
  expiresAt: number;
}

export interface GeminiJsonRequest {
  taskKey: string;
  prompt: string;
  systemInstruction?: string;
  responseSchema?: any;
  bypassCache?: boolean;
  models?: readonly string[];
}

export interface FormattedGeminiError {
  status: number;
  message: string;
}

export interface GeminiGenerateFn {
  (params: { model: string; contents: string; config: any }): Promise<{ text?: string }>;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const extractStatusCode = (err: any): number => {
  const candidates = [err?.status, err?.code, err?.cause?.status];
  for (const val of candidates) {
    if (typeof val === 'number' && val >= 400 && val < 600) return val;
  }
  const msg = String(err?.message || '').toUpperCase();
  // Check 402 before RESOURCE_EXHAUSTED since depleted-credit errors carry status RESOURCE_EXHAUSTED.
  if (msg.includes('PREPAYMENT') || msg.includes('CREDITS ARE DEPLETED') || msg.includes('"CODE":402') || msg.includes('402')) return 402;
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('QUOTA')) return 429;
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) return 403;
  if (msg.includes('API_KEY_INVALID') || msg.includes('INVALID_ARGUMENT') || msg.includes('400')) return 400;
  if (msg.includes('NOT_FOUND') || msg.includes('404')) return 404;
  if (msg.includes('UNAVAILABLE') || msg.includes('503')) return 503;
  return 500;
};

export const formatGeminiError = (err: any): FormattedGeminiError => {
  const status = extractStatusCode(err);
  const rawMsg = String(err?.message || '');
  const upper = rawMsg.toUpperCase();

  if (status === 402 || upper.includes('PREPAYMENT') || upper.includes('CREDITS ARE DEPLETED')) {
    return {
      status: 402,
      message:
        'Crédits IA Gemini épuisés sur le projet API. Rechargez les crédits ou changez de clé API dans Google AI Studio.'
    };
  }

  if (status === 403 || status === 400 || upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED')) {
    return {
      status,
      message:
        'Clé API Gemini invalide ou refusée. Vérifiez la clé sélectionnée dans Settings > Secrets (projet Free Tier dans Google AI Studio).'
    };
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      message:
        'Quota gratuit Gemini temporairement atteint (limite par minute ou par jour). Réessayez dans quelques instants, ou vérifiez votre clé dans Settings > Secrets.'
    };
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Modèle Gemini indisponible pour cette clé API.'
    };
  }

  if (status === 503 || upper.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'Service Gemini temporairement saturé. Réessayez dans un instant.'
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMsg || 'Échec de l’appel IA Gemini.'
  };
};

const isTransientStatus = (status: number): boolean => status === 429 || status === 503;

export class GeminiFreeTierClient {
  private cache = new Map<string, CacheEntry>();
  private inFlight = new Map<string, Promise<string>>();
  private readonly generateFn: GeminiGenerateFn;
  private readonly retryDelayMs: number;

  constructor(
    generateFn: GeminiGenerateFn,
    options?: { retryDelayMs?: number }
  ) {
    this.generateFn = generateFn;
    this.retryDelayMs = options?.retryDelayMs ?? TRANSIENT_RETRY_DELAY_MS;
  }

  private getModels(req: GeminiJsonRequest): readonly string[] {
    return req.models && req.models.length > 0 ? req.models : FREE_TIER_MODELS;
  }

  private buildCacheKey(req: GeminiJsonRequest): string {
    const hash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          taskKey: req.taskKey,
          models: this.getModels(req),
          prompt: req.prompt,
          systemInstruction: req.systemInstruction || '',
          responseSchema: req.responseSchema || null
        })
      )
      .digest('hex');
    return `${req.taskKey}:${hash}`;
  }

  private getCached(key: string): string | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.text;
  }

  private setCached(key: string, text: string): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    while (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      text,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
  }

  async generateJsonText(req: GeminiJsonRequest): Promise<string> {
    const key = this.buildCacheKey(req);

    if (!req.bypassCache) {
      const cached = this.getCached(key);
      if (cached) return cached;

      const existingPromise = this.inFlight.get(key);
      if (existingPromise) return existingPromise;
    }

    const work = this.executeWithFallback(req).then((text) => {
      if (!req.bypassCache && text) {
        this.setCached(key, text);
      }
      return text;
    });

    if (!req.bypassCache) {
      this.inFlight.set(key, work);
    }

    try {
      return await work;
    } finally {
      if (!req.bypassCache) {
        this.inFlight.delete(key);
      }
    }
  }

  private async executeWithFallback(req: GeminiJsonRequest): Promise<string> {
    let lastErr: any = null;

    for (const modelName of this.getModels(req)) {
      const config: any = {
        responseMimeType: 'application/json'
      };
      if (req.systemInstruction) {
        config.systemInstruction = req.systemInstruction;
      }
      if (req.responseSchema) {
        config.responseSchema = req.responseSchema;
      }
      if (modelName === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const maxAttempts = 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const response = await this.generateFn({
            model: modelName,
            contents: req.prompt,
            config
          });
          const text = (response?.text || '').trim();
          if (text) return text;
          throw new Error('Réponse vide du modèle Gemini.');
        } catch (err: any) {
          lastErr = err;
          const status = extractStatusCode(err);
          // Do not retry or switch models on invalid API key / billing / auth failure
          if (status === 400 || status === 402 || status === 403) {
            throw err;
          }
          if (attempt === 0 && isTransientStatus(status)) {
            if (this.retryDelayMs > 0) {
              await delay(this.retryDelayMs);
            }
            continue;
          }
          break;
        }
      }
    }

    throw lastErr || new Error('Échec de la génération IA Gemini.');
  }
}

export const createGeminiFreeTierClient = (ai: GoogleGenAI): GeminiFreeTierClient =>
  new GeminiFreeTierClient((params) => ai.models.generateContent(params));

export interface TranslationSourceBlock {
  index: number;
  sectionTitle: string;
  lines: string[];
}

export interface CompactTranslationBlock {
  index: number;
  sectionTitle: string;
  lines: string[];
  originalLineIndices: number[];
}

export function compactBlocksForTranslation(
  blocks: TranslationSourceBlock[]
): CompactTranslationBlock[] {
  const compacted: CompactTranslationBlock[] = [];

  for (const block of blocks) {
    const lines: string[] = [];
    const originalLineIndices: number[] = [];

    block.lines.forEach((rawLine, lineIdx) => {
      const cleanLine = stripBracketedChords(rawLine);
      if (cleanLine) {
        lines.push(cleanLine);
        originalLineIndices.push(lineIdx);
      }
    });

    if (lines.length > 0) {
      compacted.push({
        index: block.index,
        sectionTitle: stripBracketedChords(block.sectionTitle) || block.sectionTitle,
        lines,
        originalLineIndices
      });
    }
  }

  return compacted;
}

export function realignTranslatedBlocks(
  originalBlocks: TranslationSourceBlock[],
  compactedBlocks: CompactTranslationBlock[],
  modelBlocks: unknown
): Array<{ sectionTitle: string; originalLines: string[]; translatedLines: string[] }> {
  const parsedBlocks = Array.isArray(modelBlocks) ? modelBlocks : [];
  const compactPositionByIndex = new Map<number, number>();
  compactedBlocks.forEach((block, pos) => compactPositionByIndex.set(block.index, pos));

  return originalBlocks.map((orig) => {
    const alignedLines = orig.lines.map(() => '');
    const compactPos = compactPositionByIndex.get(orig.index);
    if (compactPos === undefined) {
      return {
        sectionTitle: orig.sectionTitle,
        originalLines: orig.lines,
        translatedLines: alignedLines
      };
    }

    const compactBlock = compactedBlocks[compactPos];
    const candidate =
      (parsedBlocks.find((b: any) => b?.index === orig.index) || parsedBlocks[compactPos] || {}) as {
        sectionTitle?: unknown;
        lines?: unknown;
      };
    const rawLines = Array.isArray(candidate.lines)
      ? candidate.lines.map((l) => stripBracketedChords(String(l ?? '')))
      : [];

    compactBlock.originalLineIndices.forEach((origLineIdx, compactLineIdx) => {
      alignedLines[origLineIdx] = rawLines[compactLineIdx] ?? '';
    });

    return {
      sectionTitle: String(candidate.sectionTitle || orig.sectionTitle),
      originalLines: orig.lines,
      translatedLines: alignedLines
    };
  });
}
