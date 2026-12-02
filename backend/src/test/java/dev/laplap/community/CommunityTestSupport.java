package dev.laplap.community;

import static dev.laplap.lap.LapTestSupport.read;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.lap.LapTestSupport;
import tools.jackson.databind.JsonNode;

/** Shared steps for community, reaction and comment tests. */
public final class CommunityTestSupport {

	private CommunityTestSupport() {
	}

	public static JsonNode me(Browser b) throws Exception {
		return read(b.get("/api/auth/me")).get("user");
	}

	public static long userId(Browser b) throws Exception {
		return me(b).get("id").asLong();
	}

	public static String username(Browser b) throws Exception {
		return me(b).get("username").asString();
	}

	/** Creates a lap with the given items and publishes it. */
	public static long published(Browser b, String title, List<Map<String, Object>> items) throws Exception {
		long id = LapTestSupport.create(b, title, items).get("id").asLong();
		LapTestSupport.setVisibility(b, id, "PUBLISHED").andExpect(status().isOk());
		return id;
	}

	public static long published(Browser b, String title) throws Exception {
		return published(b, title, LapTestSupport.items(LapTestSupport.item(LapTestSupport.key(), null, "A", 60)));
	}

	public static ResultActions detail(Browser b, long id) throws Exception {
		return b.get("/api/laps/{id}/detail", id);
	}

	public static ResultActions like(Browser b, long id) throws Exception {
		return b.perform(put("/api/laps/{id}/like", id));
	}

	public static ResultActions unlike(Browser b, long id) throws Exception {
		return b.perform(delete("/api/laps/{id}/like", id));
	}

	public static ResultActions download(Browser b, long id) throws Exception {
		return b.perform(post("/api/laps/{id}/download", id));
	}

	public static ResultActions comment(Browser b, long lapId, String content, Long parentId) throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("content", content);
		body.put("parentId", parentId);
		return b.postJson("/api/laps/" + lapId + "/comments", LapTestSupport.JSON.writeValueAsString(body));
	}

	/** Ids of the rows of a list response, in order. */
	public static List<Long> ids(JsonNode page) {
		return page.get("items").valueStream().map(n -> n.get("id").asLong()).toList();
	}

}
