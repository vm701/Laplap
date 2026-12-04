package dev.laplap.lap;

import java.time.Instant;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.lap.LapDtos.LapSummary;
import dev.laplap.lap.LapDtos.LapView;
import dev.laplap.lap.LapDtos.LapWriteRequest;
import dev.laplap.lap.LapDtos.RecentResponse;
import dev.laplap.lap.LapDtos.VisibilityRequest;
import dev.laplap.lap.LapDtos.VisibilityResponse;

/** {@code /api/laps/**} for the owner (11장). Shapes are documented in docs/API.md. */
@RestController
@RequestMapping("/api/laps")
class LapController {

	private final LapService laps;

	LapController(LapService laps) {
		this.laps = laps;
	}

	@GetMapping("/recent")
	RecentResponse recent(@AuthenticationPrincipal AuthUser me, @RequestParam Instant from,
			@RequestParam Instant to) {
		return new RecentResponse(laps.recent(me.id(), from, to));
	}

	@GetMapping
	PageResponse<LapSummary> search(@AuthenticationPrincipal AuthUser me,
			@RequestParam(required = false) String title, @RequestParam(required = false) Instant from,
			@RequestParam(required = false) Instant to, @RequestParam(required = false) Visibility visibility,
			@RequestParam(required = false) LapSort sort, @RequestParam(required = false) String cursor,
			@RequestParam(required = false) Integer size) {
		return laps.search(me.id(), title, from, to, visibility, sort, cursor, size);
	}

	@PostMapping
	ResponseEntity<LapView> create(@AuthenticationPrincipal AuthUser me, @RequestBody LapWriteRequest body) {
		return ResponseEntity.status(HttpStatus.CREATED).body(laps.create(me.id(), body));
	}

	@GetMapping("/{id}")
	LapView get(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return laps.get(me.id(), id);
	}

	@PutMapping("/{id}")
	LapView save(@AuthenticationPrincipal AuthUser me, @PathVariable long id, @RequestBody LapWriteRequest body) {
		return laps.save(me.id(), id, body);
	}

	@PatchMapping("/{id}/visibility")
	VisibilityResponse visibility(@AuthenticationPrincipal AuthUser me, @PathVariable long id,
			@RequestBody VisibilityRequest body) {
		return laps.setVisibility(me.id(), id, body.visibility());
	}

	/** FIX-M0005-09: shows the saved changes of a published lap to everyone else. */
	@PostMapping("/{id}/republish")
	LapView republish(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		return laps.republish(me.id(), id);
	}

	@DeleteMapping("/{id}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		laps.delete(me.id(), id);
		return ResponseEntity.noContent().build();
	}

}
