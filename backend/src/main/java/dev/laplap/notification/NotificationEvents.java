package dev.laplap.notification;

import java.util.List;

/** Application events turned into Redis messages after the transaction commits (RT-01). */
public final class NotificationEvents {

	private NotificationEvents() {
	}

	/** New notifications: each recipient gets the notification and their new unread count. */
	public record Created(List<NotificationTarget> targets) {
	}

	/** The unread count of a user changed without a new notification (everything was read). */
	public record UnreadChanged(long userId) {
	}

}
