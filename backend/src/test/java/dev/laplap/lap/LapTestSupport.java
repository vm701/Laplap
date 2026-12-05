package dev.laplap.lap;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Shared steps for lap tests: signed-in browsers and request bodies. */
public final class LapTestSupport {

	public static final JsonMapper JSON = JsonMapper.builder().build();

	private LapTestSupport() {
	}

	/** A new user, signed in through the real sign-up flow. */
	public static Browser signedIn(MockMvc mvc) throws Exception {
		Browser b = new Browser(mvc);
		b.get("/api/auth/security-code").andExpect(status().isOk());
		String username = "u_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
		b.postJson("/api/auth/signup", JSON.writeValueAsString(Map.of("username", username, "password", "Passw0rd!")))
				.andExpect(status().isOk());
		return b;
	}

	public static String key() {
		return UUID.randomUUID().toString();
	}

	public static Map<String, Object> item(String key, String parentKey, String content, int durationSec) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("key", key);
		m.put("parentKey", parentKey);
		m.put("content", content);
		m.put("durationSec", durationSec);
		m.put("bgColor", null);
		m.put("textColor", null);
		return m;
	}

	public static String body(String title, Integer version, List<Map<String, Object>> items) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("title", title);
		m.put("version", version);
		m.put("items", items);
		return JSON.writeValueAsString(m);
	}

	public static List<Map<String, Object>> items(Map<String, Object>... items) {
		return new ArrayList<>(List.of(items));
	}

	public static JsonNode read(ResultActions result) throws Exception {
		return JSON.readTree(result.andReturn().getResponse().getContentAsString());
	}

	public static JsonNode create(Browser b, String title, List<Map<String, Object>> items) throws Exception {
		return read(b.postJson("/api/laps", body(title, null, items)).andExpect(status().isCreated()));
	}

	public static ResultActions save(Browser b, long id, String title, int version, List<Map<String, Object>> items)
			throws Exception {
		return b.perform(put("/api/laps/{id}", id).contentType(MediaType.APPLICATION_JSON)
				.content(body(title, version, items)));
	}

	public static ResultActions setVisibility(Browser b, long id, String visibility) throws Exception {
		return b.perform(patch("/api/laps/{id}/visibility", id).contentType(MediaType.APPLICATION_JSON)
				.content("{\"visibility\":\"" + visibility + "\"}"));
	}

	public static ResultActions remove(Browser b, long id) throws Exception {
		return b.perform(delete("/api/laps/{id}", id));
	}

}
