package dev.laplap.user;

import dev.laplap.auth.AuthDtos.UserView;

/** Bodies of the profile endpoints (shapes documented in docs/API.md). */
public final class ProfileDtos {

	private ProfileDtos() {
	}

	/**
	 * C0003-01 / T-01: a user's header. {@code following} = I follow them; {@code me} = it is my own profile
	 * (the client then shows T0001 instead, C0003-04).
	 */
	public record ProfileView(String username, String profileImageUrl, int followingCount, int followerCount,
			boolean following, boolean me) {
	}

	/** T-02: the signed-in user with the new image. */
	public record ProfileImageResponse(UserView user) {
	}

}
