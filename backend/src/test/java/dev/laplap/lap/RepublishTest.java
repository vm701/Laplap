package dev.laplap.lap;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.detail;
import static dev.laplap.community.CommunityTestSupport.download;
import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.save;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;

/** FIX-M0005-09: saving a published lap changes only the working copy; re-publishing shows it to others. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class RepublishTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	private static ResultActions republish(Browser b, long id) throws Exception {
		return b.perform(post("/api/laps/{id}/republish", id));
	}

	private static List<String> contents(JsonNode lap) {
		return lap.get("items").valueStream().map(i -> i.get("content").asString()).toList();
	}

	private int notifications(long lapId, String type) {
		Integer n = jdbc.queryForObject(
				"SELECT COUNT(*) FROM notifications WHERE lap_id = ? AND type = ? AND deleted_at IS NULL",
				Integer.class, lapId, type);
		return n == null ? 0 : n;
	}

	@Test
	void savingAPublishedLapDoesNotChangeWhatOthersSee() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Morning", items(item(a, null, "Stretch", 60)));
		Browser bob = signedIn(mvc);

		List<Map<String, Object>> edited = items(item(a, null, "Stretch more", 90), item(key(), null, "Coffee", 30));
		JsonNode saved = read(save(alice, id, "Morning v2", 0, edited).andExpect(status().isOk()));
		assertThat(saved.get("hasUnpublishedChanges").asBoolean()).isTrue();
		assertThat(saved.get("title").asString()).isEqualTo("Morning v2");

		JsonNode seen = read(detail(bob, id).andExpect(status().isOk()));
		assertThat(seen.get("title").asString()).isEqualTo("Morning");
		assertThat(contents(seen)).containsExactly("Stretch");
		// The owner's C0002 also shows what others see.
		assertThat(contents(read(detail(alice, id)))).containsExactly("Stretch");
		// Community list and search use the published title.
		JsonNode list = read(bob.get("/api/community/laps?title=Morning v2"));
		assertThat(list.get("items").valueStream().map(n -> n.get("id").asLong()).toList()).doesNotContain(id);
		// A download copies the published copy.
		long copyId = read(download(bob, id).andExpect(status().isCreated())).get("copiedLapId").asLong();
		JsonNode copy = read(bob.get("/api/laps/{id}", copyId));
		assertThat(copy.get("title").asString()).isEqualTo("Morning");
		assertThat(contents(copy)).containsExactly("Stretch");
		// FIX-C0002-01: the editor's view of the copy names its source, by the title others see.
		assertThat(copy.get("source").get("available").asBoolean()).isTrue();
		assertThat(copy.get("source").get("title").asString()).isEqualTo("Morning");
		assertThat(copy.get("source").get("username").asString()).isEqualTo(username(alice));
		setVisibility(alice, id, "PRIVATE").andExpect(status().isOk());
		assertThat(read(bob.get("/api/laps/{id}", copyId)).get("source").get("available").asBoolean()).isFalse();
		assertThat(read(alice.get("/api/laps/{id}", id)).get("source").isNull()).isTrue();
	}

	@Test
	void republishShowsTheChangesAndKeepsLikesAndComments() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Evening", items(item(a, null, "Read", 60)));
		Browser bob = signedIn(mvc);
		follow(bob, username(alice)).andExpect(status().is2xxSuccessful());
		like(bob, id).andExpect(status().isOk());
		comment(bob, id, "Nice", null).andExpect(status().isCreated());
		read(download(bob, id).andExpect(status().isCreated()));
		assertThat(read(detail(bob, id)).get("download").get("state").asString()).isEqualTo("DOWNLOADED");

		save(alice, id, "Evening v2", 0, items(item(a, null, "Read twice", 60))).andExpect(status().isOk());
		assertThat(notifications(id, "FOLLOWEE_UPDATED")).isZero();
		// Not re-published yet: nothing changed for others, so there is nothing new to download.
		assertThat(read(detail(bob, id)).get("download").get("state").asString()).isEqualTo("DOWNLOADED");

		JsonNode after = read(republish(alice, id).andExpect(status().isOk())
				.andExpect(jsonPath("$.hasUnpublishedChanges").value(false)));
		assertThat(after.get("version").asInt()).isEqualTo(1);

		JsonNode seen = read(detail(bob, id));
		assertThat(seen.get("title").asString()).isEqualTo("Evening v2");
		assertThat(contents(seen)).containsExactly("Read twice");
		assertThat(seen.get("likeCount").asInt()).isEqualTo(1);
		assertThat(seen.get("commentCount").asInt()).isEqualTo(1);
		assertThat(seen.get("downloadCount").asInt()).isEqualTo(1);
		assertThat(seen.get("liked").asBoolean()).isTrue();
		assertThat(seen.get("download").get("state").asString()).isEqualTo("DOWNLOAD_AGAIN");
		JsonNode comments = read(bob.get("/api/laps/{id}/comments", id));
		assertThat(comments.get("items")).hasSize(1);
		// T0004-02: followers hear about it when it is re-published, not when it is saved.
		assertThat(notifications(id, "FOLLOWEE_UPDATED")).isEqualTo(1);

		// Re-publishing with nothing new changes nothing and notifies nobody.
		republish(alice, id).andExpect(status().isOk());
		assertThat(notifications(id, "FOLLOWEE_UPDATED")).isEqualTo(1);
	}

	@Test
	void publishingAgainAfterPrivateShowsTheSavedContent() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = published(alice, "Lunch", items(item(a, null, "Eat", 60)));
		setVisibility(alice, id, "PRIVATE").andExpect(status().isOk());
		save(alice, id, "Lunch", 0, items(item(a, null, "Eat slowly", 60))).andExpect(status().isOk());
		JsonNode privateLap = read(alice.get("/api/laps/{id}", id));
		assertThat(privateLap.get("hasUnpublishedChanges").asBoolean()).isFalse();
		setVisibility(alice, id, "PUBLISHED").andExpect(status().isOk());

		Browser bob = signedIn(mvc);
		assertThat(contents(read(detail(bob, id)))).containsExactly("Eat slowly");
		assertThat(read(alice.get("/api/laps/{id}", id)).get("hasUnpublishedChanges").asBoolean()).isFalse();
	}

	@Test
	void onlyTheOwnerCanRepublishAPublishedLap() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Mine");
		Browser bob = signedIn(mvc);
		republish(bob, id).andExpect(status().isNotFound());
		setVisibility(alice, id, "PRIVATE").andExpect(status().isOk());
		republish(alice, id).andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LAP_NOT_PUBLISHED"));
	}

}
