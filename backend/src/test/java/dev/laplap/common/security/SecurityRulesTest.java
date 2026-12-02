package dev.laplap.common.security;

import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** SEC-02, SEC-03, SEC-09 and "permissions are checked on the server" (4장 규칙 6). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class SecurityRulesTest {

	@Autowired
	MockMvc mvc;

	@Test
	void postWithoutCsrfTokenIsRejected_SEC03() throws Exception {
		mvc.perform(post("/api/auth/signin").contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"someone\",\"password\":\"Passw0rd!\"}"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("CSRF_INVALID"));

		Browser b = new Browser(mvc);
		b.get("/api/auth/me");
		b.withoutCsrfHeader()
				.postJson("/api/auth/signin", "{\"username\":\"someone\",\"password\":\"Passw0rd!\"}")
				.andExpect(status().isForbidden());
	}

	@Test
	void csrfCookieIsHandedOutReadableByScript_SEC03() throws Exception {
		mvc.perform(get("/api/auth/me"))
				.andExpect(header().stringValues("Set-Cookie",
						hasItem(allOf(containsString("XSRF-TOKEN="), not(containsString("HttpOnly"))))));
	}

	@Test
	void protectedApiNeedsSignIn() throws Exception {
		mvc.perform(get("/api/laps"))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
	}

	@Test
	void publicEndpointsStayOpen() throws Exception {
		mvc.perform(get("/api/files/profile-images/missing.png")).andExpect(status().isNotFound());
		mvc.perform(get("/actuator/health")).andExpect(status().isOk());
		mvc.perform(get("/api/meta"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.supportEmail").isString());
	}

	@Test
	void securityHeaders_SEC09() throws Exception {
		mvc.perform(get("/api/auth/me"))
				.andExpect(header().string("Content-Security-Policy", containsString("default-src 'self'")))
				.andExpect(header().string("X-Content-Type-Options", "nosniff"))
				.andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
				.andExpect(header().string("X-Frame-Options", "DENY"));
	}

	@Test
	void sessionCookieIsHttpOnlyAndLax_SEC02() throws Exception {
		mvc.perform(get("/api/auth/security-code"))
				.andExpect(header().stringValues("Set-Cookie", hasItem(allOf(containsString(Browser.SESSION_COOKIE + "="),
						containsString("HttpOnly"), containsString("SameSite=Lax")))));
	}

}
