package dev.laplap.schema;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * DB-03: every SELECT and UPDATE in the MyBatis mappers filters {@code deleted_at IS NULL}, and no
 * mapper uses {@code DELETE} (4장 규칙 3) or {@code ${}} (SEC-07). A statement that really must skip
 * the filter (e.g. notifications, T0004-03) carries the comment {@code <!-- soft-delete: exempt -->}.
 */
class MapperSoftDeleteTest {

	private static final Path MAPPERS = Path.of("src/main/resources/mapper");

	private static final Pattern STATEMENT = Pattern
			.compile("<(select|update|delete)\\s+id=\"([^\"]+)\"[^>]*>(.*?)</\\1>", Pattern.DOTALL);

	@Test
	void everyStatementFiltersSoftDeletedRows() throws IOException {
		List<String> violations = new ArrayList<>();
		int checked = 0;
		try (Stream<Path> files = Files.walk(MAPPERS)) {
			for (Path file : files.filter(p -> p.toString().endsWith(".xml")).toList()) {
				String xml = Files.readString(file);
				assertThat(xml).as(file + " must use #{} only (SEC-07)").doesNotContain("${");
				Matcher m = STATEMENT.matcher(xml);
				while (m.find()) {
					checked++;
					String where = file.getFileName() + "#" + m.group(2);
					String sql = m.group(3);
					if (m.group(1).equals("delete")) {
						violations.add(where + ": physical DELETE");
					}
					else if (!sql.contains("soft-delete: exempt")
							&& !sql.replaceAll("\\s+", " ").contains("deleted_at IS NULL")) {
						violations.add(where + ": missing deleted_at IS NULL");
					}
				}
			}
		}
		assertThat(checked).isPositive();
		assertThat(violations).isEmpty();
	}

}
