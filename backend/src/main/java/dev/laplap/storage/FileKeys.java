package dev.laplap.storage;

import java.util.UUID;
import java.util.regex.Pattern;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * File key rules shared by every {@link FileStorage} implementation.
 * A key is a relative path of lowercase segments ending with an extension, e.g.
 * {@code profile-images/3f2a...e1.webp}. Anything else (including {@code ..}, absolute paths,
 * backslashes, or empty segments) is rejected so a key can never point outside the storage root.
 */
public final class FileKeys {

	private static final Pattern VALID = Pattern.compile("^[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)*\\.[a-z0-9]{1,8}$");
	private static final int MAX_LENGTH = 200;

	private FileKeys() {
	}

	public static boolean isValid(String key) {
		return key != null && key.length() <= MAX_LENGTH && VALID.matcher(key).matches();
	}

	public static String validate(String key) {
		if (!isValid(key)) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "Invalid file key.");
		}
		return key;
	}

	/** New random key under the given folder, e.g. {@code random("profile-images", "webp")}. */
	public static String random(String folder, String extension) {
		return validate(folder + "/" + UUID.randomUUID() + "." + extension);
	}

}
