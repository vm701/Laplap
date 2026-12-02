package dev.laplap.community;

import java.time.Instant;

/**
 * Filters of {@code GET /api/community/laps} (M0007-02). {@code titleLike} is already escaped for
 * {@code LIKE ... ESCAPE '!'}; {@code from}/{@code to} are a half-open UTC range of {@code published_at} (TZ-04).
 * The cursor fields are the sort key of the last row of the previous page (COM-08).
 */
public record CommunitySearch(String titleLike, String publisher, Instant from, Instant to, CommunitySort sort,
		Long cursorCount, Instant cursorAt, Long cursorId, int limit) {
}
