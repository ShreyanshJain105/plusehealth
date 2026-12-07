import { Redis } from 'ioredis';
import { env } from './env.js';

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

class InMemoryRedisFallback {
  private store = new Map<string, MemoryEntry>();
  private locks = new Map<string, { token: string; expiresAt: number }>();

  private purgeIfExpired(key: string): void {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
    }
  }

  async get(key: string): Promise<string | null> {
    this.purgeIfExpired(key);
    return this.store.get(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlMs?: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: ttlMs ? Date.now() + ttlMs : null,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async acquireLock(key: string, token: string, ttlMs: number): Promise<boolean> {
    const existing = this.locks.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return false;
    }
    this.locks.set(key, { token, expiresAt: Date.now() + ttlMs });
    return true;
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    const existing = this.locks.get(key);
    if (!existing) return false;
    if (existing.token !== token) return false;
    this.locks.delete(key);
    return true;
  }

  clearAll(): void {
    this.store.clear();
    this.locks.clear();
  }
}

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

class CacheAndLockManager {
  private redisClient: Redis | null = null;
  private redisReady = false;
  private memory = new InMemoryRedisFallback();

  async initialize(): Promise<void> {
    const url = env.REDIS_URL?.trim();
    if (!url) {
      if (env.NODE_ENV !== 'test') {
        console.info('[Redis] REDIS_URL not set — using built-in in-memory TTL cache & atomic lock store.');
      }
      return;
    }

    try {
      const client = new Redis(url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 1500,
        enableOfflineQueue: false,
        retryStrategy: () => null,
      });

      client.on('error', (err) => {
        if (this.redisReady) {
          console.warn('[Redis] Connection degraded, falling back to in-memory cache:', err.message);
        }
        this.redisReady = false;
      });

      client.on('ready', () => {
        this.redisReady = true;
      });

      await client.connect();
      await client.ping();
      this.redisClient = client;
      this.redisReady = true;
      console.info('[Redis] Connected to Redis server for caching & distributed slot locks.');
    } catch (err) {
      this.redisReady = false;
      this.redisClient = null;
      console.warn(
        `[Redis] Unavailable (${
          err instanceof Error ? err.message : 'connection failed'
        }) — falling back to in-memory TTL cache & atomic lock store.`
      );
    }
  }

  getMode(): 'redis' | 'memory' {
    return this.redisReady && this.redisClient ? 'redis' : 'memory';
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw =
      this.redisReady && this.redisClient
        ? await this.redisClient.get(key).catch(() => this.memory.get(key))
        : await this.memory.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, data: unknown, ttlMs = 30_000): Promise<void> {
    const payload = JSON.stringify(data);
    if (this.redisReady && this.redisClient) {
      await this.redisClient.set(key, payload, 'PX', ttlMs).catch(() => this.memory.set(key, payload, ttlMs));
      return;
    }
    await this.memory.set(key, payload, ttlMs);
  }

  async del(key: string): Promise<void> {
    if (this.redisReady && this.redisClient) {
      await this.redisClient.del(key).catch(() => this.memory.del(key));
      return;
    }
    await this.memory.del(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (this.redisReady && this.redisClient) {
      try {
        const keys = await this.redisClient.keys(`${prefix}*`);
        if (keys.length > 0) {
          await this.redisClient.del(...keys);
        }
        return;
      } catch {
        // Fallback below
      }
    }
    await this.memory.delByPrefix(prefix);
  }

  async acquireLock(key: string, token: string, ttlMs: number): Promise<boolean> {
    if (this.redisReady && this.redisClient) {
      try {
        const result = await this.redisClient.set(key, token, 'PX', ttlMs, 'NX');
        return result === 'OK';
      } catch {
        // Fallback to memory lock
      }
    }
    return this.memory.acquireLock(key, token, ttlMs);
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    if (this.redisReady && this.redisClient) {
      try {
        const deleted = await this.redisClient.eval(RELEASE_LOCK_LUA, 1, key, token);
        return Number(deleted) === 1;
      } catch {
        // Fallback to memory lock
      }
    }
    return this.memory.releaseLock(key, token);
  }

  async shutdown(): Promise<void> {
    this.memory.clearAll();
    if (this.redisClient) {
      try {
        await this.redisClient.quit();
      } catch {
        this.redisClient.disconnect();
      }
      this.redisClient = null;
      this.redisReady = false;
    }
  }
}

export const cacheManager = new CacheAndLockManager();
