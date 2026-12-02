package dev.laplap.notification;

import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

/** RT-05: above the limit, follower notifications are made after commit, in batches, for every follower. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = { "app.notifications.fan-out-sync-limit=2", "app.notifications.batch-size=2" })
@AutoConfigureMockMvc
class FollowerFanOutTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void manyFollowersAreNotifiedAsynchronouslyInBatches_RT05() throws Exception {
		Browser alice = signedIn(mvc);
		List<Long> followers = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			Browser f = signedIn(mvc);
			follow(f, username(alice)).andExpect(status().isOk());
			followers.add(userId(f));
		}
		long lap = create(alice, "Big news", items()).get("id").asLong();
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());

		long deadline = System.currentTimeMillis() + 10_000;
		int made = 0;
		while (System.currentTimeMillis() < deadline) {
			made = jdbc.queryForObject(
					"SELECT COUNT(*) FROM notifications WHERE lap_id = ? AND type = 'FOLLOWEE_PUBLISHED'",
					Integer.class, lap);
			if (made == followers.size()) {
				break;
			}
			Thread.sleep(50);
		}
		assertThat(made).isEqualTo(followers.size());
		assertThat(jdbc.queryForList("SELECT recipient_id FROM notifications WHERE lap_id = ? ORDER BY recipient_id",
				Long.class, lap)).containsExactlyElementsOf(followers);
	}

}
