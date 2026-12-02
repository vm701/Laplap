package dev.laplap.follow;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.follow.FollowDtos.FollowState;
import dev.laplap.follow.FollowDtos.FollowView;

/** Follow and unfollow (C0003-02), my Following and Followers (T0002, T0003). See docs/API.md. */
@RestController
class FollowController {

	private final FollowService follows;

	FollowController(FollowService follows) {
		this.follows = follows;
	}

	@PutMapping("/api/users/{username}/follow")
	FollowState follow(@AuthenticationPrincipal AuthUser me, @PathVariable String username) {
		return follows.follow(me.id(), username);
	}

	@DeleteMapping("/api/users/{username}/follow")
	FollowState unfollow(@AuthenticationPrincipal AuthUser me, @PathVariable String username) {
		return follows.unfollow(me.id(), username);
	}

	@GetMapping("/api/me/following")
	PageResponse<FollowView> following(@AuthenticationPrincipal AuthUser me,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return follows.following(me.id(), cursor, size);
	}

	@GetMapping("/api/me/followers")
	PageResponse<FollowView> followers(@AuthenticationPrincipal AuthUser me,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return follows.followers(me.id(), cursor, size);
	}

}
