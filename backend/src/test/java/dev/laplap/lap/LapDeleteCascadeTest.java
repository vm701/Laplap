package dev.laplap.lap;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.remove;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** DB-02: deleting a lap soft-deletes its children in one transaction, with the documented exceptions. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapDeleteCascadeTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void deleteCascadesToEverythingUnderTheLap_DB02() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		Browser fan = LapTestSupport.signedIn(mvc);
		long ownerId = userId(owner);
		long fanId = userId(fan);
		long lapId = create(owner, "Original", items(item(key(), null, "A", 1))).get("id").asLong();
		long copyId = create(fan, "Copy", items(item(key(), null, "A", 1))).get("id").asLong();

		jdbc.update("INSERT INTO play_histories (lap_id, user_id, status, started_at) VALUES (?, ?, 'FINISHED', NOW(3))",
				lapId, ownerId);
		long historyId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
		jdbc.update("INSERT INTO play_history_items (history_id, label, depth, sort_order, planned_sec) VALUES (?, '1', 1, 0, 1)",
				historyId);
		jdbc.update("INSERT INTO comments (lap_id, user_id, content) VALUES (?, ?, 'nice')", lapId, fanId);
		long commentId = jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
		jdbc.update("INSERT INTO lap_likes (lap_id, user_id) VALUES (?, ?)", lapId, fanId);
		jdbc.update("INSERT INTO lap_downloads (source_lap_id, user_id, copied_lap_id, downloaded_at) VALUES (?, ?, ?, NOW(3))",
				lapId, fanId, copyId);
		jdbc.update("INSERT INTO notifications (recipient_id, type, actor_id, lap_id, comment_id) VALUES (?, 'LAP_COMMENTED', ?, ?, ?)",
				ownerId, fanId, lapId, commentId);

		remove(owner, lapId).andExpect(status().isNoContent());

		assertThat(live("laps", "id", lapId)).isZero();
		assertThat(live("lap_items", "lap_id", lapId)).isZero();
		assertThat(live("play_histories", "lap_id", lapId)).isZero();
		assertThat(live("play_history_items", "history_id", historyId)).isZero();
		assertThat(live("comments", "lap_id", lapId)).isZero();
		assertThat(live("lap_likes", "lap_id", lapId)).isZero();
		assertThat(live("lap_downloads", "source_lap_id", lapId)).isZero();
		// Exceptions: notifications stay (T0004-03), the downloaded copy stays (DEL-05).
		assertThat(live("notifications", "lap_id", lapId)).isEqualTo(1);
		assertThat(live("laps", "id", copyId)).isEqualTo(1);
		// Nothing is physically deleted (4장 규칙 3).
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM lap_items WHERE lap_id = ?", Integer.class, lapId))
				.isEqualTo(1);
	}

	@Test
	void deletingACopyKeepsItsDownloadRecord_C0002_05() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		Browser fan = LapTestSupport.signedIn(mvc);
		long lapId = create(owner, "Original", java.util.List.of()).get("id").asLong();
		long copyId = create(fan, "Copy", java.util.List.of()).get("id").asLong();
		jdbc.update("INSERT INTO lap_downloads (source_lap_id, user_id, copied_lap_id, downloaded_at) VALUES (?, ?, ?, NOW(3))",
				lapId, userId(fan), copyId);

		remove(fan, copyId).andExpect(status().isNoContent());

		assertThat(live("lap_downloads", "copied_lap_id", copyId)).isEqualTo(1);
		assertThat(live("laps", "id", lapId)).isEqualTo(1);
	}

	private int live(String table, String column, long value) {
		return jdbc.queryForObject(
				"SELECT COUNT(*) FROM " + table + " WHERE " + column + " = ? AND deleted_at IS NULL", Integer.class,
				value);
	}

	private static long userId(Browser b) throws Exception {
		return LapTestSupport.read(b.get("/api/auth/me")).get("user").get("id").asLong();
	}

}
