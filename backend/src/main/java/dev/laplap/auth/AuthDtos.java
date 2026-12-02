package dev.laplap.auth;

import dev.laplap.user.User;

/** Request and response bodies of {@code /api/auth/**} (shapes documented in docs/API.md). */
public final class AuthDtos {

	private AuthDtos() {
	}

	public record SecurityCodeResponse(String code) {
	}

	public record AvailabilityResponse(boolean available) {
	}

	public record SignUpRequest(String username, String password) {
	}

	public record SignInRequest(String username, String password) {
	}

	public record PasswordResetRequest(String username, String securityCode, String newPassword) {
	}

	public record UserView(long id, String username, String profileImageUrl) {

		public static UserView of(User user) {
			return new UserView(user.id(), user.username(), user.profileImageUrl());
		}

	}

	/** {@code user} is {@code null} when nobody is signed in. */
	public record MeResponse(UserView user) {
	}

}
