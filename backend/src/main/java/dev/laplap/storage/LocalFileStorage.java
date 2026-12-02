package dev.laplap.storage;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;

/**
 * Stores files in a local folder (INF-08). Active in every profile except {@code prod}.
 * The folder is created on startup if it does not exist.
 */
@Component
@Profile("!prod")
public class LocalFileStorage implements FileStorage {

	private final Path root;

	@Autowired
	public LocalFileStorage(StorageProperties properties) {
		this(Path.of(properties.localDir()));
	}

	LocalFileStorage(Path root) {
		this.root = root.toAbsolutePath().normalize();
		try {
			Files.createDirectories(this.root);
		}
		catch (IOException e) {
			throw new UncheckedIOException("Cannot create local storage folder", e);
		}
	}

	@Override
	public void put(String key, byte[] content, String contentType) {
		Path target = resolve(key);
		try {
			Files.createDirectories(target.getParent());
			Path tmp = Files.createTempFile(target.getParent(), ".upload-", ".tmp");
			Files.write(tmp, content);
			Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		}
		catch (IOException e) {
			throw new UncheckedIOException("Cannot write file", e);
		}
	}

	@Override
	public Optional<StoredFile> get(String key) {
		Path file = resolve(key);
		if (!Files.isRegularFile(file)) {
			return Optional.empty();
		}
		try {
			String contentType = Files.probeContentType(file);
			return Optional.of(new StoredFile(Files.newInputStream(file), Files.size(file),
					contentType != null ? contentType : "application/octet-stream"));
		}
		catch (IOException e) {
			throw new UncheckedIOException("Cannot read file", e);
		}
	}

	@Override
	public void delete(String key) {
		try {
			Files.deleteIfExists(resolve(key));
		}
		catch (IOException e) {
			throw new UncheckedIOException("Cannot delete file", e);
		}
	}

	/** Resolves a key inside the root. Rejects any key that would escape it (path traversal). */
	Path resolve(String key) {
		FileKeys.validate(key);
		Path resolved = root.resolve(key).normalize();
		if (!resolved.startsWith(root) || resolved.equals(root)) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "Invalid file key.");
		}
		return resolved;
	}

	Path root() {
		return root;
	}

}
