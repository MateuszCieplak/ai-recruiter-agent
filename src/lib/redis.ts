import { Redis } from "@upstash/redis";

/**
 * Minimalny interfejs Redis używany w projekcie. Upstash i implementacja w pamięci
 * zachowują się tak samo: wartości nie-stringowe są serializowane do JSON przy `set`
 * i deserializowane przy `get` (jak automatyczna deserializacja w @upstash/redis).
 */
export interface RedisLike {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number }): Promise<unknown>;
  incrby(key: string, increment: number): Promise<number>;
  incrbyfloat(key: string, increment: number): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

export class RedisUnavailableError extends Error {
  constructor(message = "Redis is not configured") {
    super(message);
    this.name = "RedisUnavailableError";
  }
}

function serialize(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function deserialize<T>(raw: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as unknown as T;
  }
}

/** Implementacja w pamięci — tylko do developmentu i testów (jeden proces, brak trwałości). */
export class MemoryRedis implements RedisLike {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

  private read(key: string): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  private write(key: string, value: string, keepTtl: boolean, ex?: number) {
    const prev = this.store.get(key);
    let expiresAt: number | null = null;
    if (ex !== undefined) expiresAt = Date.now() + ex * 1000;
    else if (keepTtl && prev && this.read(key) !== null) expiresAt = prev.expiresAt;
    this.store.set(key, { value, expiresAt });
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const raw = this.read(key);
    return raw === null ? null : deserialize<T>(raw);
  }

  async set(key: string, value: unknown, opts?: { ex?: number }): Promise<"OK"> {
    this.write(key, serialize(value), false, opts?.ex);
    return "OK";
  }

  private incrNumber(key: string, increment: number, integer: boolean): number {
    const raw = this.read(key);
    const current = raw === null ? 0 : Number(raw);
    if (!Number.isFinite(current) || (integer && !Number.isInteger(current))) {
      throw new Error("ERR value is not a valid number");
    }
    const next = current + increment;
    this.write(key, String(next), true);
    return next;
  }

  async incrby(key: string, increment: number): Promise<number> {
    return this.incrNumber(key, increment, true);
  }

  async incrbyfloat(key: string, increment: number): Promise<number> {
    return this.incrNumber(key, increment, false);
  }

  async expire(key: string, seconds: number): Promise<0 | 1> {
    const raw = this.read(key);
    if (raw === null) return 0;
    this.store.set(key, { value: raw, expiresAt: Date.now() + seconds * 1000 });
    return 1;
  }

  async del(...keys: string[]): Promise<number> {
    let n = 0;
    for (const k of keys) {
      if (this.read(k) !== null) n++;
      this.store.delete(k);
    }
    return n;
  }
}

class UpstashAdapter implements RedisLike {
  constructor(private client: Redis) {}
  get<T = unknown>(key: string) {
    return this.client.get<T>(key);
  }
  set(key: string, value: unknown, opts?: { ex?: number }) {
    return opts?.ex !== undefined
      ? this.client.set(key, value, { ex: opts.ex })
      : this.client.set(key, value);
  }
  incrby(key: string, increment: number) {
    return this.client.incrby(key, increment);
  }
  incrbyfloat(key: string, increment: number) {
    return this.client.incrbyfloat(key, increment);
  }
  expire(key: string, seconds: number) {
    return this.client.expire(key, seconds);
  }
  del(...keys: string[]) {
    return this.client.del(...keys);
  }
}

let instance: RedisLike | null = null;

/**
 * Upstash, gdy ustawione są UPSTASH_REDIS_REST_URL/TOKEN albo KV_REST_API_URL/TOKEN.
 * Poza produkcją — fallback w pamięci. W produkcji bez konfiguracji — rzuca
 * RedisUnavailableError (fail closed; guardRequest zamienia to na 503).
 */
export function getRedis(): RedisLike {
  if (instance) return instance;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    instance = new UpstashAdapter(new Redis({ url, token }));
    return instance;
  }
  if (process.env.NODE_ENV === "production") {
    throw new RedisUnavailableError();
  }
  instance = new MemoryRedis();
  return instance;
}

/** Tylko do testów: podmiana/wyczyszczenie instancji. */
export function __setRedisForTests(redis: RedisLike | null): void {
  instance = redis;
}
