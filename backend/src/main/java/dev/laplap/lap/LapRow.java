package dev.laplap.lap;

import java.time.Instant;

/** A live row of {@code laps}. */
public record LapRow(long id, long userId, String title, Visibility visibility, Instant publishedAt,
		Instant contentUpdatedAt, int likeCount, int commentCount, int downloadCount, Long sourceLapId, int version,
		Instant createdAt, Instant updatedAt) {
}
