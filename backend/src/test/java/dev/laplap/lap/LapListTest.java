package dev.laplap.lap;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static org.assertj.core.api.Assertions.assertThat;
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
import tools.jackson.databind.JsonNode;

/** Sidebar (SB-04) and View all (P0002) lists: ranges, filters and keyset cursors (COM-08). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapListTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void recentReturnsOnlyMyLiveLapsInRangeNewestFirst_SB04() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		Browser other = LapTestSupport.signedIn(mvc);
		long old = create(me, "Old", List.of()).get("id").asLong();
		jdbc.update("UPDATE laps SET created_at = ? WHERE id = ?", java.sql.Timestamp.from(Instant.now().minus(10, ChronoUnit.DAYS)), old);
		long a = create(me, "A", List.of()).get("id").asLong();
		long gone = create(me, "Gone", List.of()).get("id").asLong();
		remove(me, gone).andExpect(status().isNoContent());
		long b = create(me, "B", List.of()).get("id").asLong();
		create(other, "Not mine", List.of());

		Instant to = Instant.now().plus(1, ChronoUnit.MINUTES);
		Instant from = to.minus(7, ChronoUnit.DAYS);
		JsonNode res = read(me.get("/api/laps/recent?from={f}&to={t}", from.toString(), to.toString())
				.andExpect(status().isOk()));
		assertThat(res.get("items")).extracting(i -> i.get("id").asLong()).containsExactly(b, a);

		me.get("/api/laps/recent?from={f}&to={t}", to.toString(), from.toString()).andExpect(status().isBadRequest());
		me.get("/api/laps/recent?from=yesterday&to=today").andExpect(status().isBadRequest());
	}

	@Test
	void searchPagesWithCursorAndFilters_P0002() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		List<Long> ids = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			ids.add(create(me, "Lap " + i + (i % 2 == 0 ? " even" : ""), List.of()).get("id").asLong());
		}
		create(me, "100%_done!", List.of());
		setVisibility(me, ids.get(1), "PUBLISHED").andExpect(status().isOk());

		// Pages of 2 over 6 laps, newest first, no duplicates or gaps.
		List<Long> seen = new ArrayList<>();
		String cursor = null;
		int pages = 0;
		do {
			JsonNode page = read(me.get("/api/laps?size=2" + (cursor == null ? "" : "&cursor=" + cursor))
					.andExpect(status().isOk()));
			page.get("items").forEach(i -> seen.add(i.get("id").asLong()));
			cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asString();
			pages++;
		}
		while (cursor != null);
		assertThat(pages).isEqualTo(3);
		assertThat(seen).hasSize(6).doesNotHaveDuplicates();
		assertThat(seen.subList(1, 6)).containsExactlyElementsOf(ids.reversed());

		assertThat(read(me.get("/api/laps?title=even")).get("items")).hasSize(3);
		assertThat(read(me.get("/api/laps?title=EVEN")).get("items")).as("case-insensitive").hasSize(3);
		assertThat(read(me.get("/api/laps?title=%_")).get("items")).as("LIKE wildcards are literal").hasSize(1);
		assertThat(read(me.get("/api/laps?title=!")).get("items")).hasSize(1);
		assertThat(read(me.get("/api/laps?visibility=PUBLISHED")).get("items"))
				.extracting(i -> i.get("id").asLong()).containsExactly(ids.get(1));
		assertThat(read(me.get("/api/laps?visibility=PRIVATE")).get("items")).hasSize(5);

		Instant future = Instant.now().plus(1, ChronoUnit.DAYS);
		assertThat(read(me.get("/api/laps?from={f}", future.toString())).get("items")).isEmpty();
		assertThat(read(me.get("/api/laps?to={t}", future.toString())).get("items")).hasSize(6);

		me.get("/api/laps?cursor=@@@").andExpect(status().isBadRequest());
	}


	/** T0001-02: newest, oldest, or published first then newest; each pages with its own cursor. */
	@Test
	void myLapsSortByLatestOldestOrStatus_T0001_02() throws Exception {
		Browser me = LapTestSupport.signedIn(mvc);
		List<Long> ids = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			ids.add(create(me, "Lap " + i, LapTestSupport.items()).get("id").asLong());
		}
		setVisibility(me, ids.get(1), "PUBLISHED").andExpect(status().isOk());
		setVisibility(me, ids.get(3), "PUBLISHED").andExpect(status().isOk());

		assertThat(all(me, "OLDEST")).containsExactlyElementsOf(ids);
		assertThat(all(me, "LATEST")).containsExactlyElementsOf(ids.reversed());
		assertThat(all(me, "STATUS")).containsExactly(ids.get(3), ids.get(1), ids.get(4), ids.get(2), ids.get(0));
		me.get("/api/laps?sort=NEWEST").andExpect(status().isBadRequest());
	}

	/** Every page of one order, two rows at a time. */
	private static List<Long> all(Browser me, String sort) throws Exception {
		List<Long> seen = new ArrayList<>();
		String cursor = "";
		do {
			JsonNode page = read(me.get("/api/laps?size=2&sort=" + sort + "&cursor=" + cursor));
			page.get("items").forEach(i -> seen.add(i.get("id").asLong()));
			cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asString();
		}
		while (cursor != null);
		return seen;
	}

}
