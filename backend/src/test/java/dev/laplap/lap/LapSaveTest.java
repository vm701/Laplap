package dev.laplap.lap;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.save;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;

/** Lap create and save: item upsert, soft delete of missing items, optimistic lock (TEST-02, M0005-23, DB-05). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapSaveTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void createWithEmptyTitleAndNoItems_M0005_03() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		JsonNode lap = create(b, "   ", List.of());
		assertThat(lap.get("title").asString()).isEqualTo("New Lap");
		assertThat(lap.get("visibility").asString()).isEqualTo("PRIVATE");
		assertThat(lap.get("version").asInt()).isZero();
		assertThat(lap.get("items")).isEmpty();
		assertThat(lap.get("createdAt").asString()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z");
	}

	@Test
	void createStoresTreeInPreOrderWithDepth_M0005_11() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		String a = key(), a1 = key(), c = key();
		Map<String, Object> first = item(a, null, "Intro 👋", 60);
		first.put("bgColor", "#ff0000");
		JsonNode lap = create(b, "Interview",
				items(first, item(a1, a, "Sub", 30), item(c, null, "Wrap up", 0)));

		JsonNode its = lap.get("items");
		assertThat(its).hasSize(3);
		assertThat(its.get(0).get("bgColor").asString()).isEqualTo("#FF0000");
		assertThat(its.get(1).get("parentKey").asString()).isEqualTo(a);
		assertThat(its.get(0).get("content").asString()).isEqualTo("Intro 👋");
		List<Map<String, Object>> rows = jdbc.queryForList(
				"SELECT item_key, sort_order, depth FROM lap_items WHERE lap_id = ? ORDER BY sort_order",
				lap.get("id").asLong());
		assertThat(rows).extracting(r -> ((Number) r.get("depth")).intValue()).containsExactly(1, 2, 1);
		assertThat(rows).extracting(r -> r.get("item_key")).containsExactly(a, a1, c);
	}

	@Test
	void saveUpsertsChangedItemsSoftDeletesMissingAndKeepsUnchanged_M0005_23() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		String a = key(), bKey = key(), c = key();
		JsonNode lap = create(b, "Tasks", items(item(a, null, "A", 10), item(bKey, null, "B", 20), item(c, null, "C", 30)));
		long id = lap.get("id").asLong();
		Timestamp untouchedBefore = updatedAt(id, a);
		Thread.sleep(20);

		String d = key();
		JsonNode saved = read(save(b, id, "Tasks", 0,
				items(item(a, null, "A", 10), item(c, null, "C changed", 30), item(d, c, "D", 5)))
				.andExpect(status().isOk()));

		assertThat(saved.get("version").asInt()).isEqualTo(1);
		assertThat(saved.get("items")).extracting(i -> i.get("key").asString()).containsExactly(a, c, d);
		assertThat(updatedAt(id, a)).as("unchanged item is not touched").isEqualTo(untouchedBefore);
		assertThat(jdbc.queryForObject("SELECT deleted_at IS NOT NULL FROM lap_items WHERE lap_id = ? AND item_key = ?",
				Boolean.class, id, bKey)).as("missing item is soft-deleted").isTrue();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM lap_items WHERE lap_id = ? AND item_key = ?",
				Integer.class, id, bKey)).as("never physically deleted").isEqualTo(1);
	}

	@Test
	void keyOfDeletedItemCanComeBack_DB04() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		String a = key(), bKey = key();
		long id = create(b, "Undo", items(item(a, null, "A", 1), item(bKey, null, "B", 2))).get("id").asLong();
		save(b, id, "Undo", 0, items(item(a, null, "A", 1))).andExpect(status().isOk());
		save(b, id, "Undo", 1, items(item(a, null, "A", 1), item(bKey, null, "B again", 2)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.items[1].content").value("B again"));
	}

	@Test
	void contentUpdatedAtMovesOnlyWhenContentChanges() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		String a = key();
		JsonNode lap = create(b, "Same", items(item(a, null, "A", 1)));
		long id = lap.get("id").asLong();
		String before = lap.get("contentUpdatedAt").asString();
		Thread.sleep(20);

		JsonNode same = read(save(b, id, "Same", 0, items(item(a, null, "A", 1))).andExpect(status().isOk()));
		assertThat(same.get("version").asInt()).as("nothing changed: no new version").isZero();
		assertThat(same.get("contentUpdatedAt").asString()).isEqualTo(before);

		JsonNode changed = read(save(b, id, "Renamed", 0, items(item(a, null, "A", 1))).andExpect(status().isOk()));
		assertThat(changed.get("version").asInt()).isEqualTo(1);
		assertThat(changed.get("contentUpdatedAt").asString()).isGreaterThan(before);
	}

	@Test
	void staleVersionIsConflict_DB05() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		long id = create(b, "Two tabs", List.of()).get("id").asLong();
		save(b, id, "Tab 1", 0, List.of()).andExpect(status().isOk());
		save(b, id, "Tab 2", 0, List.of())
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("LAP_VERSION_CONFLICT"));
	}

	@Test
	void visibilityIsImmediateAndKeepsVersion_M0005_05() throws Exception {
		Browser b = LapTestSupport.signedIn(mvc);
		long id = create(b, "Share me", List.of()).get("id").asLong();
		JsonNode published = read(LapTestSupport.setVisibility(b, id, "PUBLISHED").andExpect(status().isOk()));
		assertThat(published.get("visibility").asString()).isEqualTo("PUBLISHED");
		assertThat(published.get("publishedAt").isNull()).isFalse();

		LapTestSupport.setVisibility(b, id, "PRIVATE").andExpect(status().isOk())
				.andExpect(jsonPath("$.visibility").value("PRIVATE"));
		b.get("/api/laps/{id}", id).andExpect(jsonPath("$.version").value(0));
		LapTestSupport.setVisibility(b, id, "PUBLIC").andExpect(status().isBadRequest());
	}

	private Timestamp updatedAt(long lapId, String key) {
		return jdbc.queryForObject("SELECT updated_at FROM lap_items WHERE lap_id = ? AND item_key = ?",
				Timestamp.class, lapId, key);
	}

}
