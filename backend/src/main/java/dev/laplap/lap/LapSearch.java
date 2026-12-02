package dev.laplap.lap;

import java.time.Instant;

/**
 * Filters of {@code GET /api/laps} (P0002-02). {@code titleLike} is already escaped for {@code LIKE ... ESCAPE '!'};
 * {@code from}/{@code to} are a half-open UTC range of {@code created_at} (TZ-04). The cursor is the last row's
 * {@code (created_at, id)}, plus its visibility for {@link LapSort#STATUS}.
 */
public record LapSearch(long userId, String titleLike, Instant from, Instant to, Visibility visibility,
		LapSort sort, Visibility cursorVisibility, Instant cursorAt, Long cursorId, int limit) {
}
