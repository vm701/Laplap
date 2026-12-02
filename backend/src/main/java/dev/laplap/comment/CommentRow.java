package dev.laplap.comment;

import java.time.Instant;

/**
 * A live comment with its author and mentioned user. {@code siblingCount} is filled only by the reply preview
 * query: the number of live replies under the same root.
 */
public record CommentRow(long id, long lapId, long userId, Long parentId, String content, Instant editedAt,
		Instant createdAt, String username, String profileImageKey, String mentionedUsername, int siblingCount) {
}
