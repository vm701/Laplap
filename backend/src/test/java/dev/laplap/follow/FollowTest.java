package dev.laplap.follow;

import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.follow.FollowTestSupport.unfollow;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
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
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.Concurrently;
import tools.jackson.databind.JsonNode;

/** C0003-02, T0002, T0003: follows are one reactivated row per pair (DB-04), counted exactly (TEST-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class FollowTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	FollowService follows;

	@Test
	void followUnfollowAndFollowAgainKeepOneRow_C0003_02_DB04() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		String a = username(alice);

		follow(bob, a).andExpect(status().isOk())
			.andExpect(jsonPath("$.following").value(true))
			.andExpect(jsonPath("$.followerCount").value(1))
			.andExpect(jsonPath("$.followingCount").value(0));
		// Idempotent.
		follow(bob, a.toUpperCase()).andExpect(jsonPath("$.followerCount").value(1));
		unfollow(bob, a).andExpect(jsonPath("$.following").value(false)).andExpect(jsonPath("$.followerCount").value(0));
		unfollow(bob, a).andExpect(status().isOk()).andExpect(jsonPath("$.followerCount").value(0));

		jdbc.update("UPDATE follows SET followed_at = ? WHERE follower_id = ?",
				Timestamp.valueOf("2026-01-01 00:00:00"), userId(bob));
		follow(bob, a).andExpect(jsonPath("$.following").value(true)).andExpect(jsonPath("$.followerCount").value(1));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM follows WHERE follower_id = ?", Integer.class,
				userId(bob))).isEqualTo(1);
		// A follow that starts again moves to the top of the lists.
		assertThat(jdbc.queryForObject("SELECT followed_at > '2026-06-01' FROM follows WHERE follower_id = ?",
				Boolean.class, userId(bob))).isTrue();
	}

	@Test
	void nobodyFollowsThemselvesOrAMissingUser_C0003_02() throws Exception {
		Browser alice = signedIn(mvc);
		follow(alice, username(alice)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("CANNOT_FOLLOW_SELF"));
		follow(alice, "nobody_here_404").andExpect(status().isNotFound());
		unfollow(alice, "nobody_here_404").andExpect(status().isNotFound());
	}

	@Test
	void followingAndFollowersListLatestFirstWithFollowBackState_T0002_T0003() throws Exception {
		Browser me = signedIn(mvc);
		String meName = username(me);
		List<Browser> others = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			Browser other = signedIn(mvc);
			others.add(other);
			follow(other, meName).andExpect(status().isOk());
		}
		// I follow back the second one only.
		follow(me, username(others.get(1))).andExpect(status().isOk());

		JsonNode followers = read(me.get("/api/me/followers?size=2"));
		assertThat(followers.get("items")).hasSize(2);
		assertThat(followers.get("items").get(0).get("user").get("username").asString())
			.isEqualTo(username(others.get(2)));
		assertThat(followers.get("items").get(0).get("following").asBoolean()).isFalse();
		assertThat(followers.get("items").get(1).get("following").asBoolean()).isTrue();
		String cursor = followers.get("nextCursor").asString();
		JsonNode rest = read(me.get("/api/me/followers?size=2&cursor=" + cursor));
		assertThat(rest.get("items")).hasSize(1);
		assertThat(rest.get("nextCursor").isNull()).isTrue();

		JsonNode following = read(me.get("/api/me/following"));
		assertThat(following.get("items")).hasSize(1);
		assertThat(following.get("items").get(0).get("following").asBoolean()).isTrue();
		assertThat(following.get("items").get(0).get("followedAt").asString()).endsWith("Z");

		me.get("/api/users/{u}", meName).andExpect(jsonPath("$.followerCount").value(3))
			.andExpect(jsonPath("$.followingCount").value(1))
			.andExpect(jsonPath("$.me").value(true));
	}

	/** TEST-02: concurrent follow requests leave one row, one follower and one notification. */
	@Test
	void concurrentFollowsCountOnce_DB05() throws Exception {
		Browser alice = signedIn(mvc);
		long aliceId = userId(alice);
		String a = username(alice);
		long bob = userId(signedIn(mvc));

		List<Callable<Object>> tasks = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			boolean on = i % 5 != 4;
			tasks.add(() -> on ? follows.follow(bob, a) : follows.unfollow(bob, a));
		}
		Concurrently.run(tasks);
		follows.follow(bob, a);

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM follows WHERE follower_id = ? AND followee_id = ?",
				Integer.class, bob, aliceId)).isEqualTo(1);
		assertThat(read(alice.get("/api/users/{u}", a)).get("followerCount").asInt()).isEqualTo(1);
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM notifications WHERE recipient_id = ? AND type = 'NEW_FOLLOWER'", Integer.class,
				aliceId)).isEqualTo(1);
	}

}
