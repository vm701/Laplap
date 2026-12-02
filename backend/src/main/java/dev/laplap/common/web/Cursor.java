package dev.laplap.common.web;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * Keyset cursor (COM-08): the sort key of the last row of a page plus its id as a tie-breaker.
 * Encoded as opaque base64url text so clients never build cursors themselves.
 */
public record Cursor(Instant at, long id) {

	public String encode() {
		String raw = at.toEpochMilli() + ":" + id;
		return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.US_ASCII));
	}

	/** {@code null} or blank → {@code null} (first page); anything malformed → {@code 400 BAD_REQUEST}. */
	public static Cursor decode(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		try {
			String raw = new String(Base64.getUrlDecoder().decode(text), StandardCharsets.US_ASCII);
			int colon = raw.indexOf(':');
			return new Cursor(Instant.ofEpochMilli(Long.parseLong(raw.substring(0, colon))),
					Long.parseLong(raw.substring(colon + 1)));
		}
		catch (RuntimeException ex) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "The cursor is invalid.");
		}
	}

}
