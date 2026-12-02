package dev.laplap.notification;

import java.time.Instant;

import dev.laplap.lap.Visibility;

/**
 * A notification with what it points at, read without the soft-delete filter on the lap and comment so the list
 * can say "deleted" (T0004-03). Lap fields are null when the notification has no lap.
 */
public record NotificationRow(long id, NotificationType type, boolean read, Instant createdAt, String actorUsername,
		String actorImageKey, Long lapId, String lapTitle, Long lapOwnerId, Visibility lapVisibility,
		boolean lapDeleted, Long commentId, String commentContent, boolean commentDeleted) {
}
