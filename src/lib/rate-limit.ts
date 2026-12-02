type RateLimitBucket = {
  count: number;
  resetAt: number;
};

type TokenBucket = {
  tokens: number;
  updatedAt: number;
  expiresAt: number;
};

type RateLimitStore = {
  buckets: Map<string, RateLimitBucket>;
  tokenBuckets: Map<string, TokenBucket>;
  checksSinceCleanup: number;
};

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

const MAX_BUCKETS = 10_000;
const CLEANUP_INTERVAL = 100;

const globalForRateLimit = globalThis as unknown as {
  __bovueRateLimitStore?: RateLimitStore;
};

const store = (globalForRateLimit.__bovueRateLimitStore ??= {
  buckets: new Map<string, RateLimitBucket>(),
  tokenBuckets: new Map<string, TokenBucket>(),
  checksSinceCleanup: 0,
});
// 兼容开发环境热更新前已存在的内存存储。
store.tokenBuckets ??= new Map<string, TokenBucket>();

function cleanupExpiredBuckets(now: number) {
  store.buckets.forEach((bucket, key) => {
    if (bucket.resetAt <= now) store.buckets.delete(key);
  });
  store.tokenBuckets.forEach((bucket, key) => {
    if (bucket.expiresAt <= now) store.tokenBuckets.delete(key);
  });
  store.checksSinceCleanup = 0;
}

/** 单实例内存固定窗口；多实例部署时需改用外部共享存储。 */
export function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  store.checksSinceCleanup += 1;
  if (store.checksSinceCleanup >= CLEANUP_INTERVAL) {
    cleanupExpiredBuckets(now);
  }

  let bucket = store.buckets.get(key);
  if (bucket && bucket.resetAt <= now) {
    store.buckets.delete(key);
    bucket = undefined;
  }

  if (!bucket && store.buckets.size >= MAX_BUCKETS) {
    cleanupExpiredBuckets(now);
    if (store.buckets.size >= MAX_BUCKETS) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }
  }

  if (!bucket) {
    bucket = { count: 0, resetAt: now + windowMs };
    store.buckets.set(key, bucket);
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true };
}

/** 只读取固定窗口状态，不增加计数，用于执行敏感操作前预检。 */
export function inspectRateLimit(
  key: string,
  { limit }: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const bucket = store.buckets.get(key);
  if (bucket && bucket.resetAt <= now) {
    store.buckets.delete(key);
    return { allowed: true };
  }

  if (bucket && bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  return { allowed: true };
}

export function resetRateLimit(key: string) {
  store.buckets.delete(key);
}

/** 单实例内存令牌桶；同一 key 可让多个接口共享额度和 refill 速率。 */
export function checkTokenBucket(
  key: string,
  {
    capacity,
    refillTokensPerSecond,
  }: { capacity: number; refillTokensPerSecond: number },
): RateLimitResult {
  const now = Date.now();
  store.checksSinceCleanup += 1;
  if (store.checksSinceCleanup >= CLEANUP_INTERVAL) {
    cleanupExpiredBuckets(now);
  }

  let bucket = store.tokenBuckets.get(key);
  if (bucket && bucket.expiresAt <= now) {
    store.tokenBuckets.delete(key);
    bucket = undefined;
  }

  if (!bucket && store.tokenBuckets.size >= MAX_BUCKETS) {
    cleanupExpiredBuckets(now);
    if (store.tokenBuckets.size >= MAX_BUCKETS) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil(1 / refillTokensPerSecond),
        ),
      };
    }
  }

  const idleMs = Math.ceil((capacity / refillTokensPerSecond) * 1000);
  if (!bucket) {
    bucket = { tokens: capacity, updatedAt: now, expiresAt: now + idleMs };
    store.tokenBuckets.set(key, bucket);
  } else {
    const elapsedSeconds = Math.max(0, now - bucket.updatedAt) / 1000;
    bucket.tokens = Math.min(
      capacity,
      bucket.tokens + elapsedSeconds * refillTokensPerSecond,
    );
    bucket.updatedAt = now;
    bucket.expiresAt = now + idleMs;
  }

  if (bucket.tokens < 1) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((1 - bucket.tokens) / refillTokensPerSecond),
      ),
    };
  }

  bucket.tokens -= 1;
  return { allowed: true };
}
