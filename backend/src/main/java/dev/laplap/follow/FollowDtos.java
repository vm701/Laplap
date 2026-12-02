package dev.laplap.follow;

import java.time.Instant;

import dev.laplap.community.CommunityDtos.UserRef;

/** Bodies of the follow endpoints (shapes documented in docs/API.md). */
public final class FollowDtos {

	private FollowDtos() {
	}

	/** After a follow or unfollow: my state and the other user's numbers (C0003-02). */
	public record FollowState(boolean following, int followerCount, int followingCount) {
	}

	/** A row of Following / Followers (T0002, T0003). {@code following} = I follow this user. */
	public record FollowView(UserRef user, boolean following, Instant followedAt) {

		static FollowView of(FollowRow row) {
			return new FollowView(UserRef.of(row.username(), row.profileImageKey()), row.iFollow(),
					row.followedAt());
		}

	}

}
