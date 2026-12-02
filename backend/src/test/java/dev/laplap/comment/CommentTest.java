package dev.laplap.comment;

import static dev.laplap.community.CommunityTestSupport.comment;
import static dev.laplap.community.CommunityTestSupport.detail;
import static dev.laplap.community.CommunityTestSupport.ids;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import tools.jackson.databind.JsonNode;

/** C0002-06: two-level comments with @mentions, author-only edit/delete, counters and cursors. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class CommentTest {

	@Autowired
	MockMvc mvc;

	private static long post(Browser b, long lapId, String content, Long parentId) throws Exception {
		return read(comment(b, lapId, content, parentId).andExpect(status().isCreated())).get("id").asLong();
	}

	private static JsonNode list(Browser b, long lapId, String query) throws Exception {
		return read(b.get("/api/laps/" + lapId + "/comments" + query).andExpect(status().isOk()));
	}

	private static ResultActions edit(Browser b, long id, String content) throws Exception {
		return b.perform(patch("/api/comments/{id}", id).contentType(MediaType.APPLICATION_JSON)
				.content("{\"content\":\"" + content + "\"}"));
	}

	private static int commentCount(Browser b, long lapId) throws Exception {
		return read(detail(b, lapId)).get("commentCount").asInt();
	}

	@Test
	void repliesStayTwoLevelsDeepAndMentionTheRepliedUser_C0002_06() throws Exception {
		Browser alice = signedIn(mvc);
		long lap = published(alice, "Talk");
		Browser bob = signedIn(mvc);
		Browser carol = signedIn(mvc);

		JsonNode root = read(comment(bob, lap, "  Great lap  ", null).andExpect(status().isCreated()));
		long rootId = root.get("id").asLong();
		assertThat(root.get("content").asString()).isEqualTo("Great lap");
		assertThat(root.get("parentId").isNull()).isTrue();
		assertThat(root.get("mine").asBoolean()).isTrue();
		assertThat(root.get("replyCount").asInt()).isZero();
		assertThat(root.get("author").get("username").asString()).isEqualTo(username(bob));

		JsonNode reply = read(comment(carol, lap, "Agreed", rootId));
		assertThat(reply.get("parentId").asLong()).isEqualTo(rootId);
		assertThat(reply.get("mentionedUsername").isNull()).isTrue();

		JsonNode replyToReply = read(comment(alice, lap, "Thanks!", reply.get("id").asLong()));
		assertThat(replyToReply.get("parentId").asLong()).isEqualTo(rootId);
		assertThat(replyToReply.get("mentionedUsername").asString()).isEqualTo(username(carol));

		JsonNode self = read(comment(alice, lap, "Also…", replyToReply.get("id").asLong()));
		assertThat(self.get("parentId").asLong()).isEqualTo(rootId);
		assertThat(self.get("mentionedUsername").isNull()).isTrue();

		JsonNode page = list(alice, lap, "");
		assertThat(ids(page)).containsExactly(rootId);
		JsonNode first = page.get("items").get(0);
		assertThat(first.get("replyCount").asInt()).isEqualTo(3);
		assertThat(first.get("replies").valueStream().map(r -> r.get("content").asString()).toList())
				.containsExactly("Agreed", "Thanks!", "Also…");
		assertThat(first.get("mine").asBoolean()).isFalse();
		assertThat(first.get("repliesCursor").isNull()).isTrue();
		assertThat(commentCount(alice, lap)).isEqualTo(4);

		comment(bob, lap, "x", 987654321L).andExpect(status().isNotFound());
		long otherLap = published(alice, "Other");
		comment(bob, otherLap, "wrong lap", rootId).andExpect(status().isNotFound());
	}

	@Test
	void rootsAreNewestFirstTenAtATimeAndRepliesPageOldestFirst_C0002_06() throws Exception {
		Browser alice = signedIn(mvc);
		long lap = published(alice, "Busy");
		Browser bob = signedIn(mvc);
		List<Long> roots = new ArrayList<>();
		for (int i = 0; i < 12; i++) {
			roots.add(post(bob, lap, "c" + i, null));
		}
		List<Long> replies = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			replies.add(post(alice, lap, "r" + i, roots.getLast()));
		}

		JsonNode page1 = list(alice, lap, "");
		assertThat(ids(page1)).containsExactlyElementsOf(roots.reversed().subList(0, 10));
		JsonNode newest = page1.get("items").get(0);
		assertThat(newest.get("replyCount").asInt()).isEqualTo(5);
		assertThat(ids(newest.get("replies") == null ? null : wrap(newest.get("replies"))))
				.containsExactlyElementsOf(replies.subList(0, 3));

		JsonNode page2 = list(alice, lap, "?cursor=" + page1.get("nextCursor").asString());
		assertThat(ids(page2)).containsExactly(roots.get(1), roots.get(0));
		assertThat(page2.get("nextCursor").isNull()).isTrue();

		JsonNode more = read(alice.get("/api/comments/{id}/replies?cursor=" + newest.get("repliesCursor").asString(),
				roots.getLast()).andExpect(status().isOk()));
		assertThat(ids(more)).containsExactlyElementsOf(replies.subList(3, 5));
		alice.get("/api/comments/{id}/replies", replies.getFirst()).andExpect(status().isNotFound());
	}

	@Test
	void onlyTheAuthorCanEditOrDeleteAndRootsTakeTheirReplies_C0002_06_DB02() throws Exception {
		Browser alice = signedIn(mvc);
		long lap = published(alice, "Moderated");
		Browser bob = signedIn(mvc);
		long root = post(bob, lap, "first", null);
		post(alice, lap, "reply 1", root);
		post(alice, lap, "reply 2", root);
		long other = post(alice, lap, "second", null);
		assertThat(commentCount(alice, lap)).isEqualTo(4);

		edit(alice, root, "hijack").andExpect(status().isNotFound());
		alice.perform(delete("/api/comments/{id}", root)).andExpect(status().isNotFound());

		JsonNode edited = read(edit(bob, root, "first (fixed)").andExpect(status().isOk()));
		assertThat(edited.get("content").asString()).isEqualTo("first (fixed)");
		assertThat(edited.get("editedAt").asString()).endsWith("Z");
		assertThat(list(alice, lap, "").get("items").get(1).get("editedAt").isNull()).isFalse();

		bob.perform(delete("/api/comments/{id}", root)).andExpect(status().isNoContent());
		assertThat(ids(list(alice, lap, ""))).containsExactly(other);
		assertThat(commentCount(alice, lap)).isEqualTo(1);
		edit(bob, root, "gone").andExpect(status().isNotFound());
		bob.perform(delete("/api/comments/{id}", root)).andExpect(status().isNotFound());

		long reply = post(bob, lap, "only a reply", other);
		bob.perform(delete("/api/comments/{id}", reply)).andExpect(status().isNoContent());
		assertThat(list(alice, lap, "").get("items").get(0).get("replyCount").asInt()).isZero();
		assertThat(commentCount(alice, lap)).isEqualTo(1);
	}

	@Test
	void contentIsOneToThousandCharacters_5_5() throws Exception {
		Browser alice = signedIn(mvc);
		long lap = published(alice, "Limits");
		comment(alice, lap, "   ", null).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.errors[0].field").value("content"));
		comment(alice, lap, null, null).andExpect(status().isBadRequest());
		comment(alice, lap, "a".repeat(1001), null).andExpect(status().isBadRequest());
		comment(alice, lap, "😀".repeat(1000), null).andExpect(status().isCreated());
		comment(alice, lap, "한".repeat(1000), null).andExpect(status().isCreated());
	}

	@Test
	void commentsExistOnlyOnPublishedLaps_SEC10() throws Exception {
		Browser alice = signedIn(mvc);
		long privateLap = create(alice, "Private", items()).get("id").asLong();
		comment(alice, privateLap, "note", null).andExpect(status().isNotFound());
		alice.get("/api/laps/{id}/comments", privateLap).andExpect(status().isNotFound());

		long lap = published(alice, "Was public");
		Browser bob = signedIn(mvc);
		long c = post(bob, lap, "hello", null);
		setVisibility(alice, lap, "PRIVATE").andExpect(status().isOk());
		bob.get("/api/laps/{id}/comments", lap).andExpect(status().isNotFound());
		comment(bob, lap, "still here?", null).andExpect(status().isNotFound());
		edit(bob, c, "edit").andExpect(status().isNotFound());

		// D-11: comments come back when the lap is published again.
		setVisibility(alice, lap, "PUBLISHED").andExpect(status().isOk());
		assertThat(ids(list(bob, lap, ""))).containsExactly(c);

		remove(alice, lap).andExpect(status().isNoContent());
		bob.get("/api/laps/{id}/comments", lap).andExpect(status().isNotFound());
		comment(bob, lap, "late", null).andExpect(status().isNotFound());
	}

	/** DEL-03: a deleted comment is COMMENT_NOT_FOUND while its lap is there; a gone lap stays plain NOT_FOUND. */
	@Test
	void aDeletedCommentIsToldApartFromADeletedLap_DEL03() throws Exception {
		Browser alice = signedIn(mvc);
		long lap = published(alice, "Thread");
		Browser bob = signedIn(mvc);
		long root = post(bob, lap, "root", null);
		long reply = post(bob, lap, "reply", root);
		bob.perform(delete("/api/comments/{id}", root)).andExpect(status().isNoContent());

		// Answering a deleted comment (root or one of its replies), editing or deleting it again.
		comment(alice, lap, "late reply", root).andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
		comment(alice, lap, "late reply", reply).andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
		edit(bob, root, "edit").andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
		bob.perform(delete("/api/comments/{id}", reply)).andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
		alice.get("/api/comments/{id}/replies", root).andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
		// Someone else's comment looks the same as a deleted one (SEC-10).
		long other = post(bob, lap, "bob's", null);
		edit(alice, other, "hijack").andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));

		// Once the lap is gone (its comments went with it) every call is about the lap.
		remove(alice, lap).andExpect(status().isNoContent());
		edit(bob, other, "edit").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
		bob.perform(delete("/api/comments/{id}", other)).andExpect(jsonPath("$.code").value("NOT_FOUND"));
		comment(bob, lap, "reply", other).andExpect(jsonPath("$.code").value("NOT_FOUND"));
		bob.get("/api/comments/{id}/replies", other).andExpect(jsonPath("$.code").value("NOT_FOUND"));
	}

	private static JsonNode wrap(JsonNode array) {
		return dev.laplap.lap.LapTestSupport.JSON.createObjectNode().set("items", array);
	}

}
