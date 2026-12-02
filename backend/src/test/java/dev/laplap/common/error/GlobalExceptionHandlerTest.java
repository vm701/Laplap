package dev.laplap.common.error;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Every error leaves the API as {@code {"code", "message"}} (11장). */
@WebMvcTest(GlobalExceptionHandlerTest.TestController.class)
// MVC slice only: security filters are covered by dev.laplap.common.security.SecurityRulesTest.
@AutoConfigureMockMvc(addFilters = false)
@Import({ GlobalExceptionHandler.class, GlobalExceptionHandlerTest.TestController.class })
class GlobalExceptionHandlerTest {

	@RestController
	static class TestController {

		record Body(@NotBlank @Size(max = 5) String title) {
		}

		@GetMapping("/api/test/api-exception")
		void apiException() {
			throw new ApiException(ErrorCode.CONFLICT, "This lap was changed elsewhere. Reload?");
		}

		@GetMapping("/api/test/duplicate")
		void duplicate() {
			throw new DuplicateKeyException("uk_users_active_username");
		}

		@GetMapping("/api/test/boom")
		void boom() {
			throw new IllegalStateException("internal detail that must not leak");
		}

		@PostMapping("/api/test/validate")
		void validate(@Valid @RequestBody Body body) {
		}

	}

	@Autowired
	MockMvc mvc;

	@Test
	void apiExceptionUsesItsCodeAndMessage() throws Exception {
		mvc.perform(get("/api/test/api-exception"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("CONFLICT"))
				.andExpect(jsonPath("$.message").value("This lap was changed elsewhere. Reload?"))
				.andExpect(jsonPath("$.errors").doesNotExist());
	}

	@Test
	void uniqueViolationBecomes409_DB05() throws Exception {
		mvc.perform(get("/api/test/duplicate"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("CONFLICT"));
	}

	@Test
	void unexpectedErrorHidesDetails() throws Exception {
		mvc.perform(get("/api/test/boom"))
				.andExpect(status().isInternalServerError())
				.andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
				.andExpect(jsonPath("$.message").value(ErrorCode.INTERNAL_ERROR.defaultMessage()));
	}

	@Test
	void validationErrorsListFields() throws Exception {
		mvc.perform(post("/api/test/validate").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.errors[0].field").value("title"));
	}

	@Test
	void malformedJsonIsBadRequest() throws Exception {
		mvc.perform(post("/api/test/validate").contentType(MediaType.APPLICATION_JSON).content("{nope"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
	}

	@Test
	void unknownPathIsCommonNotFound() throws Exception {
		mvc.perform(get("/api/does-not-exist"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	@Test
	void wrongMethodIs405() throws Exception {
		mvc.perform(post("/api/test/boom"))
				.andExpect(status().isMethodNotAllowed())
				.andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
	}

}
