package dev.laplap.user;

import static dev.laplap.community.CommunityTestSupport.ids;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.community.CommunityTestSupport.username;
import static dev.laplap.follow.FollowTestSupport.follow;
import static dev.laplap.lap.LapTestSupport.create;
import static dev.laplap.lap.LapTestSupport.items;
import static dev.laplap.lap.LapTestSupport.read;
import static dev.laplap.lap.LapTestSupport.remove;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;
import dev.laplap.storage.FileStorage;
import tools.jackson.databind.JsonNode;

/** C0003-01/03 profile header and published laps; T-02 profile image (SEC-08). */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class ProfileTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	FileStorage storage;

	@Test
	void profileShowsCountsAndMyFollowState_C0003_01() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		String a = username(alice);
		bob.get("/api/users/{u}", a).andExpect(status().isOk())
			.andExpect(jsonPath("$.username").value(a))
			.andExpect(jsonPath("$.profileImageUrl").isEmpty())
			.andExpect(jsonPath("$.following").value(false))
			.andExpect(jsonPath("$.me").value(false))
			.andExpect(jsonPath("$.followerCount").value(0));
		follow(bob, a).andExpect(status().isOk());
		bob.get("/api/users/{u}", a.toUpperCase()).andExpect(jsonPath("$.following").value(true))
			.andExpect(jsonPath("$.followerCount").value(1));
		bob.get("/api/users/{u}", "nobody_here_404").andExpect(status().isNotFound());
	}

	@Test
	void profileListsOnlyPublishedLapsNewestFirst_C0003_03_D01() throws Exception {
		Browser alice = signedIn(mvc);
		long first = published(alice, "First");
		long hidden = create(alice, "Private", items()).get("id").asLong();
		long second = published(alice, "Second");
		long gone = published(alice, "Gone");
		remove(alice, gone).andExpect(status().isNoContent());

		Browser bob = signedIn(mvc);
		JsonNode page = read(bob.get("/api/users/{u}/laps?size=1", username(alice)));
		assertThat(ids(page)).containsExactly(second);
		JsonNode rest = read(bob.get("/api/users/{u}/laps?size=5&cursor=" + page.get("nextCursor").asString(),
				username(alice)));
		assertThat(ids(rest)).containsExactly(first).doesNotContain(hidden);
		bob.get("/api/users/{u}/laps", "nobody_here_404").andExpect(status().isNotFound());
	}

	@Test
	void imageIsReencodedToA512JpegAndReplacesTheOldOne_T02_SEC08() throws Exception {
		Browser alice = signedIn(mvc);
		JsonNode first = read(upload(alice, "a.png", "image/png", image("png", 800, 600)).andExpect(status().isOk()));
		String firstUrl = first.get("user").get("profileImageUrl").asString();
		assertThat(firstUrl).matches("/api/files/profile-images/[0-9a-f-]+\\.jpg");
		String firstKey = firstUrl.substring("/api/files/".length());
		BufferedImage stored = ImageIO.read(storage.get(firstKey).orElseThrow().content());
		assertThat(stored.getWidth()).isEqualTo(512);
		assertThat(stored.getHeight()).isEqualTo(512);
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(firstUrl))
			.andExpect(status().isOk());

		JsonNode second = read(upload(alice, "b.jpg", "image/jpeg", image("jpeg", 512, 512)));
		String secondKey = second.get("user").get("profileImageUrl").asString().substring("/api/files/".length());
		assertThat(secondKey).isNotEqualTo(firstKey);
		assertThat(storage.get(firstKey)).isEmpty();
		assertThat(storage.get(secondKey)).isPresent();
		assertThat(jdbc.queryForObject("SELECT profile_image_key FROM users WHERE id = ?", String.class,
				userId(alice))).isEqualTo(secondKey);
		alice.get("/api/auth/me").andExpect(jsonPath("$.user.profileImageUrl").value("/api/files/" + secondKey));
	}

	@Test
	void onlyRealJpegOrPngImagesAreAccepted_SEC08() throws Exception {
		Browser alice = signedIn(mvc);
		// A text file named .png, a GIF, and a PNG header with garbage after it.
		upload(alice, "x.png", "image/png", "not an image".getBytes()).andExpect(status().isUnsupportedMediaType());
		upload(alice, "x.gif", "image/gif", image("gif", 100, 100)).andExpect(status().isUnsupportedMediaType());
		byte[] broken = Arrays.copyOf(image("png", 100, 100), 40);
		upload(alice, "x.png", "image/png", broken).andExpect(status().isUnsupportedMediaType());
		upload(alice, "tiny.png", "image/png", image("png", 10, 10)).andExpect(status().isBadRequest());
		byte[] big = new byte[1024 * 1024 + 1];
		System.arraycopy(image("png", 100, 100), 0, big, 0, 8);
		upload(alice, "big.png", "image/png", big).andExpect(status().isPayloadTooLarge());
		assertThat(jdbc.queryForObject("SELECT profile_image_key FROM users WHERE id = ?", String.class,
				userId(alice))).isNull();
	}

	private static ResultActions upload(Browser b, String name, String type, byte[] bytes) throws Exception {
		return b.perform(multipart(HttpMethod.PUT, "/api/me/profile-image")
			.file(new MockMultipartFile("file", name, type, bytes)));
	}

	private static byte[] image(String format, int width, int height) throws Exception {
		BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = img.createGraphics();
		g.setColor(Color.ORANGE);
		g.fillRect(0, 0, width, height);
		g.dispose();
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ImageIO.write(img, format, out);
		assertThat(ImageIO.read(new ByteArrayInputStream(out.toByteArray()))).isNotNull();
		return out.toByteArray();
	}

}
