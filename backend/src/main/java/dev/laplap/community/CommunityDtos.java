package dev.laplap.community;

import java.time.Instant;
import java.util.List;

import dev.laplap.lap.LapDtos.ItemView;
import dev.laplap.lap.Visibility;
import dev.laplap.user.User;

/** Bodies of the community endpoints (shapes documented in docs/API.md). */
public final class CommunityDtos {

	private CommunityDtos() {
	}

	/** A user as lists and details show them: avatar and username (M0007-05, C0002-01). */
	public record UserRef(String username, String profileImageUrl) {

		public static UserRef of(String username, String profileImageKey) {
			return new UserRef(username, User.imageUrl(profileImageKey));
		}

	}

	/** A row of the community list (M0007-05). */
	public record CommunityLap(long id, String title, Instant publishedAt, UserRef author, int likeCount,
			int commentCount, int downloadCount) {

		static CommunityLap of(CommunityLapRow row) {
			return new CommunityLap(row.id(), row.title(), row.publishedAt(),
					UserRef.of(row.username(), row.profileImageKey()), row.likeCount(), row.commentCount(),
					row.downloadCount());
		}

	}

	/**
	 * C0002-07: where a downloaded copy came from. When the original was deleted or made private only
	 * {@code available = false} is sent.
	 */
	public record SourceView(boolean available, Long lapId, String title, String username) {

		static final SourceView UNAVAILABLE = new SourceView(false, null, null, null);

	}

	/** C0002-05: only for someone else's lap. {@code copyLapId} is the newest live copy, for "Open". */
	public record DownloadView(DownloadState state, Long copyLapId) {
	}

	/** C0001 / C0002: read-only lap detail with the viewer's own state. */
	public record LapDetail(long id, String title, Visibility visibility, Instant publishedAt, Instant createdAt,
			Instant contentUpdatedAt, UserRef author, boolean mine, int likeCount, int commentCount,
			int downloadCount, boolean liked, DownloadView download, SourceView source, List<ItemView> items) {
	}

	public record LikeResponse(boolean liked, int likeCount) {
	}

	public record DownloadResponse(long copiedLapId, int downloadCount, DownloadState downloadState) {
	}

}
