package dev.laplap.community;

import static dev.laplap.community.CommunityTestSupport.detail;
import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.unlike;
import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** C0002-04: likes toggle per user, the counter always matches the live like rows (DB-04, DB-05). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LikeTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	CommunityService community;

	@Test
	void likeIsIdempotentAndReactivatesTheSameRow_C0002_04_DB04() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Likeable");
		Browser bob = signedIn(mvc);

		like(bob, id).andExpect(status().isOk()).andExpect(jsonPath("$.liked").value(true))
				.andExpect(jsonPath("$.likeCount").value(1));
		like(bob, id).andExpect(jsonPath("$.likeCount").value(1));
		assertThat(read(detail(bob, id)).get("liked").asBoolean()).isTrue();
		unlike(bob, id).andExpect(status().isOk()).andExpect(jsonPath("$.liked").value(false))
				.andExpect(jsonPath("$.likeCount").value(0));
		unlike(bob, id).andExpect(jsonPath("$.likeCount").value(0));
		like(bob, id).andExpect(jsonPath("$.likeCount").value(1));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM lap_likes WHERE lap_id = ? AND user_id = ?",
				Integer.class, id, userId(bob))).isEqualTo(1);
		assertThat(read(detail(alice, id)).get("likeCount").asInt()).isEqualTo(1);
	}

	@Test
	void ownLapCannotBeLikedAndHiddenLapsAre404_C0002_02() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Mine");
		like(alice, id).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("OWN_LAP"));

		Browser bob = signedIn(mvc);
		long hidden = create(alice, "Private", items()).get("id").asLong();
		like(bob, hidden).andExpect(status().isNotFound());
		like(bob, 987654321L).andExpect(status().isNotFound());
		remove(alice, id).andExpect(status().isNoContent());
		like(bob, id).andExpect(status().isNotFound());
	}

	@Test
	void likesSurviveUnpublishing_D11() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Comes back");
		Browser bob = signedIn(mvc);
		like(bob, id).andExpect(status().isOk());

		setVisibility(alice, id, "PRIVATE").andExpect(status().isOk());
		unlike(bob, id).andExpect(status().isNotFound());
		setVisibility(alice, id, "PUBLISHED").andExpect(status().isOk());
		assertThat(read(detail(bob, id)).get("liked").asBoolean()).isTrue();
		assertThat(read(detail(bob, id)).get("likeCount").asInt()).isEqualTo(1);
	}

	@Test
	void concurrentLikesKeepTheCounterExact_DB05() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Popular");
		List<Long> fans = new ArrayList<>();
		for (int i = 0; i < 8; i++) {
			fans.add(userId(signedIn(mvc)));
		}

		// Many users at once, then the same users toggling like/unlike at random, many times at once.
		runTogether(fans.stream().<Callable<Object>>map(u -> () -> community.setLiked(u, id, true)).toList());
		assertThat(likeCount(id)).isEqualTo(8).isEqualTo(liveLikes(id));

		List<Callable<Object>> toggles = new ArrayList<>();
		for (int i = 0; i < 64; i++) {
			long u = fans.get(i % fans.size());
			boolean on = ThreadLocalRandom.current().nextBoolean();
			toggles.add(() -> community.setLiked(u, id, on));
		}
		runTogether(toggles);
		assertThat(likeCount(id)).isEqualTo(liveLikes(id));
	}

	private int likeCount(long id) {
		return jdbc.queryForObject("SELECT like_count FROM laps WHERE id = ?", Integer.class, id);
	}

	private int liveLikes(long id) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM lap_likes WHERE lap_id = ? AND deleted_at IS NULL",
				Integer.class, id);
	}

	static List<Future<Object>> runTogether(List<Callable<Object>> tasks) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			CountDownLatch start = new CountDownLatch(1);
			List<Future<Object>> futures = new ArrayList<>();
			for (Callable<Object> task : tasks) {
				futures.add(pool.submit(() -> {
					start.await();
					return task.call();
				}));
			}
			start.countDown();
			for (Future<Object> f : futures) {
				try {
					f.get();
				}
				catch (java.util.concurrent.ExecutionException ignored) {
					// Callers check the outcome they expect (e.g. 409 for repeated downloads).
				}
			}
			return futures;
		}
		finally {
			pool.shutdown();
		}
	}

}
