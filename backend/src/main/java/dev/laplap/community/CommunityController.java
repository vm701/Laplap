package dev.laplap.community;

import java.time.Instant;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.community.CommunityDtos.CommunityLap;
import dev.laplap.community.CommunityDtos.DownloadResponse;
import dev.laplap.community.CommunityDtos.LapDetail;
import dev.laplap.community.CommunityDtos.LikeResponse;

/** Community list, lap detail, likes and downloads (11장). Shapes are documented in docs/API.md. */
@RestController
class CommunityController {

	private final CommunityService community;

	CommunityController(CommunityService community) {
		this.community = community;
	}

	@GetMapping("/api/community/laps")
	PageResponse<CommunityLap> search(@RequestParam(required = false) String title,
			@RequestParam(required = false) String publisher, @RequestParam(required = false) Instant from,
			@RequestParam(required = false) Instant to, @RequestParam(required = false) CommunitySort sort,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return community.search(title, publisher, from, to, sort, cursor, size);
	}

	@GetMapping("/api/laps/{id}/detail")
	LapDetail detail(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return community.detail(me.id(), id);
	}

	@PutMapping("/api/laps/{id}/like")
	LikeResponse like(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return community.setLiked(me.id(), id, true);
	}

	@DeleteMapping("/api/laps/{id}/like")
	LikeResponse unlike(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return community.setLiked(me.id(), id, false);
	}

	@PostMapping("/api/laps/{id}/download")
	ResponseEntity<DownloadResponse> download(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return ResponseEntity.status(HttpStatus.CREATED).body(community.download(me.id(), id));
	}

}
