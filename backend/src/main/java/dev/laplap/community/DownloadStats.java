package dev.laplap.community;

import java.time.Instant;

/**
 * One user's download records of one lap (C0002-05). {@code records} counts every record, including those whose
 * copy was deleted since (the first download counts once); {@code latestLiveCopyId} is the newest copy that still
 * exists, or null, and {@code liveDownloadedAt} is when that copy was made — the "original changed" check compares
 * against it, so deleting the newest copy while an older one remains shows "Download again (updated)".
 */
public record DownloadStats(int records, Instant liveDownloadedAt, Long latestLiveCopyId) {

	static final DownloadStats NONE = new DownloadStats(0, null, null);

}
