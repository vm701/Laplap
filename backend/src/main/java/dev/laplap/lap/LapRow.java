package dev.laplap.lap;

import java.time.Instant;

/**
 * A live row of {@code laps}. {@code publishedTitle} / {@code publishedVersion} are the title and working
 * {@code version} last copied to the published copy (FIX-M0005-09), null before the first publish.
 */
public record LapRow(long id, long userId, String title, Visibility visibility, Instant publishedAt,
		Instant contentUpdatedAt, int likeCount, int commentCount, int downloadCount, Long sourceLapId, int version,
		Instant createdAt, Instant updatedAt, String publishedTitle, Integer publishedVersion) {

	/** FIX-M0005-09: saved changes that others do not see yet (a re-publish copies them over). */
	public boolean hasUnpublishedChanges() {
		return visibility == Visibility.PUBLISHED && (publishedVersion == null || publishedVersion != version);
	}

}
