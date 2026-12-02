package dev.laplap.common.web;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * Keyset cursor for lists sorted by a counter first (M0007-03: likes, comments, downloads), then by time and id
 * as tie-breakers (COM-08). Opaque base64url text, like {@link Cursor}.
 */
public record RankCursor(long count, Instant at, long id) {

	public String encode() {
		String raw = count + ":" + at.toEpochMilli() + ":" + id;
		return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.US_ASCII));
	}

	/** {@code null} or blank → {@code null} (first page); anything malformed → {@code 400 BAD_REQUEST}. */
	public static RankCursor decode(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		try {
			String raw = new String(Base64.getUrlDecoder().decode(text), StandardCharsets.US_ASCII);
			String[] parts = raw.split(":", -1);
			if (parts.length != 3) {
				throw new IllegalArgumentException();
			}
			return new RankCursor(Long.parseLong(parts[0]), Instant.ofEpochMilli(Long.parseLong(parts[1])),
					Long.parseLong(parts[2]));
		}
		catch (RuntimeException ex) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "The cursor is invalid.");
		}
	}

}
