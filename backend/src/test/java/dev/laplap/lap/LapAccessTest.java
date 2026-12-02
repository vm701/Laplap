package dev.laplap.lap;

import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.save;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** Owner checks on the server: someone else's or a deleted lap is 404 everywhere (SEC-10, DEL-01, TEST-02). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapAccessTest {

	@Autowired
	MockMvc mvc;

	@Test
	void signedOutIs401() throws Exception {
		Browser guest = new Browser(mvc);
		guest.get("/api/laps/1").andExpect(status().isUnauthorized());
		guest.get("/api/laps").andExpect(status().isUnauthorized());
		guest.postJson("/api/laps", "{}").andExpect(status().isUnauthorized());
	}

	@Test
	void someoneElsesLapIs404_SEC10() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		Browser other = LapTestSupport.signedIn(mvc);
		long id = create(owner, "Mine", List.of()).get("id").asLong();

		other.get("/api/laps/{id}", id).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
		save(other, id, "Hijack", 0, List.of()).andExpect(status().isNotFound());
		setVisibility(other, id, "PUBLISHED").andExpect(status().isNotFound());
		remove(other, id).andExpect(status().isNotFound());

		// Even when published, the editor API stays owner-only (C0002 reading comes in M5).
		setVisibility(owner, id, "PUBLISHED").andExpect(status().isOk());
		other.get("/api/laps/{id}", id).andExpect(status().isNotFound());
		owner.get("/api/laps/{id}", id).andExpect(jsonPath("$.title").value("Mine"));
	}

	@Test
	void deletedLapIs404LikeOneThatNeverExisted_DEL01() throws Exception {
		Browser owner = LapTestSupport.signedIn(mvc);
		long id = create(owner, "Gone", List.of()).get("id").asLong();
		remove(owner, id).andExpect(status().isNoContent());

		owner.get("/api/laps/{id}", id).andExpect(status().isNotFound());
		save(owner, id, "Still editing", 0, List.of()).andExpect(status().isNotFound());
		setVisibility(owner, id, "PUBLISHED").andExpect(status().isNotFound());
		remove(owner, id).andExpect(status().isNotFound());
		owner.get("/api/laps/{id}", 999_999_999L).andExpect(status().isNotFound());
	}

}
