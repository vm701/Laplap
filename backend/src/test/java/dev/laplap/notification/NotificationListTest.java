package dev.laplap.notification;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;

/** T0004-01/03/05: the list says what happened to each target; opening the tab reads everything. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class NotificationListTest {

	@Autowired
	MockMvc mvc;

	@Test
	void notificationsAreNewestFirstWithActorLapAndCommentPreview_T0004_01() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		long lap = published(alice, "Interview prep");
		like(bob, lap).andExpect(status().isOk());
		String longText = "가".repeat(130);
		comment(bob, lap, longText, null).andExpect(status().isCreated());

		JsonNode page = read(alice.get("/api/notifications"));
		JsonNode newest = page.get("items").get(0);
		assertThat(newest.get("type").asString()).isEqualTo("LAP_COMMENTED");
		assertThat(newest.get("read").asBoolean()).isFalse();
		assertThat(newest.get("actor").get("username").asString()).isEqualTo(username(bob));
		assertThat(newest.get("lap").get("title").asString()).isEqualTo("Interview prep");
		assertThat(newest.get("lap").get("state").asString()).isEqualTo("AVAILABLE");
		String preview = newest.get("comment").get("preview").asString();
		assertThat(preview).startsWith("가".repeat(120)).endsWith("…").hasSize(121);
		assertThat(page.get("items").get(1).get("type").asString()).isEqualTo("LAP_LIKED");
		assertThat(page.get("items").get(1).get("comment").isNull()).isTrue();

		// Nobody sees someone else's notifications.
		assertThat(read(bob.get("/api/notifications")).get("items")).isEmpty();
	}

	@Test
	void targetsThatAreGoneOrHiddenAreReportedNotHidden_T0004_03_DEL06() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		follow(bob, username(alice)).andExpect(status().isOk());
		long hidden = published(alice, "Soon private");
		long deleted = published(alice, "Soon deleted");
		setVisibility(alice, hidden, "PRIVATE").andExpect(status().isOk());
		remove(alice, deleted).andExpect(status().isNoContent());

		JsonNode items = read(bob.get("/api/notifications")).get("items");
		assertThat(items).hasSize(2);
		JsonNode deletedLap = items.get(0).get("lap");
		assertThat(deletedLap.get("id").asLong()).isEqualTo(deleted);
		assertThat(deletedLap.get("state").asString()).isEqualTo("DELETED");
		assertThat(deletedLap.get("title").isNull()).isTrue();
		JsonNode hiddenLap = items.get(1).get("lap");
		assertThat(hiddenLap.get("state").asString()).isEqualTo("UNAVAILABLE");
		assertThat(hiddenLap.get("title").isNull()).isTrue();

		// My own lap stays available to me even when private, with its title.
		long mine = published(bob, "Mine");
		like(alice, mine).andExpect(status().isOk());
		setVisibility(bob, mine, "PRIVATE").andExpect(status().isOk());
		JsonNode liked = read(bob.get("/api/notifications")).get("items").get(0).get("lap");
		assertThat(liked.get("state").asString()).isEqualTo("AVAILABLE");
		assertThat(liked.get("title").asString()).isEqualTo("Mine");
		setVisibility(bob, mine, "PUBLISHED").andExpect(status().isOk());

		// A deleted comment keeps its notification, without the text.
		long c = read(comment(alice, mine, "secret words", null)).get("id").asLong();
		alice.perform(delete("/api/comments/{id}", c)).andExpect(status().isNoContent());
		JsonNode commented = read(bob.get("/api/notifications")).get("items").get(0).get("comment");
		assertThat(commented.get("deleted").asBoolean()).isTrue();
		assertThat(commented.get("preview").isNull()).isTrue();
	}

	@Test
	void openingTheTabReadsEverything_T0004_05() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		long lap = published(alice, "Count me");
		like(bob, lap).andExpect(status().isOk());
		follow(bob, username(alice)).andExpect(status().isOk());
		alice.get("/api/notifications/unread-count").andExpect(jsonPath("$.count").value(2));

		alice.perform(post("/api/notifications/read")).andExpect(status().isNoContent());
		alice.get("/api/notifications/unread-count").andExpect(jsonPath("$.count").value(0));
		assertThat(read(alice.get("/api/notifications")).get("items").get(0).get("read").asBoolean()).isTrue();
		// Idempotent.
		alice.perform(post("/api/notifications/read")).andExpect(status().isNoContent());
	}

	@Test
	void pagesUseACursor_COM08() throws Exception {
		Browser alice = signedIn(mvc);
		for (int i = 0; i < 3; i++) {
			follow(signedIn(mvc), username(alice)).andExpect(status().isOk());
		}
		JsonNode first = read(alice.get("/api/notifications?size=2"));
		assertThat(first.get("items")).hasSize(2);
		JsonNode second = read(alice.get("/api/notifications?size=2&cursor=" + first.get("nextCursor").asString()));
		assertThat(second.get("items")).hasSize(1);
		assertThat(second.get("items").get(0).get("id").asLong())
			.isLessThan(first.get("items").get(1).get("id").asLong());
		alice.get("/api/notifications?cursor=%%%").andExpect(status().isBadRequest());
	}

}
