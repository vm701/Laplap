package dev.laplap.community;

import java.time.Instant;

/** A published lap with its publisher, as the community list shows it (M0007-05). */
public record CommunityLapRow(long id, String title, Instant publishedAt, int likeCount, int commentCount,
		int downloadCount, String username, String profileImageKey) {

	/** The value of the counter the list is sorted by (0 for {@link CommunitySort#LATEST}). */
	long rank(CommunitySort sort) {
		return switch (sort) {
			case LATEST -> 0;
			case LIKES -> likeCount;
			case COMMENTS -> commentCount;
			case DOWNLOADS -> downloadCount;
		};
	}

}
