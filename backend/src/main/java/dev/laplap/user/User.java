package dev.laplap.user;

/** A live (not soft-deleted) row of {@code users}. */
public record User(long id, String username, String passwordHash, String securityCodeHash,
		String profileImageKey) {

	/** Public URL of the profile image, served by {@code GET /api/files/{key}} (INF-08), or null. */
	public String profileImageUrl() {
		return imageUrl(profileImageKey);
	}

	/** The URL for a stored profile image key (DB keeps keys, never URLs: INF-08), or null. */
	public static String imageUrl(String profileImageKey) {
		return profileImageKey == null ? null : "/api/files/" + profileImageKey;
	}

}
