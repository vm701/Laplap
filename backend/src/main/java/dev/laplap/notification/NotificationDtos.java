package dev.laplap.notification;

import java.time.Instant;

import dev.laplap.community.CommunityDtos.UserRef;
import dev.laplap.lap.Visibility;

/** Bodies of {@code /api/notifications/**} (shapes documented in docs/API.md). */
public final class NotificationDtos {

	/** Comment previews are cut to this many characters (code points). */
	static final int PREVIEW_LENGTH = 120;

	private NotificationDtos() {
	}

	/** T0004-03: what the lap of a notification is now, seen by the recipient. */
	public enum LapState {

		AVAILABLE, DELETED, UNAVAILABLE

	}

	/**
	 * The lap a notification points at. {@code title} is sent only while the recipient can see the lap, or when it
	 * is their own; the lap's content never is (T0004-03).
	 */
	public record LapRef(long id, String title, LapState state) {
	}

	/** The comment of LAP_COMMENTED / COMMENT_REPLIED: a preview, or {@code deleted} (T0004-03). */
	public record CommentRef(String preview, boolean deleted) {
	}

	public record NotificationView(long id, NotificationType type, Instant createdAt, boolean read, UserRef actor,
			LapRef lap, CommentRef comment) {

		static NotificationView of(NotificationRow row, long recipientId) {
			LapRef lap = null;
			if (row.lapId() != null) {
				boolean own = row.lapOwnerId() != null && row.lapOwnerId() == recipientId;
				LapState state = row.lapDeleted() ? LapState.DELETED
						: own || row.lapVisibility() == Visibility.PUBLISHED ? LapState.AVAILABLE : LapState.UNAVAILABLE;
				lap = new LapRef(row.lapId(), own || state == LapState.AVAILABLE ? row.lapTitle() : null, state);
			}
			CommentRef comment = null;
			if (row.commentId() != null) {
				comment = row.commentDeleted() ? new CommentRef(null, true)
						: new CommentRef(preview(row.commentContent()), false);
			}
			return new NotificationView(row.id(), row.type(), row.createdAt(), row.read(),
					UserRef.of(row.actorUsername(), row.actorImageKey()), lap, comment);
		}

		static String preview(String content) {
			if (content == null) {
				return null;
			}
			int length = content.codePointCount(0, content.length());
			if (length <= PREVIEW_LENGTH) {
				return content;
			}
			return content.substring(0, content.offsetByCodePoints(0, PREVIEW_LENGTH)).stripTrailing() + "…";
		}

	}

	public record UnreadCount(int count) {
	}

}
