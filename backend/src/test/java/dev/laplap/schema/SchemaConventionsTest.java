package dev.laplap.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.TestcontainersConfiguration;

/**
 * Verifies the schema-wide rules from REQUIREMENTS 4장 / 5.4 against the real Flyway migration.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@Transactional
class SchemaConventionsTest {

	private static final List<String> EXPECTED_TABLES = List.of("users", "laps", "lap_items", "lap_published_items",
			"play_histories", "play_history_items", "comments", "lap_likes", "lap_downloads", "follows", "notifications");

	@Autowired
	JdbcTemplate jdbc;

	private List<String> appTables() {
		return jdbc.queryForList("""
				SELECT table_name FROM information_schema.tables
				WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
				  AND table_name <> 'flyway_schema_history'
				""", String.class);
	}

	@Test
	void allDataModelTablesExist() {
		assertThat(appTables()).containsExactlyInAnyOrderElementsOf(EXPECTED_TABLES);
	}

	@Test
	void everyTableHasTimestampColumnsWithMillis_DB01() {
		for (String table : appTables()) {
			List<Map<String, Object>> columns = jdbc.queryForList("""
					SELECT column_name, column_type, is_nullable FROM information_schema.columns
					WHERE table_schema = DATABASE() AND table_name = ?
					  AND column_name IN ('created_at', 'updated_at', 'deleted_at')
					""", table);
			assertThat(columns).as("timestamp columns of %s", table).hasSize(3);
			for (Map<String, Object> col : columns) {
				assertThat(col.get("COLUMN_TYPE")).as("%s.%s", table, col.get("COLUMN_NAME"))
						.isEqualTo("datetime(3)");
				boolean nullable = "YES".equals(col.get("IS_NULLABLE"));
				assertThat(nullable).as("%s.%s nullable", table, col.get("COLUMN_NAME"))
						.isEqualTo("deleted_at".equals(col.get("COLUMN_NAME")));
			}
		}
	}

	@Test
	void everyTableUsesUtf8mb4_DB07() {
		List<Map<String, Object>> tables = jdbc.queryForList("""
				SELECT table_name, table_collation FROM information_schema.tables
				WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
				  AND table_name <> 'flyway_schema_history'
				""");
		assertThat(tables).isNotEmpty().allSatisfy(t ->
				assertThat(t.get("TABLE_COLLATION")).as("%s", t.get("TABLE_NAME")).isEqualTo("utf8mb4_0900_ai_ci"));
	}

	@Test
	void sessionTimeZoneIsUtc_TZ01() {
		String tz = jdbc.queryForObject("SELECT @@session.time_zone", String.class);
		assertThat(tz).isIn("+00:00", "UTC");
	}

	@Test
	void storesEmojiAndCjk_COM04() {
		insertUser("emoji_user");
		jdbc.update("INSERT INTO laps (user_id, title) SELECT id, ? FROM users WHERE username = 'emoji_user'",
				"면접 준비 🎤 準備");
		String title = jdbc.queryForObject("SELECT title FROM laps WHERE user_id = "
				+ "(SELECT id FROM users WHERE username = 'emoji_user')", String.class);
		assertThat(title).isEqualTo("면접 준비 🎤 準備");
	}

	@Test
	void usernameIsUniqueCaseInsensitivelyAmongLiveRows_DB04() {
		insertUser("alice");
		assertThatThrownBy(() -> insertUser("ALICE")).isInstanceOf(DuplicateKeyException.class);

		jdbc.update("UPDATE users SET deleted_at = UTC_TIMESTAMP(3) WHERE username = 'alice'");
		insertUser("alice");

		Integer live = jdbc.queryForObject(
				"SELECT COUNT(*) FROM users WHERE username = 'alice' AND deleted_at IS NULL", Integer.class);
		assertThat(live).isEqualTo(1);
	}

	@Test
	void likeIsUniquePerUserAndLap_DB04() {
		insertUser("liker");
		long userId = jdbc.queryForObject("SELECT id FROM users WHERE username = 'liker'", Long.class);
		jdbc.update("INSERT INTO laps (user_id, title) VALUES (?, 'New Lap')", userId);
		long lapId = jdbc.queryForObject("SELECT MAX(id) FROM laps", Long.class);

		jdbc.update("INSERT INTO lap_likes (lap_id, user_id) VALUES (?, ?)", lapId, userId);
		assertThatThrownBy(() -> jdbc.update("INSERT INTO lap_likes (lap_id, user_id) VALUES (?, ?)", lapId, userId))
				.isInstanceOf(DuplicateKeyException.class);
	}

	private void insertUser(String username) {
		jdbc.update("INSERT INTO users (username, password_hash, security_code_hash) VALUES (?, 'x', 'y')",
				username);
	}

}
