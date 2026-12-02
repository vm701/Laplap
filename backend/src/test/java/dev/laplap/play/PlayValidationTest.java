package dev.laplap.play;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.play.PlayTestSupport.played;
import static dev.laplap.play.PlayTestSupport.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.lap.LapTestSupport;

/** The server checks every snapshot itself (4장 규칙 6, 5.5). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class PlayValidationTest {

	@Autowired
	MockMvc mvc;

	Browser me;

	long lapId;

	String now;

	@BeforeEach
	void setUp() throws Exception {
		me = LapTestSupport.signedIn(mvc);
		lapId = create(me, "Rules", List.of()).get("id").asLong();
		now = Instant.now().toString();
	}

	@Test
	void subItemCannotComeFirstOrGoDeeper() throws Exception {
		post(me, lapId, "FINISHED", now, List.of(played(2, "x", 10, 10, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].depth"));
		post(me, lapId, "FINISHED", now, List.of(played(1, "a", 10, 10, null, false), played(3, "b", 10, 10, null,
				false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[1].depth"));
	}

	@Test
	void needsOneToHundredItems() throws Exception {
		post(me, lapId, "FINISHED", now, List.of()).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		List<Map<String, Object>> many = new ArrayList<>();
		for (int i = 0; i < 101; i++) {
			many.add(played(1, "x", 1, 1, null, false));
		}
		post(me, lapId, "FINISHED", now, many).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("LAP_TOO_MANY_ITEMS"));
	}

	@Test
	void checksTimesContentAndTimeout() throws Exception {
		post(me, lapId, "FINISHED", now, List.of(played(1, "x", 360_000, 1, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].plannedSec"));
		post(me, lapId, "FINISHED", now, List.of(played(1, "x", 10, -1, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].actualSec"));
		post(me, lapId, "FINISHED", now, List.of(played(1, "x".repeat(501), 10, 10, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].content"));
		// A count-up item (00:00:00) never times out.
		post(me, lapId, "FINISHED", now, List.of(played(1, "x", 0, 10, null, true)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("items[0].timedOut"));
		// Emoji count as one character each, like the lap itself.
		post(me, lapId, "FINISHED", now, List.of(played(1, "😀".repeat(500), 10, 10, "DONE", false)))
			.andExpect(status().isCreated());
	}

	@Test
	void statusAndStartAreRequiredAndResultsAreChecked() throws Exception {
		post(me, lapId, null, now, List.of(played(1, "x", 10, 10, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("status"));
		post(me, lapId, "FINISHED", null, List.of(played(1, "x", 10, 10, null, false)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors[0].field").value("startedAt"));
		post(me, lapId, "PAUSED", now, List.of(played(1, "x", 10, 10, null, false)))
			.andExpect(status().isBadRequest());
		post(me, lapId, "FINISHED", now, List.of(played(1, "x", 10, 10, "MAYBE", false)))
			.andExpect(status().isBadRequest());
	}

}
