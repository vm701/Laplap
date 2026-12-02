package dev.laplap.play;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.play.PlayTestSupport.patchResults;
import static dev.laplap.play.PlayTestSupport.post;
import static dev.laplap.play.PlayTestSupport.remove;
import static dev.laplap.play.PlayTestSupport.sample;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.lap.LapTestSupport;

/** Plays belong to their owner: anyone else, or a deleted lap or play, gets 404 (SEC-10, DEL-01, DB-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class PlayAccessTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void signedOutIs401() throws Exception {
		Browser guest = new Browser(mvc);
		guest.get("/api/laps/1/plays").andExpect(status().isUnauthorized());
		post(guest, 1, "FINISHED", Instant.now().toString(), sample()).andExpect(status().isUnauthorized());
		remove(guest, 1).andExpect(status().isUnauthorized());
	}

	@Test
	void someoneElsesLapAndPlaysAre404_SEC10() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		Browser other = LapTestSupport.signedIn(mvc);
		long lapId = create(owner, "Mine", List.of()).get("id").asLong();
		long playId = read(post(owner, lapId, "FINISHED", Instant.now().toString(), sample())).get("id").asLong();

		post(other, lapId, "FINISHED", Instant.now().toString(), sample()).andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("NOT_FOUND"));
		other.get("/api/laps/{id}/plays", lapId).andExpect(status().isNotFound());
		patchResults(other, playId, "FAILED", "FAILED", "FAILED", "FAILED").andExpect(status().isNotFound());
		remove(other, playId).andExpect(status().isNotFound());

		// Nothing changed for the owner.
		owner.get("/api/laps/{id}/plays", lapId).andExpect(jsonPath("$.items[0].items[0].result").value("DONE"));
	}

	@Test
	void deletedLapHidesItsPlaysAndCascades_DEL01_DB02() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		long lapId = create(owner, "Gone", List.of()).get("id").asLong();
		long playId = read(post(owner, lapId, "FINISHED", Instant.now().toString(), sample())).get("id").asLong();

		LapTestSupport.remove(owner, lapId).andExpect(status().isNoContent());

		post(owner, lapId, "ENDED_EARLY", Instant.now().toString(), sample()).andExpect(status().isNotFound());
		owner.get("/api/laps/{id}/plays", lapId).andExpect(status().isNotFound());
		patchResults(owner, playId, "DONE", "DONE", "DONE", "DONE").andExpect(status().isNotFound());
		remove(owner, playId).andExpect(status().isNotFound());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM play_histories WHERE id = ? AND deleted_at IS NULL",
				Integer.class, playId)).isZero();
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM play_history_items WHERE history_id = ? AND deleted_at IS NULL", Integer.class,
				playId)).isZero();
	}

	@Test
	void unknownIdsAre404() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		me.get("/api/laps/{id}/plays", 999_999_999L).andExpect(status().isNotFound());
		remove(me, 999_999_999L).andExpect(status().isNotFound());
	}

}
