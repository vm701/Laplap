package dev.laplap.notification;

import static dev.laplap.community.CommunityTestSupport.like;
import static dev.laplap.community.CommunityTestSupport.published;
import static dev.laplap.community.CommunityTestSupport.userId;
import static dev.laplap.lap.LapTestSupport.signedIn;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.function.Predicate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import dev.laplap.Browser;
import dev.laplap.TestcontainersConfiguration;

/** 12장 RT-01..03: events reach the open stream through Redis only after the transaction commits. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class NotificationStreamTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	NotificationService notifications;

	@Autowired
	TransactionTemplate transactions;

	@Test
	void theStreamStartsWithTheCountAndReceivesNewNotifications_RT01_RT02() throws Exception {
		Browser alice = signedIn(mvc);
		Browser bob = signedIn(mvc);
		long lap = published(alice, "Live");

		MockHttpServletResponse stream = alice.get("/api/notifications/stream")
			.andExpect(request().asyncStarted())
			.andExpect(status().isOk())
			.andExpect(header().string("X-Accel-Buffering", "no"))
			.andReturn()
			.getResponse();
		awaitContent(stream, s -> s.contains("event:unread-count") && s.contains("{\"count\":0}"));

		like(bob, lap).andExpect(status().isOk());
		awaitContent(stream, s -> s.contains("event:notification") && s.contains("\"LAP_LIKED\"")
				&& s.contains("{\"count\":1}"));

		// Reading on another device drops the badge here too.
		alice.perform(post("/api/notifications/read")).andExpect(status().isNoContent());
		awaitContent(stream, s -> s.lastIndexOf("{\"count\":0}") > s.indexOf("{\"count\":1}"));
	}

	@Test
	void aRolledBackActionAnnouncesNothing_RT01() throws Exception {
		Browser alice = signedIn(mvc);
		long aliceId = userId(alice);
		Browser bob = signedIn(mvc);
		long lap = published(alice, "Quiet");
		MockHttpServletResponse stream = alice.get("/api/notifications/stream").andReturn().getResponse();
		awaitContent(stream, s -> s.contains("{\"count\":0}"));

		long bobId = userId(bob);
		transactions.executeWithoutResult(status -> {
			notifications.lapLiked(aliceId, bobId, lap);
			status.setRollbackOnly();
		});
		Thread.sleep(500);
		assertThat(stream.getContentAsString()).doesNotContain("event:notification");
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE recipient_id = ?", Integer.class,
				aliceId)).isZero();
	}

	private static void awaitContent(MockHttpServletResponse response, Predicate<String> done) throws Exception {
		long deadline = System.currentTimeMillis() + 5_000;
		String content = "";
		while (System.currentTimeMillis() < deadline) {
			content = response.getContentAsString();
			if (done.test(content)) {
				return;
			}
			Thread.sleep(25);
		}
		throw new AssertionError("Stream never matched; got:\n" + content);
	}

}
