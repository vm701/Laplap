package dev.laplap.notification;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.unlike;
import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.follow.FollowTestSupport.unfollow;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.save;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.Concurrently;
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.community.CommunityService;

/** T0004-02/03: which actions notify whom, never yourself, and without duplicates (TEST-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class NotificationRulesTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	CommunityService community;

	@Test
	void followersHearAboutPublishingOncePerLap_FOLLOWEE_PUBLISHED() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		Browser carol = signedIn(mvc);
		follow(bob, username(alice)).andExpect(status().isOk());
		follow(carol, username(alice)).andExpect(status().isOk());
		unfollow(carol, username(alice)).andExpect(status().isOk());

		long lap = create(alice, "Talk", items()).get("id").asLong();
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());
		// Already published, unpublished and published again: still one.
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());
		setVisibility(alice, lap, "PRIVATE").andExpect(status().isOk());
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());

		assertThat(count(bob, "FOLLOWEE_PUBLISHED")).isEqualTo(1);
		assertThat(count(carol, "FOLLOWEE_PUBLISHED")).isZero();
		assertThat(count(alice, "FOLLOWEE_PUBLISHED")).isZero();
		assertThat(jdbc.queryForObject("SELECT actor_id FROM notifications WHERE recipient_id = ?", Long.class,
				userId(bob))).isEqualTo(userId(alice));
	}

	@Test
	void republishedChangesNotifyAtMostHourly_FOLLOWEE_UPDATED() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		follow(bob, username(alice)).andExpect(status().isOk());
		String a = key();
		long lap = create(alice, "Plan", items(item(a, null, "One", 60))).get("id").asLong();

		// Private laps and re-publishes that change nothing notify nobody.
		save(alice, lap, "Plan v1", 0, items(item(a, null, "One", 60))).andExpect(status().isOk());
		assertThat(count(bob, "FOLLOWEE_UPDATED")).isZero();
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());
		republish(alice, lap).andExpect(status().isOk());
		assertThat(count(bob, "FOLLOWEE_UPDATED")).isZero();

		// FIX-M0005-09: saving alone tells nobody; the re-publish does (at most hourly).
		save(alice, lap, "Plan v2", 1, items(item(a, null, "One", 60))).andExpect(status().isOk());
		assertThat(count(bob, "FOLLOWEE_UPDATED")).isZero();
		republish(alice, lap).andExpect(status().isOk());
		save(alice, lap, "Plan v3", 2, items(item(a, null, "One", 60))).andExpect(status().isOk());
		republish(alice, lap).andExpect(status().isOk());
		assertThat(count(bob, "FOLLOWEE_UPDATED")).isEqualTo(1);

		jdbc.update("UPDATE notifications SET created_at = created_at - INTERVAL 61 MINUTE "
				+ "WHERE lap_id = ? AND type = 'FOLLOWEE_UPDATED'", lap);
		save(alice, lap, "Plan v4", 3, items(item(a, null, "One", 60))).andExpect(status().isOk());
		republish(alice, lap).andExpect(status().isOk());
		assertThat(count(bob, "FOLLOWEE_UPDATED")).isEqualTo(2);
	}

	private static org.springframework.test.web.servlet.ResultActions republish(Browser b, long id) throws Exception {
		return b.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
			.post("/api/laps/{id}/republish", id));
	}

	@Test
	void commentsNotifyTheOwnerTheRootAuthorAndTheMentionedUserOnce_LAP_COMMENTED_COMMENT_REPLIED()
			throws Exception {
		Browser alice = signedIn(mvc);
		Browser carol = signedIn(mvc);
		Browser dave = signedIn(mvc);
		long lap = published(alice, "Lap");

		// Owner's own comment: nothing.
		long ownRoot = read(comment(alice, lap, "welcome", null)).get("id").asLong();
		assertThat(count(alice, null)).isZero();

		long carolRoot = read(comment(carol, lap, "nice", null)).get("id").asLong();
		assertThat(count(alice, "LAP_COMMENTED")).isEqualTo(1);

		long daveReply = read(comment(dave, lap, "agreed", carolRoot)).get("id").asLong();
		assertThat(count(carol, "COMMENT_REPLIED")).isEqualTo(1);
		assertThat(count(alice, "LAP_COMMENTED")).isEqualTo(2);

		// The owner answers dave's reply: dave is mentioned, carol's root got a reply, the owner gets nothing.
		comment(alice, lap, "thanks", daveReply).andExpect(status().isCreated());
		assertThat(count(dave, "COMMENT_REPLIED")).isEqualTo(1);
		assertThat(count(carol, "COMMENT_REPLIED")).isEqualTo(2);
		assertThat(count(alice, null)).isEqualTo(2);

		// A reply to the owner's own root: the owner gets one COMMENT_REPLIED, not also LAP_COMMENTED.
		comment(dave, lap, "hello", ownRoot).andExpect(status().isCreated());
		assertThat(count(alice, "COMMENT_REPLIED")).isEqualTo(1);
		assertThat(count(alice, "LAP_COMMENTED")).isEqualTo(2);

		// Answering yourself notifies nobody new but the owner.
		comment(dave, lap, "and more", daveReply).andExpect(status().isCreated());
		assertThat(count(dave, null)).isEqualTo(1);
		assertThat(count(carol, "COMMENT_REPLIED")).isEqualTo(3);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE comment_id IS NOT NULL AND "
				+ "lap_id = ?", Integer.class, lap)).isEqualTo(count(alice, null) + count(carol, null)
						+ count(dave, null));
	}

	@Test
	void likesNotifyOncePerUserAndLapEvenWhenRepeated_LAP_LIKED() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		long lap = published(alice, "Liked");
		like(bob, lap).andExpect(status().isOk());
		unlike(bob, lap).andExpect(status().isOk());
		like(bob, lap).andExpect(status().isOk());
		assertThat(count(alice, "LAP_LIKED")).isEqualTo(1);

		long bobId = userId(bob);
		List<Callable<Object>> tasks = new ArrayList<>();
		long second = published(alice, "Hot");
		for (int i = 0; i < 12; i++) {
			boolean on = i % 3 != 2;
			tasks.add(() -> community.setLiked(bobId, second, on));
		}
		Concurrently.run(tasks);
		community.setLiked(bobId, second, true);
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM notifications WHERE lap_id = ? AND type = 'LAP_LIKED'", Integer.class, second))
			.isEqualTo(1);
	}

	@Test
	void followingAgainDoesNotNotifyAgain_NEW_FOLLOWER() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		follow(bob, username(alice)).andExpect(status().isOk());
		unfollow(bob, username(alice)).andExpect(status().isOk());
		follow(bob, username(alice)).andExpect(status().isOk());
		assertThat(count(alice, "NEW_FOLLOWER")).isEqualTo(1);
		assertThat(count(bob, null)).isZero();
	}

	private int count(Browser b, String type) throws Exception {
		long id = userId(b);
		if (type == null) {
			return jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE recipient_id = ?", Integer.class, id);
		}
		return jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE recipient_id = ? AND type = ?",
				Integer.class, id, type);
	}

}
