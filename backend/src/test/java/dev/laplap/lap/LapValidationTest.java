package dev.laplap.lap;

import static dev.laplap.lap.LapTestSupport.body;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** Server-side input rules of a lap (5.5, M0005-12, M0005-13). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapValidationTest {

	@Autowired
	MockMvc mvc;

	Browser b;

	@BeforeEach
	void signIn() throws Exception {
		b = LapTestSupport.signedIn(mvc);
	}

	ResultActions post(String title, List<Map<String, Object>> items) throws Exception {
		return b.postJson("/api/laps", body(title, null, items));
	}

	@Test
	void depthThreeIsRejected_M0005_12() throws Exception {
		String a = key(), a1 = key();
		post("Deep", items(item(a, null, "A", 1), item(a1, a, "A-1", 1), item(key(), a1, "A-1-1", 1)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.errors[0].field").value("items[2].parentKey"));
	}

	@Test
	void subItemMustFollowItsParent() throws Exception {
		String a = key(), c = key();
		post("Orphan", items(item(key(), "00000000-0000-4000-8000-000000000000", "x", 1)))
				.andExpect(status().isBadRequest());
		// A-1 placed after C although its parent is A.
		post("Out of order", items(item(a, null, "A", 1), item(c, null, "C", 1), item(key(), a, "A-1", 1)))
				.andExpect(status().isBadRequest());
	}

	@Test
	void atMostHundredItems_5_5() throws Exception {
		List<Map<String, Object>> many = new ArrayList<>();
		for (int i = 0; i < 100; i++) {
			many.add(item(key(), null, "i" + i, 1));
		}
		post("Full", many).andExpect(status().isCreated());
		many.add(item(key(), null, "one more", 1));
		post("Too many", many).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("LAP_TOO_MANY_ITEMS"));
	}

	@Test
	void timeColorKeyAndLengthRules_M0005_13() throws Exception {
		post("t", items(item(key(), null, "x", 360000))).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errors[0].field").value("items[0].durationSec"));
		post("t", items(item(key(), null, "x", -1))).andExpect(status().isBadRequest());
		post("t", items(item(key(), null, "x", 359999))).andExpect(status().isCreated());

		Map<String, Object> badColor = item(key(), null, "x", 1);
		badColor.put("textColor", "red");
		post("t", items(badColor)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errors[0].field").value("items[0].textColor"));

		post("t", items(item("not-a-uuid", null, "x", 1))).andExpect(status().isBadRequest());
		String dup = key();
		post("t", items(item(dup, null, "x", 1), item(dup, null, "y", 1))).andExpect(status().isBadRequest());

		post("t", items(item(key(), null, "가".repeat(500), 1))).andExpect(status().isCreated());
		post("t", items(item(key(), null, "가".repeat(501), 1))).andExpect(status().isBadRequest());
		post("😀".repeat(100), List.of()).andExpect(status().isCreated());
		post("x".repeat(101), List.of()).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errors[0].field").value("title"));
	}

}
