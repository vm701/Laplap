package dev.laplap.comment;

import java.time.Instant;
import java.util.List;

import dev.laplap.community.CommunityDtos.UserRef;
import dev.laplap.user.User;

/** Bodies of the comment endpoints (C0002-06, shapes documented in docs/API.md). */
public final class CommentDtos {

	private CommentDtos() {
	}

	/** {@code parentId} replies to that comment; a reply to a reply goes under the same root with an @mention. */
	public record CommentWriteRequest(String content, Long parentId) {
	}

	/**
	 * A comment or reply. {@code mentionedUsername} is shown as an @mention in front of the content (it is not
	 * part of {@code content}). Roots carry their first replies, {@code replyCount} and the cursor for
	 * "View N more replies"; for replies these are {@code null}.
	 */
	public record CommentView(long id, Long parentId, UserRef author, String mentionedUsername, String content,
			Instant createdAt, Instant editedAt, boolean mine, Integer replyCount, List<CommentView> replies,
			String repliesCursor) {

		static CommentView reply(CommentRow row, long viewerId) {
			return new CommentView(row.id(), row.parentId(),
					new UserRef(row.username(), User.imageUrl(row.profileImageKey())), row.mentionedUsername(),
					row.content(), row.createdAt(), row.editedAt(), row.userId() == viewerId, null, null, null);
		}

		static CommentView root(CommentRow row, long viewerId, int replyCount, List<CommentView> replies,
				String repliesCursor) {
			return new CommentView(row.id(), row.parentId(),
					new UserRef(row.username(), User.imageUrl(row.profileImageKey())), row.mentionedUsername(),
					row.content(), row.createdAt(), row.editedAt(), row.userId() == viewerId, replyCount, replies,
					repliesCursor);
		}

	}

}
