package dev.laplap.follow;

import java.time.Instant;

/**
 * A row of the Following / Followers lists (T0002, T0003): the other user, when the follow started, and
 * whether I follow them ({@code iFollow}, for "Follow back" / "Following").
 */
public record FollowRow(long id, Instant followedAt, String username, String profileImageKey, boolean iFollow) {
}
