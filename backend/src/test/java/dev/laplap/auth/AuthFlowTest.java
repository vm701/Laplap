package dev.laplap.auth;

import static dev.laplap.auth.AuthTestSupport.PASSWORD;
import static dev.laplap.auth.AuthTestSupport.json;
import static dev.laplap.auth.AuthTestSupport.newUsername;
import static dev.laplap.auth.AuthTestSupport.securityCode;
import static dev.laplap.auth.AuthTestSupport.signUp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Locale;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** Sign-up, sign-in, sign-out and password reset through the real filters, session and DB (TEST-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	PasswordEncoder passwordEncoder;

	Browser browser() {
		return new Browser(mvc);
	}

	// --- M0003 sign-up ---

	@Test
	void securityCodeHasFormatAndStaysTheSameOnReload_M0003_04() throws Exception {
		Browser b = browser();
		String code = securityCode(b);
		assertThat(code).matches("^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$");
		assertThat(securityCode(b)).isEqualTo(code);
		assertThat(securityCode(browser())).isNotEqualTo(code);
	}

	@Test
	void signUpSignsInAutomatically_M0003_05() throws Exception {
		Browser b = browser();
		String username = newUsername();
		securityCode(b);
		b.postJson("/api/auth/signup", json("username", username, "password", PASSWORD))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.username").value(username))
				.andExpect(jsonPath("$.user.id").isNumber());
		b.get("/api/auth/me").andExpect(jsonPath("$.user.username").value(username));
	}

	@Test
	void signUpStoresOnlyHashes_SEC01() throws Exception {
		Browser b = browser();
		String username = newUsername();
		String code = signUp(b, username, PASSWORD);

		Map<String, Object> row = jdbc.queryForMap(
				"SELECT password_hash, security_code_hash FROM users WHERE username = ?", username);
		String passwordHash = (String) row.get("password_hash");
		String codeHash = (String) row.get("security_code_hash");
		assertThat(passwordHash).startsWith("$2").doesNotContain(PASSWORD);
		assertThat(codeHash).startsWith("$2").doesNotContain(code);
		assertThat(passwordEncoder.matches(PASSWORD, passwordHash)).isTrue();
		assertThat(passwordEncoder.matches(code, codeHash)).isTrue();
	}

	@Test
	void signUpWithoutSecurityCodeInSessionFails_M0003_04() throws Exception {
		browser().postJson("/api/auth/signup", json("username", newUsername(), "password", PASSWORD))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("SECURITY_CODE_EXPIRED"));
	}

	@Test
	void securityCodeCannotBeReusedForASecondAccount_M0003_04() throws Exception {
		Browser b = browser();
		signUp(b, newUsername(), PASSWORD);
		b.postJson("/api/auth/signup", json("username", newUsername(), "password", PASSWORD))
				.andExpect(jsonPath("$.code").value("SECURITY_CODE_EXPIRED"));
	}

	@Test
	void serverRechecksUsernameAndPasswordRules_M0003_02_03() throws Exception {
		// A fresh browser per attempt: one IP may only try to sign up 10 times an hour (SEC-04).
		for (String bad : new String[] { "abc", "Upper_case", "with-dash", "a".repeat(21), "" }) {
			Browser b = browser();
			securityCode(b);
			b.postJson("/api/auth/signup", json("username", bad, "password", PASSWORD))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		}
		for (String bad : new String[] { "Sh0rt!", "nouppercase1!", "NOLOWERCASE1!", "NoDigits!!", "NoSymbol12",
				"Has space1!" }) {
			Browser b = browser();
			securityCode(b);
			b.postJson("/api/auth/signup", json("username", newUsername(), "password", bad))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		}
	}

	@Test
	void duplicateUsernameIsRejected_M0003_02_DB05() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);

		Browser other = browser();
		other.get("/api/auth/username-availability?username=" + username)
				.andExpect(jsonPath("$.available").value(false));
		securityCode(other);
		other.postJson("/api/auth/signup", json("username", username, "password", PASSWORD))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("USERNAME_TAKEN"));
	}

	@Test
	void usernameIsUniqueCaseInsensitively_DB04() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);
		// Rows created by any other path still collide case-insensitively.
		org.junit.jupiter.api.Assertions.assertThrows(org.springframework.dao.DuplicateKeyException.class,
				() -> jdbc.update("INSERT INTO users (username, password_hash, security_code_hash) VALUES (?, 'x', 'x')",
						username.toUpperCase(Locale.ROOT)));
	}

	@Test
	void availabilityReportsFreeNamesAndRejectsInvalidOnes_M0003_02() throws Exception {
		Browser b = browser();
		b.get("/api/auth/username-availability?username=" + newUsername())
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.available").value(true));
		b.get("/api/auth/username-availability?username=AB")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	// --- M0002 sign-in / sign-out ---

	@Test
	void signInAndSignOut_M0002() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);

		Browser b = browser();
		b.get("/api/auth/me").andExpect(status().isOk()).andExpect(jsonPath("$.user").value(nullValue()));
		b.postJson("/api/auth/signin", json("username", username, "password", PASSWORD))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.username").value(username));
		b.get("/api/auth/me").andExpect(jsonPath("$.user.username").value(username));

		b.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/signout"))
				.andExpect(status().isNoContent());
		b.get("/api/auth/me").andExpect(jsonPath("$.user").value(nullValue()));
	}

	@Test
	void signInChangesTheSessionId_sessionFixation() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);

		Browser b = browser();
		securityCode(b); // creates an anonymous session
		String before = b.cookie(Browser.SESSION_COOKIE);
		String csrfBefore = b.cookie("XSRF-TOKEN");
		assertThat(before).isNotNull();
		b.postJson("/api/auth/signin", json("username", username, "password", PASSWORD)).andExpect(status().isOk());
		assertThat(b.cookie(Browser.SESSION_COOKIE)).isNotNull().isNotEqualTo(before);
		assertThat(b.cookie("XSRF-TOKEN")).isNotNull().isNotEqualTo(csrfBefore);
	}

	@Test
	void signInFailuresShareOneMessage_SEC05() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);

		String[][] attempts = { { username, "Wrong0pass!" }, { newUsername(), PASSWORD }, { "", "" },
				{ username, "x".repeat(100) } };
		for (String[] attempt : attempts) {
			browser().postJson("/api/auth/signin", json("username", attempt[0], "password", attempt[1]))
					.andExpect(status().isUnauthorized())
					.andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
					.andExpect(jsonPath("$.message").value("Invalid username or password."));
		}
	}

	@Test
	void newUsernamesHaveAtMost12CharactersButOlderLongerOnesStillSignIn_FIX2_04() throws Exception {
		// Sign-up and the availability check take 12 characters, not 13.
		String twelve = newUsername();
		assertThat(twelve).hasSize(12);
		signUp(browser(), twelve, PASSWORD);
		String thirteen = "a" + newUsername();
		browser().get("/api/auth/username-availability?username=" + thirteen)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		Browser b = browser();
		securityCode(b);
		b.postJson("/api/auth/signup", json("username", thirteen, "password", PASSWORD))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("4–12")));

		// An account made before the limit (20 characters) still signs in and can reset its password.
		String legacy = newUsername() + "_legacy0";
		assertThat(legacy).hasSize(20);
		String code = "ABC-DEFG-HJKLM-NPQRS";
		jdbc.update("INSERT INTO users (username, password_hash, security_code_hash) VALUES (?, ?, ?)", legacy,
				passwordEncoder.encode(PASSWORD), passwordEncoder.encode(code));
		browser().postJson("/api/auth/signin", json("username", legacy, "password", PASSWORD))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.username").value(legacy));
		browser().postJson("/api/auth/password-reset",
				json("username", legacy, "securityCode", code, "newPassword", "N3w-Passw0rd!"))
				.andExpect(status().is2xxSuccessful());
		browser().postJson("/api/auth/signin", json("username", legacy, "password", "N3w-Passw0rd!"))
				.andExpect(status().isOk());
	}

	@Test
	void signInIgnoresUsernameCase() throws Exception {
		String username = newUsername();
		signUp(browser(), username, PASSWORD);
		browser().postJson("/api/auth/signin",
				json("username", username.toUpperCase(Locale.ROOT), "password", PASSWORD))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.username").value(username));
	}

	@Test
	void softDeletedUserCannotSignInAndTheNameIsFreeAgain_DB03_DB04() throws Exception {
		String username = newUsername();
		Browser owner = browser();
		signUp(owner, username, PASSWORD);
		jdbc.update("UPDATE users SET deleted_at = CURRENT_TIMESTAMP(3) WHERE username = ?", username);

		owner.get("/api/auth/me").andExpect(jsonPath("$.user").value(nullValue()));
		browser().postJson("/api/auth/signin", json("username", username, "password", PASSWORD))
				.andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
		browser().get("/api/auth/username-availability?username=" + username)
				.andExpect(jsonPath("$.available").value(true));
		signUp(browser(), username, PASSWORD);
	}

	// --- M0004 password reset ---

	@Test
	void resetSignsOutEverySessionAndKeepsTheSecurityCode_M0004_02_05() throws Exception {
		String username = newUsername();
		Browser device1 = browser();
		String code = signUp(device1, username, PASSWORD);
		Browser device2 = browser();
		device2.postJson("/api/auth/signin", json("username", username, "password", PASSWORD))
				.andExpect(status().isOk());

		String newPassword = "N3w-password";
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", code, "newPassword", newPassword))
				.andExpect(status().isNoContent());

		device1.get("/api/auth/me").andExpect(jsonPath("$.user").value(nullValue()));
		device2.get("/api/auth/me").andExpect(jsonPath("$.user").value(nullValue()));
		browser().postJson("/api/auth/signin", json("username", username, "password", PASSWORD))
				.andExpect(status().isUnauthorized());
		browser().postJson("/api/auth/signin", json("username", username, "password", newPassword))
				.andExpect(status().isOk());

		// M0004-05: the same code still works.
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", code, "newPassword", PASSWORD))
				.andExpect(status().isNoContent());
	}

	@Test
	void resetAcceptsTheCodeFormatInAnyCaseAndRejectsOtherShapes_FIX_M0004_01() throws Exception {
		String username = newUsername();
		String code = signUp(browser(), username, PASSWORD);
		for (String malformed : new String[] { "11111", code.replace("-", ""), code.replace("-", " "),
				code + "A", code.substring(1) }) {
			browser().postJson("/api/auth/password-reset",
					json("username", username, "securityCode", malformed, "newPassword", "An0ther!pass"))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
					.andExpect(jsonPath("$.errors[0].field").value("securityCode"));
		}
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", code.toLowerCase(Locale.ROOT), "newPassword",
						"An0ther!pass"))
				.andExpect(status().isNoContent());
	}

	@Test
	void resetFailuresShareOneMessage_SEC05() throws Exception {
		String username = newUsername();
		String code = signUp(browser(), username, PASSWORD);
		browser().postJson("/api/auth/password-reset",
				json("username", newUsername(), "securityCode", code, "newPassword", "An0ther!pass"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_RESET"))
				.andExpect(jsonPath("$.message").value("Invalid username or security code."));
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", "AAA-AAAA-AAAAA-AAAAA", "newPassword", "An0ther!pass"))
				.andExpect(jsonPath("$.code").value("INVALID_RESET"))
				.andExpect(jsonPath("$.message").value("Invalid username or security code."));
	}

	@Test
	void resetRejectsWeakNewPasswordWithoutUsingAnAttempt() throws Exception {
		String username = newUsername();
		String code = signUp(browser(), username, PASSWORD);
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", code, "newPassword", "weak"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void fiveWrongCodesLockResetFor15MinutesButNotSignIn_SEC04_M0004_03() throws Exception {
		String username = newUsername();
		String code = signUp(browser(), username, PASSWORD);
		String wrong = json("username", username, "securityCode", "AAA-AAAA-AAAAA-AAAAA", "newPassword",
				"An0ther!pass");

		for (int i = 1; i <= 4; i++) {
			browser().postJson("/api/auth/password-reset", wrong).andExpect(jsonPath("$.code").value("INVALID_RESET"));
		}
		browser().postJson("/api/auth/password-reset", wrong)
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("RESET_LOCKED"));

		// Even the right code is refused while locked; the lock is per username, not per IP.
		browser().postJson("/api/auth/password-reset",
				json("username", username, "securityCode", code, "newPassword", "An0ther!pass"))
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("RESET_LOCKED"))
				.andExpect(header().string("Retry-After", org.hamcrest.Matchers.matchesPattern("\\d+")));

		// No account lock: sign-in still works.
		browser().postJson("/api/auth/signin", json("username", username, "password", PASSWORD))
				.andExpect(status().isOk());
	}

}
