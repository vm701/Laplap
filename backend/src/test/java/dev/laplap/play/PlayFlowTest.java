package dev.laplap.play;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.save;
import static dev.laplap.play.PlayTestSupport.patchResults;
import static dev.laplap.play.PlayTestSupport.post;
import static dev.laplap.play.PlayTestSupport.remove;
import static dev.laplap.play.PlayTestSupport.sample;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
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
import tools.jackson.databind.JsonNode;

/** Saving, listing, correcting and deleting plays (M0006-10/11/12, P0001-01–06). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class PlayFlowTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void finishedPlayIsStoredAsSnapshotWithLabelsAndSummary_M0006_12() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Interview", List.of(item(key(), null, "Intro", 60))).get("id").asLong();
		String startedAt = Instant.now().minus(5, ChronoUnit.MINUTES).truncatedTo(ChronoUnit.MILLIS).toString();

		post(me, lapId, "FINISHED", startedAt, sample()).andExpect(status().isCreated())
			.andExpect(jsonPath("$.lapId").value(lapId))
			.andExpect(jsonPath("$.status").value("FINISHED"))
			.andExpect(jsonPath("$.startedAt").value(startedAt))
			.andExpect(jsonPath("$.endedAt").isNotEmpty())
			.andExpect(jsonPath("$.summary.done").value(1))
			.andExpect(jsonPath("$.summary.failed").value(1))
			.andExpect(jsonPath("$.summary.empty").value(2))
			.andExpect(jsonPath("$.items.length()").value(4))
			.andExpect(jsonPath("$.items[0].label").value("1"))
			.andExpect(jsonPath("$.items[1].label").value("2"))
			.andExpect(jsonPath("$.items[2].label").value("2-1"))
			.andExpect(jsonPath("$.items[2].depth").value(2))
			.andExpect(jsonPath("$.items[2].timedOut").value(true))
			.andExpect(jsonPath("$.items[3].label").value("3"))
			.andExpect(jsonPath("$.items[3].actualSec").value(nullValue()))
			.andExpect(jsonPath("$.items[3].result").value(nullValue()));
	}

	@Test
	void endedEarlyAndFutureStartIsClampedToNow_M0006_10() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Quiz", List.of()).get("id").asLong();
		String future = Instant.now().plus(1, ChronoUnit.HOURS).toString();

		JsonNode play = read(post(me, lapId, "ENDED_EARLY", future, sample()).andExpect(status().isCreated()));
		assertThat(play.get("status").asString()).isEqualTo("ENDED_EARLY");
		Instant started = Instant.parse(play.get("startedAt").asString());
		Instant ended = Instant.parse(play.get("endedAt").asString());
		assertThat(started).isBeforeOrEqualTo(ended).isBefore(Instant.parse(future));
	}

	@Test
	void listIsNewestFirstWithCursorAndItems_P0001_01() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Daily", List.of()).get("id").asLong();
		Instant base = Instant.parse("2026-11-01T00:00:00.000Z");
		List<Long> ids = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			ids.add(read(post(me, lapId, "FINISHED", base.plus(i, ChronoUnit.HOURS).toString(), sample()))
				.get("id").asLong());
		}

		JsonNode first = read(me.get("/api/laps/{id}/plays?size=2", lapId).andExpect(status().isOk()));
		assertThat(ids(first)).containsExactly(ids.get(4), ids.get(3));
		assertThat(first.get("items").get(0).get("items").size()).isEqualTo(4);
		assertThat(first.get("items").get(0).get("summary").get("done").asInt()).isEqualTo(1);

		String cursor = first.get("nextCursor").asString();
		JsonNode second = read(me.get("/api/laps/{id}/plays?size=2&cursor=" + cursor, lapId));
		assertThat(ids(second)).containsExactly(ids.get(2), ids.get(1));
		JsonNode third = read(me.get("/api/laps/{id}/plays?size=2&cursor=" + second.get("nextCursor").asString(),
				lapId));
		assertThat(ids(third)).containsExactly(ids.get(0));
		assertThat(third.get("nextCursor").isNull()).isTrue();
	}

	@Test
	void emptyListHasNoCursor_P0001_06() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Fresh", List.of()).get("id").asLong();
		me.get("/api/laps/{id}/plays", lapId).andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(0))
			.andExpect(jsonPath("$.nextCursor").value(nullValue()));
	}

	@Test
	void resultsCanBeCorrectedButTimesNever_M0006_11() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Fix", List.of()).get("id").asLong();
		long playId = read(post(me, lapId, "FINISHED", Instant.now().toString(), sample())).get("id").asLong();

		patchResults(me, playId, "FAILED", null, "DONE", "DONE").andExpect(status().isOk())
			.andExpect(jsonPath("$.items[0].result").value("FAILED"))
			.andExpect(jsonPath("$.items[1].result").value(nullValue()))
			.andExpect(jsonPath("$.items[2].result").value("DONE"))
			.andExpect(jsonPath("$.items[3].result").value("DONE"))
			.andExpect(jsonPath("$.items[0].actualSec").value(58))
			.andExpect(jsonPath("$.items[1].actualSec").value(130))
			.andExpect(jsonPath("$.summary.done").value(2))
			.andExpect(jsonPath("$.summary.failed").value(1))
			.andExpect(jsonPath("$.summary.empty").value(1));

		patchResults(me, playId, "DONE").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void historyIsASnapshotThatLapEditsDoNotChange_P0001_04() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		String k = key();
		JsonNode lap = create(me, "Snapshot", List.of(item(k, null, "Before", 60)));
		long lapId = lap.get("id").asLong();
		post(me, lapId, "FINISHED", Instant.now().toString(), List.of(PlayTestSupport.played(1, "Before", 60, 60,
				"DONE", false)))
			.andExpect(status().isCreated());

		save(me, lapId, "Renamed", lap.get("version").asInt(), List.of(item(k, null, "After", 90)))
			.andExpect(status().isOk());

		me.get("/api/laps/{id}/plays", lapId)
			.andExpect(jsonPath("$.items[0].items[0].content").value("Before"))
			.andExpect(jsonPath("$.items[0].items[0].plannedSec").value(60));
	}

	@Test
	void deletingAPlayDeletesItsItems_P0001_05() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		long lapId = create(me, "Delete", List.of()).get("id").asLong();
		long keep = read(post(me, lapId, "FINISHED", Instant.now().toString(), sample())).get("id").asLong();
		long gone = read(post(me, lapId, "FINISHED", Instant.now().toString(), sample())).get("id").asLong();

		remove(me, gone).andExpect(status().isNoContent());

		assertThat(ids(read(me.get("/api/laps/{id}/plays", lapId)))).containsExactly(keep);
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM play_history_items WHERE history_id = ? AND deleted_at IS NULL", Integer.class,
				gone)).isZero();
		patchResults(me, gone, "DONE", "DONE", "DONE", "DONE").andExpect(status().isNotFound());
		remove(me, gone).andExpect(status().isNotFound());
	}

	private static List<Long> ids(JsonNode page) {
		List<Long> ids = new ArrayList<>();
		page.get("items").forEach(p -> ids.add(p.get("id").asLong()));
		return ids;
	}

}
