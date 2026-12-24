import crypto from 'crypto';

export const GROUP_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const MEDIA_ID_PATTERN = /^(?:[a-f0-9]{32}|drv-[a-zA-Z0-9_-]{5,128}-[a-f0-9]{16})$/;

export function isValidGroupId(value: unknown): value is string {
  return typeof value === 'string' && GROUP_ID_PATTERN.test(value);
}

export function isValidMediaId(value: unknown): value is string {
  return typeof value === 'string' && MEDIA_ID_PATTERN.test(value);
}

export function generateMediaId(driveFileId?: string): string {
  if (driveFileId) {
    return `drv-${driveFileId}-${crypto.randomBytes(8).toString('hex')}`;
  }
  return crypto.randomBytes(16).toString('hex');
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
}

export interface RateLimiterOptions {
  maxRequests: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;
  private opsSincePrune = 0;

  constructor(options: RateLimiterOptions) {
    this.maxRequests = options.maxRequests;
    this.windowMs = options.windowMs;
    this.maxKeys = options.maxKeys ?? 5000;
    this.now = options.now ?? (() => Date.now());
  }

  private prune(currentTime: number): void {
    const cutoff = currentTime - this.windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }

  check(key: string): RateLimitResult {
    const currentTime = this.now();
    const cutoff = currentTime - this.windowMs;

    this.opsSincePrune += 1;
    if (this.opsSincePrune >= 200 || this.buckets.size > this.maxKeys) {
      this.prune(currentTime);
      this.opsSincePrune = 0;
    }

    const existing = this.buckets.get(key) ?? [];
    const fresh = existing.filter((t) => t > cutoff);

    if (fresh.length >= this.maxRequests) {
      const oldest = fresh[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - currentTime);
      this.buckets.set(key, fresh);
      return {
        allowed: false,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
        remaining: 0,
      };
    }

    if (!this.buckets.has(key) && this.buckets.size >= this.maxKeys) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey !== undefined) {
        this.buckets.delete(firstKey);
      }
    }

    fresh.push(currentTime);
    this.buckets.set(key, fresh);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxRequests - fresh.length),
    };
  }
}

export interface StoredPresentationState {
  state: Record<string, unknown>;
  updatedAt: number;
  lastAccessedAt: number;
}

export interface PresentationStateStoreOptions {
  maxGroups?: number;
  ttlMs?: number;
  maxSerializedBytes?: number;
  now?: () => number;
}

export class PresentationStateStore {
  private readonly store = new Map<string, StoredPresentationState>();
  private readonly maxGroups: number;
  private readonly ttlMs: number;
  private readonly maxSerializedBytes: number;
  private readonly now: () => number;

  constructor(options: PresentationStateStoreOptions = {}) {
    this.maxGroups = options.maxGroups ?? 100;
    this.ttlMs = options.ttlMs ?? 6 * 60 * 60 * 1000;
    this.maxSerializedBytes = options.maxSerializedBytes ?? 512 * 1024;
    this.now = options.now ?? (() => Date.now());
  }

  private purgeExpired(currentTime: number): void {
    for (const [groupId, entry] of this.store.entries()) {
      if (currentTime - entry.lastAccessedAt > this.ttlMs) {
        this.store.delete(groupId);
      }
    }
  }

  set(groupId: string, state: unknown): { ok: true; state: Record<string, unknown> } | { ok: false; reason: 'invalid_group' | 'invalid_state' | 'payload_too_large' } {
    if (!isValidGroupId(groupId)) {
      return { ok: false, reason: 'invalid_group' };
    }
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      return { ok: false, reason: 'invalid_state' };
    }

    const currentTime = this.now();
    this.purgeExpired(currentTime);

    const record = { ...(state as Record<string, unknown>), groupId, updatedAt: currentTime };
    let serializedBytes = 0;
    try {
      serializedBytes = Buffer.byteLength(JSON.stringify(record), 'utf8');
    } catch {
      return { ok: false, reason: 'invalid_state' };
    }
    if (serializedBytes > this.maxSerializedBytes) {
      return { ok: false, reason: 'payload_too_large' };
    }

    if (this.store.has(groupId)) {
      this.store.delete(groupId);
    } else if (this.store.size >= this.maxGroups) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(groupId, { state: record, updatedAt: currentTime, lastAccessedAt: currentTime });
    return { ok: true, state: record };
  }

  get(groupId: string): Record<string, unknown> | null {
    if (!isValidGroupId(groupId)) return null;
    const currentTime = this.now();
    const entry = this.store.get(groupId);
    if (!entry) return null;
    if (currentTime - entry.lastAccessedAt > this.ttlMs) {
      this.store.delete(groupId);
      return null;
    }
    entry.lastAccessedAt = currentTime;
    return entry.state;
  }

  size(): number {
    this.purgeExpired(this.now());
    return this.store.size;
  }
}

export interface LyricBlockInput {
  index: number;
  sectionTitle: string;
  lines: string[];
}

export function sanitizeLyricBlocks(
  rawBlocks: unknown,
  limits = { maxBlocks: 40, maxLinesPerBlock: 120, maxLineLength: 500, maxSectionTitleLength: 100, maxTotalChars: 16000 }
): { ok: true; blocks: LyricBlockInput[] } | { ok: false; error: string } {
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
    return { ok: false, error: 'Aucune parole à traiter.' };
  }
  if (rawBlocks.length > limits.maxBlocks) {
    return { ok: false, error: `Trop de sections (maximum ${limits.maxBlocks}).` };
  }

  let totalChars = 0;
  const blocks: LyricBlockInput[] = [];

  for (let idx = 0; idx < rawBlocks.length; idx++) {
    const raw = rawBlocks[idx] as { sectionTitle?: unknown; lines?: unknown };
    const sectionTitle = String(raw?.sectionTitle ?? 'Paroles').slice(0, limits.maxSectionTitleLength);
    const rawLines = Array.isArray(raw?.lines) ? raw.lines : [];
    if (rawLines.length > limits.maxLinesPerBlock) {
      return { ok: false, error: `Trop de lignes dans une section (maximum ${limits.maxLinesPerBlock}).` };
    }
    const lines = rawLines.map((line) => String(line ?? '').slice(0, limits.maxLineLength));
    totalChars += sectionTitle.length + lines.reduce((sum, l) => sum + l.length, 0);
    if (totalChars > limits.maxTotalChars) {
      return { ok: false, error: `Contenu trop volumineux (maximum ${limits.maxTotalChars} caractères).` };
    }
    blocks.push({ index: idx, sectionTitle, lines });
  }

  return { ok: true, blocks };
}
