package dev.laplap.user;

import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.community.CommunityDtos.CommunityLap;
import dev.laplap.user.ProfileDtos.ProfileImageResponse;
import dev.laplap.user.ProfileDtos.ProfileView;

/** {@code /api/users/{username}} (C0003) and {@code /api/me/profile-image} (T-02). See docs/API.md. */
@RestController
class ProfileController {

	private final ProfileService profiles;

	ProfileController(ProfileService profiles) {
		this.profiles = profiles;
	}

	@GetMapping("/api/users/{username}")
	ProfileView profile(@AuthenticationPrincipal AuthUser me, @PathVariable String username) {
		return profiles.profile(me.id(), username);
	}

	@GetMapping("/api/users/{username}/laps")
	PageResponse<CommunityLap> laps(@PathVariable String username, @RequestParam(required = false) String cursor,
			@RequestParam(required = false) Integer size) {
		return profiles.laps(username, cursor, size);
	}

	@PutMapping(path = "/api/me/profile-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ProfileImageResponse image(@AuthenticationPrincipal AuthUser me, @RequestPart("file") MultipartFile file) {
		return new ProfileImageResponse(profiles.changeImage(me.id(), file));
	}

}
