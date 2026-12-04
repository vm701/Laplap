package dev.laplap.auth;

import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** FIX-COM-02: a sign-in ends by itself after idle time and after a maximum lifetime (short values here). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = { "app.session.idle-timeout=1500ms", "app.session.max-lifetime=4s" })
@AutoConfigureMockMvc
class SessionExpiryTest {

	@Autowired
	MockMvc mvc;

	private static void protectedCall(Browser b, int status) throws Exception {
		b.get("/api/notifications/unread-count").andExpect(status().is(status));
	}

	@Test
	void anIdleSessionIsSignedOut() throws Exception {
		Browser b = signedIn(mvc);
		protectedCall(b, 200);
		Thread.sleep(1700);
		protectedCall(b, 401);
		b.get("/api/auth/me").andExpect(jsonPath("$.user").isEmpty());
	}

	@Test
	void activityKeepsTheSessionUntilItsMaximumLifetime() throws Exception {
		Browser b = signedIn(mvc);
		for (int i = 0; i < 4; i++) {
			Thread.sleep(800);
			protectedCall(b, 200);
		}
		// Still active, but 4 s after signing in the sign-in ends anyway.
		Thread.sleep(1000);
		protectedCall(b, 401);
	}

	@Test
	void periodicSessionChecksDoNotCountAsActivity() throws Exception {
		Browser b = signedIn(mvc);
		for (int i = 0; i < 3; i++) {
			Thread.sleep(600);
			b.perform(get("/api/auth/me").header("X-Session-Check", "passive")).andExpect(status().isOk());
		}
		protectedCall(b, 401);
	}

}
