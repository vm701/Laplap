package dev.laplap.storage;

import java.time.Duration;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.error.ApiException;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Serves stored files at {@code /api/files/{key}} (INF-08). Keys are random and never reused, so
 * responses can be cached as immutable. The same endpoint is used in every environment, so the
 * Object Storage bucket can stay private.
 */
@RestController
public class FileController {

	public static final String PATH_PREFIX = "/api/files/";

	private final FileStorage storage;

	public FileController(FileStorage storage) {
		this.storage = storage;
	}

	@GetMapping(PATH_PREFIX + "**")
	ResponseEntity<InputStreamResource> get(HttpServletRequest request) {
		String key = request.getRequestURI().substring(request.getContextPath().length() + PATH_PREFIX.length());
		if (!FileKeys.isValid(key)) {
			throw ApiException.notFound();
		}
		FileStorage.StoredFile file = storage.get(key).orElseThrow(ApiException::notFound);
		return ResponseEntity.ok()
				.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
				.header("X-Content-Type-Options", "nosniff")
				.contentType(MediaType.parseMediaType(file.contentType()))
				.contentLength(file.size())
				.body(new InputStreamResource(file.content()));
	}

}
