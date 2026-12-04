package dev.laplap.community;

import static dev.laplap.community.CommunityTestSupport.detail;
import static dev.laplap.community.CommunityTestSupport.download;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.save;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import tools.jackson.databind.JsonNode;

/** C0002-05: download = copy into my laps; only the first download of a user counts (TEST-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class DownloadTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	CommunityService community;

	private static void republish(Browser b, long id) throws Exception {
		b.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
			.post("/api/laps/{id}/republish", id)).andExpect(status().isOk());
	}

	private static Map<String, Object> colored(String key, String parentKey, String content, int sec) {
		Map<String, Object> m = item(key, parentKey, content, sec);
		m.put("bgColor", "#112233");
		m.put("textColor", "#FFEEDD");
		return m;
	}

	@Test
	void downloadCopiesTitleItemsAndColorsIntoAPrivateLap_C0002_05() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Interview prep",
				items(colored(a, null, "Intro 👋", 60), colored(key(), a, "Why us", 30), item(key(), null, "Q&A", 0)));
		Browser bob = signedIn(mvc);

		JsonNode res = read(download(bob, id).andExpect(status().isCreated())
				.andExpect(jsonPath("$.downloadCount").value(1))
				.andExpect(jsonPath("$.downloadState").value("DOWNLOADED")));
		long copyId = res.get("copiedLapId").asLong();

		JsonNode copy = read(bob.get("/api/laps/{id}", copyId).andExpect(status().isOk()));
		assertThat(copy.get("title").asString()).isEqualTo("Interview prep");
		assertThat(copy.get("visibility").asString()).isEqualTo("PRIVATE");
		assertThat(copy.get("sourceLapId").asLong()).isEqualTo(id);
		JsonNode its = copy.get("items");
		assertThat(its).hasSize(3);
		assertThat(its.get(0).get("content").asString()).isEqualTo("Intro 👋");
		assertThat(its.get(0).get("bgColor").asString()).isEqualTo("#112233");
		assertThat(its.get(1).get("textColor").asString()).isEqualTo("#FFEEDD");
		assertThat(its.get(1).get("parentKey").asString()).isEqualTo(its.get(0).get("key").asString())
				.isNotEqualTo(a);
		assertThat(its.get(2).get("durationSec").asInt()).isZero();

		JsonNode d = read(detail(bob, id)).get("download");
		assertThat(d.get("state").asString()).isEqualTo("DOWNLOADED");
		assertThat(d.get("copyLapId").asLong()).isEqualTo(copyId);
		download(bob, id).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ALREADY_DOWNLOADED"));
		assertThat(downloadCount(id)).isEqualTo(1);
	}

	@Test
	void changedOriginalOffersDownloadAgainWithoutCounting_C0002_05() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Tasks", items(item(a, null, "One", 60)));
		Browser bob = signedIn(mvc);
		long first = read(download(bob, id)).get("copiedLapId").asLong();

		// A visibility change or a reaction is not a content change.
		Browser carol = signedIn(mvc);
		CommunityTestSupport.like(carol, id).andExpect(status().isOk());
		assertThat(state(bob, id)).isEqualTo("DOWNLOADED");

		int version = read(alice.get("/api/laps/{id}", id)).get("version").asInt();
		Thread.sleep(5);
		save(alice, id, "Tasks v2", version, items(item(a, null, "One", 60), item(key(), null, "Two", 30)))
				.andExpect(status().isOk());
		// FIX-M0005-09: a saved change is not the original's change until it is re-published.
		assertThat(state(bob, id)).isEqualTo("DOWNLOADED");
		republish(alice, id);
		assertThat(state(bob, id)).isEqualTo("DOWNLOAD_AGAIN");

		long second = read(download(bob, id).andExpect(status().isCreated())
				.andExpect(jsonPath("$.downloadCount").value(1))).get("copiedLapId").asLong();
		assertThat(second).isNotEqualTo(first);
		assertThat(read(bob.get("/api/laps/{id}", second)).get("items")).hasSize(2);
		// The first copy did not change by itself.
		assertThat(read(bob.get("/api/laps/{id}", first)).get("items")).hasSize(1);
		assertThat(state(bob, id)).isEqualTo("DOWNLOADED");
		assertThat(downloadCount(id)).isEqualTo(1);
	}

	/**
	 * C0002-05 (DECISIONS M6): "changed" is measured against the newest copy that still exists. Copy A of v1,
	 * copy B of v2, B deleted: only the outdated A is left, so the button offers the update again.
	 */
	@Test
	void deletingTheNewestCopyComparesWithTheNewestLiveCopy_C0002_05() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Tasks", items(item(a, null, "One", 60)));
		Browser bob = signedIn(mvc);
		long copyA = read(download(bob, id)).get("copiedLapId").asLong();

		int version = read(alice.get("/api/laps/{id}", id)).get("version").asInt();
		Thread.sleep(5);
		save(alice, id, "Tasks v2", version, items(item(a, null, "One v2", 60))).andExpect(status().isOk());
		republish(alice, id);
		Thread.sleep(5);
		long copyB = read(download(bob, id).andExpect(status().isCreated())).get("copiedLapId").asLong();
		assertThat(state(bob, id)).isEqualTo("DOWNLOADED");

		remove(bob, copyB).andExpect(status().isNoContent());
		JsonNode d = read(detail(bob, id)).get("download");
		assertThat(d.get("state").asString()).isEqualTo("DOWNLOAD_AGAIN");
		assertThat(d.get("copyLapId").asLong()).isEqualTo(copyA);

		download(bob, id).andExpect(status().isCreated()).andExpect(jsonPath("$.downloadCount").value(1));
		assertThat(state(bob, id)).isEqualTo("DOWNLOADED");
		assertThat(downloadCount(id)).isEqualTo(1);
	}

	@Test
	void deletingCopiesAllowsDownloadingAgainWithoutCounting_C0002_05_DEL05() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Reusable");
		Browser bob = signedIn(mvc);
		long copy = read(download(bob, id)).get("copiedLapId").asLong();
		remove(bob, copy).andExpect(status().isNoContent());

		assertThat(state(bob, id)).isEqualTo("DOWNLOAD");
		JsonNode res = read(download(bob, id).andExpect(status().isCreated()));
		assertThat(res.get("downloadCount").asInt()).isEqualTo(1);
		// The record of the deleted copy stays: it is what makes the first download count only once.
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM lap_downloads WHERE source_lap_id = ? AND user_id = ? AND deleted_at IS NULL",
				Integer.class, id, userId(bob))).isEqualTo(2);

		// DEL-05: the copy outlives the original.
		long copy2 = res.get("copiedLapId").asLong();
		remove(alice, id).andExpect(status().isNoContent());
		bob.get("/api/laps/{id}", copy2).andExpect(status().isOk());
	}

	@Test
	void ownOrHiddenLapsCannotBeDownloaded_C0002_02() throws Exception {
		Browser alice = signedIn(mvc);
		long mine = published(alice, "Mine");
		download(alice, mine).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("OWN_LAP"));
		long hidden = create(alice, "Private", items()).get("id").asLong();
		Browser bob = signedIn(mvc);
		download(bob, hidden).andExpect(status().isNotFound());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM laps WHERE source_lap_id IN (?, ?)", Integer.class,
				mine, hidden)).isZero();
	}

	@Test
	void concurrentDownloadsCountEachUserOnce_DB05() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Hot");
		long bob = userId(signedIn(mvc));
		List<Long> others = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			others.add(userId(signedIn(mvc)));
		}

		List<Callable<Object>> tasks = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			tasks.add(() -> community.download(bob, id));
		}
		others.forEach(u -> tasks.add(() -> community.download(u, id)));
		List<Future<Object>> results = LikeTest.runTogether(tasks);

		int conflicts = 0;
		for (Future<Object> f : results.subList(0, 6)) {
			try {
				f.get();
			}
			catch (ExecutionException ex) {
				assertThat(ex.getCause()).isInstanceOf(ApiException.class);
				assertThat(((ApiException) ex.getCause()).errorCode()).isEqualTo(ErrorCode.ALREADY_DOWNLOADED);
				conflicts++;
			}
		}
		assertThat(conflicts).isEqualTo(5);
		assertThat(downloadCount(id)).isEqualTo(6);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM laps WHERE source_lap_id = ? AND user_id = ?",
				Integer.class, id, bob)).isEqualTo(1);
	}

	private String state(Browser b, long id) throws Exception {
		return read(detail(b, id)).get("download").get("state").asString();
	}

	private int downloadCount(long id) {
		return jdbc.queryForObject("SELECT download_count FROM laps WHERE id = ?", Integer.class, id);
	}

}
