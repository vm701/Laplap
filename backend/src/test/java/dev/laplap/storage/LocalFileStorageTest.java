package dev.laplap.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import dev.laplap.common.error.ApiException;

/** INF-08: local storage behaviour and path traversal protection. */
class LocalFileStorageTest {

	@TempDir
	Path tmp;

	@Test
	void createsRootFolderOnStartup() {
		Path root = tmp.resolve("nested/storage");
		new LocalFileStorage(root);
		assertThat(root).isDirectory();
	}

	@Test
	void putGetDeleteRoundTrip() throws Exception {
		LocalFileStorage storage = new LocalFileStorage(tmp);
		String key = FileKeys.random("profile-images", "webp");
		byte[] data = "hello".getBytes(StandardCharsets.UTF_8);

		storage.put(key, data, "image/webp");

		assertThat(tmp.resolve(key)).exists();
		FileStorage.StoredFile file = storage.get(key).orElseThrow();
		try (var in = file.content()) {
			assertThat(in.readAllBytes()).isEqualTo(data);
		}
		assertThat(file.size()).isEqualTo(5);

		storage.delete(key);
		assertThat(storage.get(key)).isEmpty();
		storage.delete(key); // deleting a missing file is a no-op
	}

	@Test
	void missingFileIsEmpty() {
		assertThat(new LocalFileStorage(tmp).get("profile-images/nope.webp")).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "../secret.txt", "profile-images/../../secret.txt", "/etc/passwd.txt",
			"profile-images//a.webp", "profile-images\\a.webp", "Profile/A.webp", "no-extension", "", "a/./b.webp",
			"%2e%2e/secret.txt" })
	void rejectsKeysThatCouldEscapeTheRoot(String key) throws Exception {
		Path outside = tmp.getParent().resolve("secret.txt");
		Files.writeString(outside, "secret");
		LocalFileStorage storage = new LocalFileStorage(tmp.resolve("root"));

		assertThatThrownBy(() -> storage.get(key)).isInstanceOf(ApiException.class);
		assertThatThrownBy(() -> storage.put(key, new byte[] { 1 }, "text/plain")).isInstanceOf(ApiException.class);
		assertThatThrownBy(() -> storage.delete(key)).isInstanceOf(ApiException.class);
		assertThat(outside).hasContent("secret");
	}

	@Test
	void urlUsesFilesEndpoint() {
		assertThat(new LocalFileStorage(tmp).urlFor("profile-images/abc.webp"))
				.isEqualTo("/api/files/profile-images/abc.webp");
	}

}
