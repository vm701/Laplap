package dev.laplap.play;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.play.PlayDtos.PlayCreateRequest;
import dev.laplap.play.PlayDtos.PlayResultsRequest;
import dev.laplap.play.PlayDtos.PlayView;

/** Play history (11장): {@code /api/laps/{id}/plays} and {@code /api/plays/{playId}}. Shapes in docs/API.md. */
@RestController
class PlayController {

	private final PlayService plays;

	PlayController(PlayService plays) {
		this.plays = plays;
	}

	@PostMapping("/api/laps/{lapId}/plays")
	ResponseEntity<PlayView> create(@AuthenticationPrincipal AuthUser me, @PathVariable long lapId,
			@RequestBody PlayCreateRequest body) {
		return ResponseEntity.status(HttpStatus.CREATED).body(plays.create(me.id(), lapId, body));
	}

	@GetMapping("/api/laps/{lapId}/plays")
	PageResponse<PlayView> list(@AuthenticationPrincipal AuthUser me, @PathVariable long lapId,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return plays.list(me.id(), lapId, cursor, size);
	}

	@PatchMapping("/api/plays/{playId}")
	PlayView updateResults(@AuthenticationPrincipal AuthUser me, @PathVariable long playId,
			@RequestBody PlayResultsRequest body) {
		return plays.updateResults(me.id(), playId, body.results());
	}

	@DeleteMapping("/api/plays/{playId}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal AuthUser me, @PathVariable long playId) {
		plays.delete(me.id(), playId);
		return ResponseEntity.noContent().build();
	}

}
