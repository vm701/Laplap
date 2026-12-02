package dev.laplap.community;

import java.time.Instant;

/** C0002-05: the Download button of someone else's published lap. */
public enum DownloadState {

	/** No live copy: {@code Download}. */
	DOWNLOAD,
	/** A live copy exists but the original's title or items changed after the last download. */
	DOWNLOAD_AGAIN,
	/** A live copy of the current content exists: {@code Downloaded} (disabled). */
	DOWNLOADED;

	/** The order of checks is fixed by C0002-05: ① no live copy ② changed since ③ otherwise. */
	static DownloadState of(DownloadStats stats, Instant contentUpdatedAt) {
		if (stats.latestLiveCopyId() == null) {
			return DOWNLOAD;
		}
		if (stats.lastDownloadedAt() == null || contentUpdatedAt.isAfter(stats.lastDownloadedAt())) {
			return DOWNLOAD_AGAIN;
		}
		return DOWNLOADED;
	}

}
