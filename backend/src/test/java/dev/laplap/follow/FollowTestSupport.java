package dev.laplap.follow;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import org.springframework.test.web.servlet.ResultActions;

import dev.laplap.Browser;

/** Follow helpers shared by the M6 tests. */
public final class FollowTestSupport {

	private FollowTestSupport() {
	}

	public static ResultActions follow(Browser b, String username) throws Exception {
		return b.perform(put("/api/users/{username}/follow", username));
	}

	public static ResultActions unfollow(Browser b, String username) throws Exception {
		return b.perform(delete("/api/users/{username}/follow", username));
	}

}
