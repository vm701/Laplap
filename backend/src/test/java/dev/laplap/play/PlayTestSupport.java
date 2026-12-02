package dev.laplap.play;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.lap.LapTestSupport;

/** Request bodies and calls of the play history API. */
final class PlayTestSupport {

	private PlayTestSupport() {
	}

	static Map<String, Object> played(int depth, String content, int plannedSec, Integer actualSec, String result,
			boolean timedOut) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("depth", depth);
		m.put("content", content);
		m.put("plannedSec", plannedSec);
		m.put("actualSec", actualSec);
		m.put("result", result);
		m.put("timedOut", timedOut);
		return m;
	}

	static String body(String status, String startedAt, List<Map<String, Object>> items) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("status", status);
		m.put("startedAt", startedAt);
		m.put("items", items);
		return LapTestSupport.JSON.writeValueAsString(m);
	}

	/** Items 1, 2, 2-1, 3 with ✓, ✕, (timed out, empty), (not played). */
	static List<Map<String, Object>> sample() {
		List<Map<String, Object>> items = new ArrayList<>();
		items.add(played(1, "Intro", 60, 58, "DONE", false));
		items.add(played(1, "Main", 120, 130, "FAILED", false));
		items.add(played(2, "Detail", 30, 30, null, true));
		items.add(played(1, "Outro", 0, null, null, false));
		return items;
	}

	static ResultActions post(Browser b, long lapId, String status, String startedAt,
			List<Map<String, Object>> items) throws Exception {
		return b.postJson("/api/laps/" + lapId + "/plays", body(status, startedAt, items));
	}

	static ResultActions patchResults(Browser b, long playId, String... results) throws Exception {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("results", Arrays.asList(results));
		return b.perform(patch("/api/plays/{id}", playId).contentType(MediaType.APPLICATION_JSON)
				.content(LapTestSupport.JSON.writeValueAsString(m)));
	}

	static ResultActions remove(Browser b, long playId) throws Exception {
		return b.perform(delete("/api/plays/{id}", playId));
	}

}
