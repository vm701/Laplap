package dev.laplap.comment;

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

import dev.laplap.comment.CommentDtos.CommentView;
import dev.laplap.comment.CommentDtos.CommentWriteRequest;
import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;

/** Comments and replies of a published lap (C0002-06). Shapes are documented in docs/API.md. */
@RestController
class CommentController {

	private final CommentService comments;

	CommentController(CommentService comments) {
		this.comments = comments;
	}

	@GetMapping("/api/laps/{lapId}/comments")
	PageResponse<CommentView> list(@AuthenticationPrincipal AuthUser me, @PathVariable long lapId,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return comments.list(me.id(), lapId, cursor, size);
	}

	@GetMapping("/api/comments/{id}/replies")
	PageResponse<CommentView> replies(@AuthenticationPrincipal AuthUser me, @PathVariable long id,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return comments.replies(me.id(), id, cursor, size);
	}

	@PostMapping("/api/laps/{lapId}/comments")
	ResponseEntity<CommentView> create(@AuthenticationPrincipal AuthUser me, @PathVariable long lapId,
			@RequestBody CommentWriteRequest body) {
		return ResponseEntity.status(HttpStatus.CREATED).body(comments.create(me.id(), lapId, body));
	}

	@PatchMapping("/api/comments/{id}")
	CommentView update(@AuthenticationPrincipal AuthUser me, @PathVariable long id,
			@RequestBody CommentWriteRequest body) {
		return comments.update(me.id(), id, body);
	}

	@DeleteMapping("/api/comments/{id}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
		comments.delete(me.id(), id);
		return ResponseEntity.noContent().build();
	}

}
