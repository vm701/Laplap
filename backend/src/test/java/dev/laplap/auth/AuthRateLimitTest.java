package dev.laplap.auth;

import static dev.laplap.auth.AuthTestSupport.PASSWORD;
import static dev.laplap.auth.AuthTestSupport.json;
import static dev.laplap.auth.AuthTestSupport.newUsername;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** SEC-04: per-IP limits in Redis. Each {@link Browser} has its own IP. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class AuthRateLimitTest {

	@Autowired
	MockMvc mvc;

	@Test
	void signInAllowsTenAttemptsPerMinutePerIp() throws Exception {
		Browser b = new Browser(mvc);
		String body = json("username", newUsername(), "password", PASSWORD);
		for (int i = 0; i < AuthService.SIGNIN_LIMIT; i++) {
			b.postJson("/api/auth/signin", body).andExpect(status().isUnauthorized());
		}
		b.postJson("/api/auth/signin", body)
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
				.andExpect(jsonPath("$.message").value("Too many attempts. Please try again in a minute."))
				.andExpect(header().string("Retry-After", Matchers.matchesPattern("[1-9]\\d*")));

		// Another IP is not affected.
		new Browser(mvc).postJson("/api/auth/signin", body).andExpect(status().isUnauthorized());
	}

	@Test
	void usernameCheckAllowsThirtyPerMinutePerIp() throws Exception {
		Browser b = new Browser(mvc);
		for (int i = 0; i < AuthService.AVAILABILITY_LIMIT; i++) {
			b.get("/api/auth/username-availability?username=" + newUsername()).andExpect(status().isOk());
		}
		b.get("/api/auth/username-availability?username=" + newUsername())
				.andExpect(status().isTooManyRequests());
	}

	@Test
	void signUpAllowsTenPerHourPerIp() throws Exception {
		Browser b = new Browser(mvc);
		String invalid = json("username", "x", "password", PASSWORD);
		for (int i = 0; i < AuthService.SIGNUP_LIMIT; i++) {
			b.postJson("/api/auth/signup", invalid).andExpect(status().isBadRequest());
		}
		b.postJson("/api/auth/signup", invalid).andExpect(status().isTooManyRequests());
	}

}
