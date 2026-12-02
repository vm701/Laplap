package dev.laplap.community;

import java.time.Instant;

/**
 * One user's download records of one lap (C0002-05). {@code records} counts every record, including those whose
 * copy was deleted since; {@code latestLiveCopyId} is the newest copy that still exists, or null.
 */
public record DownloadStats(int records, Instant lastDownloadedAt, Long latestLiveCopyId) {

	static final DownloadStats NONE = new DownloadStats(0, null, null);

}
