package dev.laplap.community;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.download;
import static dev.laplap.community.CommunityTestSupport.ids;
import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;

/** M0007: the community list. Each test filters by its own publisher, so other tests' laps never interfere. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class CommunityListTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	/** {@code query} is {@code a=b&c=d} with raw (not URL-encoded) values, sent as request parameters. */
	private JsonNode list(Browser b, String query) throws Exception {
		MockHttpServletRequestBuilder request = MockMvcRequestBuilders.get("/api/community/laps");
		for (String pair : query.split("&")) {
			int eq = pair.indexOf('=');
			request.param(pair.substring(0, eq), pair.substring(eq + 1));
		}
		return read(b.perform(request).andExpect(status().isOk()));
	}

	@Test
	void onlyLivePublishedLapsAreListed_M0007_01() throws Exception {
		Browser alice = signedIn(mvc);
		String name = username(alice);
		long shown = published(alice, "Shown");
		create(alice, "Never published", items());
		long unpublished = published(alice, "Unpublished");
		setVisibility(alice, unpublished, "PRIVATE").andExpect(status().isOk());
		long deleted = published(alice, "Deleted");
		remove(alice, deleted).andExpect(status().isNoContent());

		Browser viewer = signedIn(mvc);
		JsonNode page = list(viewer, "publisher=" + name);
		assertThat(ids(page)).containsExactly(shown);
		JsonNode row = page.get("items").get(0);
		assertThat(row.get("title").asString()).isEqualTo("Shown");
		assertThat(row.get("author").get("username").asString()).isEqualTo(name);
		assertThat(row.get("publishedAt").asString()).endsWith("Z");
		assertThat(row.has("likeCount") && row.has("commentCount") && row.has("downloadCount")).isTrue();
		assertThat(page.get("nextCursor").isNull()).isTrue();
	}

	@Test
	void sortsByCounterThenNewestFirst_M0007_03() throws Exception {
		Browser alice = signedIn(mvc);
		String name = username(alice);
		long l1 = published(alice, "L1");
		long l2 = published(alice, "L2");
		long l3 = published(alice, "L3");
		Browser bob = signedIn(mvc);
		Browser carol = signedIn(mvc);
		like(bob, l1).andExpect(status().isOk());
		like(carol, l1).andExpect(status().isOk());
		like(carol, l2).andExpect(status().isOk());
		comment(bob, l3, "one", null).andExpect(status().isCreated());
		comment(bob, l3, "two", null).andExpect(status().isCreated());
		download(bob, l2).andExpect(status().isCreated());

		Browser viewer = signedIn(mvc);
		assertThat(ids(list(viewer, "publisher=" + name))).containsExactly(l3, l2, l1);
		assertThat(ids(list(viewer, "publisher=" + name + "&sort=LATEST"))).containsExactly(l3, l2, l1);
		assertThat(ids(list(viewer, "publisher=" + name + "&sort=LIKES"))).containsExactly(l1, l2, l3);
		assertThat(ids(list(viewer, "publisher=" + name + "&sort=COMMENTS"))).containsExactly(l3, l2, l1);
		assertThat(ids(list(viewer, "publisher=" + name + "&sort=DOWNLOADS"))).containsExactly(l2, l3, l1);
	}

	@Test
	void cursorWalksEverySortWithoutGapsOrRepeats_COM08() throws Exception {
		Browser alice = signedIn(mvc);
		String name = username(alice);
		List<Long> laps = new ArrayList<>();
		for (int i = 0; i < 7; i++) {
			laps.add(published(alice, "Lap " + i));
		}
		// Many ties on purpose: likes 0/1/1/0/2/1/0.
		int[] likes = { 0, 1, 1, 0, 2, 1, 0 };
		Browser fan1 = signedIn(mvc);
		Browser fan2 = signedIn(mvc);
		for (int i = 0; i < laps.size(); i++) {
			if (likes[i] >= 1) {
				like(fan1, laps.get(i)).andExpect(status().isOk());
			}
			if (likes[i] >= 2) {
				like(fan2, laps.get(i)).andExpect(status().isOk());
			}
		}
		// Same published_at for two laps: the id decides.
		jdbc.update("UPDATE laps SET published_at = (SELECT p FROM (SELECT published_at p FROM laps WHERE id = ?) t) WHERE id = ?",
				laps.get(1), laps.get(2));

		for (String sort : List.of("LATEST", "LIKES", "COMMENTS", "DOWNLOADS")) {
			List<Long> all = ids(list(alice, "publisher=" + name + "&sort=" + sort + "&size=50"));
			assertThat(all).hasSize(7);
			List<Long> walked = new ArrayList<>();
			String cursor = null;
			do {
				JsonNode page = list(alice,
						"publisher=" + name + "&sort=" + sort + "&size=2" + (cursor == null ? "" : "&cursor=" + cursor));
				walked.addAll(ids(page));
				cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asString();
			}
			while (cursor != null);
			assertThat(walked).as(sort).isEqualTo(all);
		}
		assertThat(ids(list(alice, "publisher=" + name + "&sort=LIKES&size=50")).getFirst()).isEqualTo(laps.get(4));
	}

	@Test
	void filtersByTitlePublisherAndPublishedRange_M0007_02() throws Exception {
		Browser alice = signedIn(mvc);
		String name = username(alice);
		long percent = published(alice, "100% ready_now");
		long plain = published(alice, "100 ready now");
		Browser viewer = signedIn(mvc);

		assertThat(ids(list(viewer, "publisher=" + name + "&title=0%"))).containsExactly(percent);
		assertThat(ids(list(viewer, "publisher=" + name + "&title=y_n"))).containsExactly(percent);
		assertThat(ids(list(viewer, "publisher=" + name + "&title=READY"))).containsExactly(plain, percent);
		assertThat(ids(list(viewer, "publisher=@" + name.toUpperCase()))).containsExactly(plain, percent);
		assertThat(ids(list(viewer, "publisher=" + name + "x"))).isEmpty();

		Instant now = Instant.now();
		assertThat(ids(list(viewer, "publisher=" + name + "&from=" + now.minusSeconds(3600) + "&to="
				+ now.plusSeconds(3600)))).containsExactly(plain, percent);
		assertThat(ids(list(viewer, "publisher=" + name + "&from=" + now.plusSeconds(3600)))).isEmpty();
		assertThat(ids(list(viewer, "publisher=" + name + "&to=" + now.minusSeconds(3600)))).isEmpty();
	}

	@Test
	void badCursorOrSortIs400() throws Exception {
		Browser viewer = signedIn(mvc);
		viewer.get("/api/community/laps?cursor=nope").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("BAD_REQUEST"));
		viewer.get("/api/community/laps?sort=random").andExpect(status().isBadRequest());
	}

	@Test
	void signedOutIs401() throws Exception {
		new Browser(mvc).get("/api/community/laps").andExpect(status().isUnauthorized());
	}

	@Test
	void publisherMatchesPartOfTheUsernameLiterally_FIX_M0007_04() throws Exception {
		Browser alice = signedIn(mvc);
		String name = username(alice);
		long lap = published(alice, "Partial publisher");
		Browser viewer = signedIn(mvc);

		// Any part, any case, with or without @.
		assertThat(ids(list(viewer, "publisher=" + name.substring(2, name.length() - 2)))).contains(lap);
		assertThat(ids(list(viewer, "publisher=@" + name.substring(0, 6).toUpperCase()))).contains(lap);
		assertThat(ids(list(viewer, "publisher=" + name))).containsExactly(lap);
		// % and _ are matched literally, not as wildcards.
		assertThat(ids(list(viewer, "publisher=" + name.substring(0, 3) + "%" + name.substring(4)))).doesNotContain(lap);
		assertThat(ids(list(viewer, "publisher=" + name.substring(0, 3) + "!" + name.substring(4)))).doesNotContain(lap);
		String underscored = name.substring(0, 3) + "_" + name.substring(4);
		if (name.charAt(3) != '_') {
			assertThat(ids(list(viewer, "publisher=" + underscored))).doesNotContain(lap);
		}
	}

}
