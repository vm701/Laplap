package dev.laplap.auth;

import java.util.regex.Pattern;

/**
 * Input rules for accounts (5.5). The frontend shows the same rules live
 * ({@code frontend/src/utils/validation.ts}); the server always checks again.
 */
public final class CredentialRules {

	/**
	 * Any existing username: 4–20 characters, lowercase letters, digits, underscore. Unique case-insensitively,
	 * never changes. Used where an account is looked up (sign-in, password reset), so names made before FIX2-04
	 * keep working.
	 */
	public static final Pattern USERNAME = Pattern.compile("^[a-z0-9_]{4,20}$");

	/** FIX2-04: a new username (sign-up, availability check) has at most 12 characters. */
	public static final int NEW_USERNAME_MAX = 12;

	public static final Pattern NEW_USERNAME = Pattern.compile("^[a-z0-9_]{4," + NEW_USERNAME_MAX + "}$");

	public static final int PASSWORD_MIN = 8;

	public static final int PASSWORD_MAX = 64;

	/**
	 * Visible ASCII only (no spaces): keeps every password within BCrypt's 72-byte input limit and
	 * avoids look-alike Unicode characters that cannot be typed on another keyboard.
	 */
	private static final Pattern PASSWORD_CHARS = Pattern.compile("^[\\x21-\\x7E]+$");

	private CredentialRules() {
	}

	public static boolean isValidUsername(String username) {
		return username != null && USERNAME.matcher(username).matches();
	}

	/** Rules for a name being chosen now (FIX2-04): 4–12 characters. */
	public static boolean isValidNewUsername(String username) {
		return username != null && NEW_USERNAME.matcher(username).matches();
	}

	/** 8–64 characters with at least one uppercase, lowercase, digit and special character. */
	public static boolean isValidPassword(String password) {
		if (password == null || password.length() < PASSWORD_MIN || password.length() > PASSWORD_MAX
				|| !PASSWORD_CHARS.matcher(password).matches()) {
			return false;
		}
		boolean upper = false;
		boolean lower = false;
		boolean digit = false;
		boolean special = false;
		for (char c : password.toCharArray()) {
			if (c >= 'A' && c <= 'Z') {
				upper = true;
			}
			else if (c >= 'a' && c <= 'z') {
				lower = true;
			}
			else if (c >= '0' && c <= '9') {
				digit = true;
			}
			else {
				special = true;
			}
		}
		return upper && lower && digit && special;
	}

}
