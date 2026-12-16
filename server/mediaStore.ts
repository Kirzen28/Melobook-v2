export interface MediaCacheEntry {
  buffer: Buffer;
  mimeType: string;
  createdAt: number;
  lastAccessedAt: number;
}

export interface MediaCacheOptions {
  maxItems?: number;
  maxTotalBytes?: number;
  ttlMs?: number;
  now?: () => number;
}

export class PresentationMediaCache {
  private readonly store = new Map<string, MediaCacheEntry>();
  private totalBytes = 0;
  private readonly maxItems: number;
  private readonly maxTotalBytes: number;
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: MediaCacheOptions = {}) {
    this.maxItems = options.maxItems ?? 24;
    this.maxTotalBytes = options.maxTotalBytes ?? 150 * 1024 * 1024;
    this.ttlMs = options.ttlMs ?? 6 * 60 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  private purgeExpired(currentTime: number): void {
    for (const [key, entry] of this.store.entries()) {
      if (currentTime - entry.lastAccessedAt > this.ttlMs) {
        this.store.delete(key);
        this.totalBytes -= entry.buffer.length;
      }
    }
  }

  set(id: string, buffer: Buffer, mimeType: string): void {
    const currentTime = this.now();
    this.purgeExpired(currentTime);

    const existing = this.store.get(id);
    if (existing) {
      this.totalBytes -= existing.buffer.length;
      this.store.delete(id);
    }

    // Evict oldest LRU entries until within item and byte budgets
    while (
      this.store.size > 0 &&
      (this.store.size >= this.maxItems || this.totalBytes + buffer.length > this.maxTotalBytes)
    ) {
      const oldestKey = this.store.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.store.get(oldestKey);
      this.store.delete(oldestKey);
      if (oldest) {
        this.totalBytes -= oldest.buffer.length;
      }
    }

    this.store.set(id, {
      buffer,
      mimeType,
      createdAt: currentTime,
      lastAccessedAt: currentTime,
    });
    this.totalBytes += buffer.length;
  }

  get(id: string): MediaCacheEntry | undefined {
    const entry = this.store.get(id);
    if (!entry) return undefined;

    const currentTime = this.now();
    if (currentTime - entry.lastAccessedAt > this.ttlMs) {
      this.store.delete(id);
      this.totalBytes -= entry.buffer.length;
      return undefined;
    }

    // Refresh LRU order on read
    entry.lastAccessedAt = currentTime;
    this.store.delete(id);
    this.store.set(id, entry);
    return entry;
  }

  get size(): number {
    return this.store.size;
  }

  get bytesUsed(): number {
    return this.totalBytes;
  }
}
