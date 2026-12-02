package dev.laplap.community;

import static dev.laplap.community.CommunityTestSupport.detail;
import static dev.laplap.community.CommunityTestSupport.download;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.item;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.key;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.setVisibility;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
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

/** C0001 / C0002: who may open a lap's detail, and what it shows (SEC-10, DEL-01, C0002-07). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class LapDetailTest {

	@Autowired
	MockMvc mvc;

	@Test
	void ownerSeesPrivateLapOthersGet404_C0001_SEC10() throws Exception {
		Browser alice = signedIn(mvc);
		String a = key();
		long id = create(alice, "Mine", items(item(a, null, "Top", 60), item(key(), a, "Sub", 30))).get("id")
				.asLong();

		JsonNode mine = read(detail(alice, id).andExpect(status().isOk()));
		assertThat(mine.get("visibility").asString()).isEqualTo("PRIVATE");
		assertThat(mine.get("mine").asBoolean()).isTrue();
		assertThat(mine.get("author").get("username").asString()).isEqualTo(username(alice));
		assertThat(mine.get("items")).hasSize(2);
		assertThat(mine.get("items").get(1).get("parentKey").asString()).isEqualTo(a);
		assertThat(mine.get("download").isNull()).isTrue();
		assertThat(mine.get("source").isNull()).isTrue();

		Browser bob = signedIn(mvc);
		detail(bob, id).andExpect(status().isNotFound());
		detail(bob, 987654321L).andExpect(status().isNotFound());
	}

	@Test
	void publishedLapIsReadableByOthers_C0002_01() throws Exception {
		Browser alice = signedIn(mvc);
		long id = published(alice, "Shared");
		Browser bob = signedIn(mvc);

		JsonNode lap = read(detail(bob, id).andExpect(status().isOk()));
		assertThat(lap.get("mine").asBoolean()).isFalse();
		assertThat(lap.get("liked").asBoolean()).isFalse();
		assertThat(lap.get("download").get("state").asString()).isEqualTo("DOWNLOAD");
		assertThat(lap.get("items")).hasSize(1);
		assertThat(lap.has("version")).isFalse();

		setVisibility(alice, id, "PRIVATE").andExpect(status().isOk());
		detail(bob, id).andExpect(status().isNotFound());
		setVisibility(alice, id, "PUBLISHED").andExpect(status().isOk());
		remove(alice, id).andExpect(status().isNoContent());
		detail(bob, id).andExpect(status().isNotFound());
		detail(alice, id).andExpect(status().isNotFound());
	}

	@Test
	void copyShowsItsOriginalUntilItIsGone_C0002_07() throws Exception {
		Browser alice = signedIn(mvc);
		long original = published(alice, "11/29 tasks");
		Browser bob = signedIn(mvc);
		long copy = read(download(bob, original).andExpect(status().isCreated())).get("copiedLapId").asLong();

		JsonNode source = read(detail(bob, copy)).get("source");
		assertThat(source.get("available").asBoolean()).isTrue();
		assertThat(source.get("lapId").asLong()).isEqualTo(original);
		assertThat(source.get("title").asString()).isEqualTo("11/29 tasks");
		assertThat(source.get("username").asString()).isEqualTo(username(alice));

		setVisibility(alice, original, "PRIVATE").andExpect(status().isOk());
		source = read(detail(bob, copy)).get("source");
		assertThat(source.get("available").asBoolean()).isFalse();
		assertThat(source.get("title").isNull()).isTrue();

		setVisibility(alice, original, "PUBLISHED").andExpect(status().isOk());
		remove(alice, original).andExpect(status().isNoContent());
		// DEL-05: the copy stays; it only loses the link.
		source = read(detail(bob, copy).andExpect(status().isOk())).get("source");
		assertThat(source.get("available").asBoolean()).isFalse();
	}

	@Test
	void copyOfACopyShowsOnlyTheLapRightAbove_C0002_07() throws Exception {
		Browser alice = signedIn(mvc);
		long original = published(alice, "Original");
		Browser bob = signedIn(mvc);
		long bobCopy = read(download(bob, original)).get("copiedLapId").asLong();
		setVisibility(bob, bobCopy, "PUBLISHED").andExpect(status().isOk());
		Browser carol = signedIn(mvc);
		long carolCopy = read(download(carol, bobCopy)).get("copiedLapId").asLong();

		JsonNode source = read(detail(carol, carolCopy)).get("source");
		assertThat(source.get("lapId").asLong()).isEqualTo(bobCopy);
		assertThat(source.get("username").asString()).isEqualTo(username(bob));
	}

}
