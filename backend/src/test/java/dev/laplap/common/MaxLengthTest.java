package dev.laplap.common;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.lap.LapTestSupport.JSON;
import static dev.laplap.lap.LapTestSupport.body;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/**
 * FIX-COM-01: whatever the browser's maxlength, the server refuses text longer than 5.5 allows (and so never
 * reaches a DB column limit).
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class MaxLengthTest {

	@Autowired
	MockMvc mvc;

	@Test
	void lapTitleAndItemContentAreLimited() throws Exception {
		Browser b = signedIn(mvc);
		b.postJson("/api/laps", body("x".repeat(101), null, items()))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("title"));
		b.postJson("/api/laps", body("ok", null, items(item(key(), null, "y".repeat(501), 60))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].content"));
		b.postJson("/api/laps", body("x".repeat(100), null, items(item(key(), null, "y".repeat(500), 60))))
			.andExpect(status().isCreated());
	}

	@Test
	void commentsAreLimited() throws Exception {
		Browser owner = signedIn(mvc);
		long lap = published(owner, "Talk");
		Browser other = signedIn(mvc);
		comment(other, lap, "c".repeat(1001), null).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("content"));
		comment(other, lap, "c".repeat(1000), null).andExpect(status().isCreated());
	}

	@Test
	void usernameAndPasswordAreLimited() throws Exception {
		Browser b = new Browser(mvc);
		b.get("/api/auth/security-code").andExpect(status().isOk());
		b.postJson("/api/auth/signup",
				JSON.writeValueAsString(Map.of("username", "u".repeat(21), "password", "Passw0rd!")))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		b.postJson("/api/auth/signup", JSON.writeValueAsString(
				Map.of("username", "u_" + Long.toString(System.nanoTime(), 36), "password", "Aa1!" + "x".repeat(61))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

}
