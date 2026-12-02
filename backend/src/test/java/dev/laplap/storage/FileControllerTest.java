package dev.laplap.storage;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.common.error.GlobalExceptionHandler;

@WebMvcTest(FileController.class)
// MVC slice only: security filters are covered by dev.laplap.common.security.SecurityRulesTest.
@AutoConfigureMockMvc(addFilters = false)
@Import({ GlobalExceptionHandler.class, FileControllerTest.Config.class })
class FileControllerTest {

	@TempDir
	static Path tmp;

	@TestConfiguration
	static class Config {
		@Bean
		FileStorage fileStorage() {
			return new LocalFileStorage(tmp);
		}
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	FileStorage storage;

	@Test
	void servesStoredFile() throws Exception {
		storage.put("profile-images/abc.png", new byte[] { 1, 2, 3 }, "image/png");

		mvc.perform(get("/api/files/profile-images/abc.png"))
				.andExpect(status().isOk())
				.andExpect(content().bytes(new byte[] { 1, 2, 3 }))
				.andExpect(header().string("X-Content-Type-Options", "nosniff"))
				.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("immutable")));
	}

	@Test
	void missingFileReturnsCommonNotFound() throws Exception {
		mvc.perform(get("/api/files/profile-images/missing.png"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	@Test
	void traversalAttemptReturnsNotFound() throws Exception {
		mvc.perform(get("/api/files/profile-images/%2e%2e/%2e%2e/secret.txt"))
				.andExpect(status().is4xxClientError());
	}

}
