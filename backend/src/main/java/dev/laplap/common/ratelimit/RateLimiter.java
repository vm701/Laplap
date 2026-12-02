package dev.laplap.common.ratelimit;

import java.time.Duration;
import java.util.List;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * Fixed-window request counters in Redis (SEC-04). Shared by every API pod, so limits hold across
 * restarts and replicas. Limits are generous: ordinary users never hit them.
 */
@Component
public class RateLimiter {

	/** Every key this class writes starts with this prefix. */
	public static final String KEY_PREFIX = "laplap:rl:";

	/**
	 * INCR the counter; start the window on the first hit. Returns {count, ttl-ms}.
	 * One script = one round trip and no race between INCR and PEXPIRE.
	 */
	private static final RedisScript<List> HIT = RedisScript.of("""
			local count = redis.call('INCR', KEYS[1])
			if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
			local ttl = redis.call('PTTL', KEYS[1])
			if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
			return {count, ttl}
			""", List.class);

	/**
	 * Count a failure; when it reaches the threshold, (re)start a full lock window from now.
	 * Returns {count, ttl-ms}.
	 */
	private static final RedisScript<List> FAIL = RedisScript.of("""
			local count = redis.call('INCR', KEYS[1])
			if count == 1 or count >= tonumber(ARGV[2]) then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
			return {count, redis.call('PTTL', KEYS[1])}
			""", List.class);

	private final StringRedisTemplate redis;

	public RateLimiter(StringRedisTemplate redis) {
		this.redis = redis;
	}

	/**
	 * Counts one request for {@code key} and throws {@code 429} once more than {@code limit} requests
	 * happened inside {@code window}.
	 */
	public void hit(String key, int limit, Duration window, String message) {
		List<?> result = redis.execute(HIT, List.of(KEY_PREFIX + key), String.valueOf(window.toMillis()));
		long count = ((Number) result.get(0)).longValue();
		long ttlMs = ((Number) result.get(1)).longValue();
		if (count > limit) {
			throw new ApiException(ErrorCode.TOO_MANY_REQUESTS, message, retryAfterSeconds(ttlMs));
		}
	}

	/** Seconds left while {@code key} has at least {@code threshold} failures, otherwise 0. */
	public long lockedFor(String key, int threshold) {
		String value = redis.opsForValue().get(KEY_PREFIX + key);
		if (value == null || Long.parseLong(value) < threshold) {
			return 0;
		}
		Long ttlMs = redis.getExpire(KEY_PREFIX + key, java.util.concurrent.TimeUnit.MILLISECONDS);
		return ttlMs == null || ttlMs < 0 ? 0 : retryAfterSeconds(ttlMs);
	}

	/** Records one failure. Reaching {@code threshold} locks the key for a full {@code lock} window. */
	public long recordFailure(String key, int threshold, Duration lock) {
		List<?> result = redis.execute(FAIL, List.of(KEY_PREFIX + key), String.valueOf(lock.toMillis()),
				String.valueOf(threshold));
		return ((Number) result.get(0)).longValue();
	}

	public void reset(String key) {
		redis.delete(KEY_PREFIX + key);
	}

	private static long retryAfterSeconds(long ttlMs) {
		return Math.max(1, (ttlMs + 999) / 1000);
	}

}
