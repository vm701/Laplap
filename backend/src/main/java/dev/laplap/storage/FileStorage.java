package dev.laplap.storage;

import java.io.InputStream;
import java.util.Optional;

/**
 * File storage abstraction (INF-08). Business code depends only on this interface and never knows
 * whether files live in the local folder ({@code local} profile) or Object Storage ({@code prod}).
 *
 * <p>Keys have the same shape in every environment, e.g. {@code profile-images/{uuid}.webp}
 * (see {@link FileKeys}). Only keys are stored in the DB; {@link #urlFor(String)} turns a key into
 * a URL when responding.
 */
public interface FileStorage {

	void put(String key, byte[] content, String contentType);

	Optional<StoredFile> get(String key);

	/** Deletes the file. Missing files are ignored. */
	void delete(String key);

	/** URL the browser uses to load the file. */
	default String urlFor(String key) {
		FileKeys.validate(key);
		return FileController.PATH_PREFIX + key;
	}

	record StoredFile(InputStream content, long size, String contentType) {
	}

}
