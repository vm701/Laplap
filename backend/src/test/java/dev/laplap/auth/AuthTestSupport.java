package dev.laplap.auth;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import dev.laplap.Browser;
import tools.jackson.databind.json.JsonMapper;

/** Shared steps for account tests. */
final class AuthTestSupport {

	static final String PASSWORD = "Passw0rd!";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private AuthTestSupport() {
	}

	/** A fresh valid username (12 chars, FIX2-04) so tests never collide. */
	static String newUsername() {
		return "u_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
	}

	static String json(Object... keyValues) {
		var map = new java.util.LinkedHashMap<String, Object>();
		for (int i = 0; i < keyValues.length; i += 2) {
			map.put((String) keyValues[i], keyValues[i + 1]);
		}
		return JSON.writeValueAsString(map);
	}

	static String securityCode(Browser browser) throws Exception {
		String body = browser.get("/api/auth/security-code").andExpect(status().isOk()).andReturn().getResponse()
				.getContentAsString();
		return JSON.readTree(body).get("code").asString();
	}

	/** Signs up through the real flow and returns the security code shown on the page. */
	static String signUp(Browser browser, String username, String password) throws Exception {
		String code = securityCode(browser);
		browser.postJson("/api/auth/signup", json("username", username, "password", password))
				.andExpect(status().isOk());
		return code;
	}

}
