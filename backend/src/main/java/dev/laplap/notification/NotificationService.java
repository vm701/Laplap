package dev.laplap.notification;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import dev.laplap.common.web.Cursor;
import dev.laplap.common.web.PageResponse;
import dev.laplap.notification.NotificationDtos.NotificationView;
import dev.laplap.notification.NotificationDtos.UnreadCount;

/**
 * Notifications (T0004). They are written in the transaction of the action that caused them (RT-01) and
 * announced in real time after it commits ({@link NotificationRelay}). Nobody is notified of their own action;
 * duplicates are refused by the database (T0004-03).
 */
@Service
public class NotificationService {

	private final NotificationMapper notifications;

	private final FollowerFanOut fanOut;

	private final NotificationProperties properties;

	private final ApplicationEventPublisher events;

	NotificationService(NotificationMapper notifications, FollowerFanOut fanOut, NotificationProperties properties,
			ApplicationEventPublisher events) {
		this.notifications = notifications;
		this.fanOut = fanOut;
		this.properties = properties;
		this.events = events;
	}

	/** LAP_LIKED (C0002-04). Liking again after unliking creates nothing new. */
	public void lapLiked(long ownerId, long actorId, long lapId) {
		single(ownerId, NotificationType.LAP_LIKED, actorId, lapId, null);
	}

	/** NEW_FOLLOWER (C0003-02). Following again after unfollowing creates nothing new. */
	public void newFollower(long followeeId, long actorId) {
		single(followeeId, NotificationType.NEW_FOLLOWER, actorId, null, null);
	}

	/**
	 * LAP_COMMENTED for the lap owner (comments and replies), COMMENT_REPLIED for the author of the root being
	 * answered and the user mentioned in a reply to a reply. Each person gets one notification per comment;
	 * COMMENT_REPLIED wins when both apply.
	 */
	public void commented(long actorId, long lapId, long ownerId, long commentId, Long rootAuthorId,
			Long mentionedUserId) {
		Map<Long, NotificationType> recipients = new LinkedHashMap<>();
		if (rootAuthorId != null) {
			recipients.put(rootAuthorId, NotificationType.COMMENT_REPLIED);
		}
		if (mentionedUserId != null) {
			recipients.put(mentionedUserId, NotificationType.COMMENT_REPLIED);
		}
		recipients.putIfAbsent(ownerId, NotificationType.LAP_COMMENTED);
		recipients.forEach((recipient, type) -> single(recipient, type, actorId, lapId, commentId));
	}

	/** FOLLOWEE_PUBLISHED: once per lap and follower, however often the lap is published again. */
	public void published(long authorId, long lapId) {
		followers(NotificationType.FOLLOWEE_PUBLISHED, authorId, lapId);
	}

	/**
	 * FOLLOWEE_UPDATED: at most once an hour per lap. Callers hold the lap's row lock, so two saves cannot both
	 * pass the check.
	 */
	public void updated(long authorId, long lapId) {
		if (notifications.existsInLastHour(lapId, NotificationType.FOLLOWEE_UPDATED)) {
			return;
		}
		followers(NotificationType.FOLLOWEE_UPDATED, authorId, lapId);
	}

	@Transactional(readOnly = true)
	public PageResponse<NotificationView> list(long userId, String cursorText, Integer size) {
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		List<NotificationRow> rows = notifications.findPage(userId, cursor == null ? null : cursor.id(), limit + 1);
		return PageResponse.of(rows, limit, r -> new Cursor(r.createdAt(), r.id()),
				r -> NotificationView.of(r, userId));
	}

	@Transactional(readOnly = true)
	public UnreadCount unreadCount(long userId) {
		return new UnreadCount(notifications.countUnread(userId));
	}

	/** T0004-05: everything is read once the tab opens; the user's other tabs and devices drop their badge. */
	@Transactional
	public void markAllRead(long userId) {
		if (notifications.markAllRead(userId) > 0) {
			events.publishEvent(new NotificationEvents.UnreadChanged(userId));
		}
	}

	/** For the real-time relay: one notification as its recipient sees it. */
	@Transactional(readOnly = true)
	public java.util.Optional<NotificationView> find(long userId, long id) {
		return notifications.findForRecipient(id, userId).map(r -> NotificationView.of(r, userId));
	}

	private void single(long recipientId, NotificationType type, long actorId, Long lapId, Long commentId) {
		if (recipientId == actorId) {
			return;
		}
		NewNotification row = new NewNotification(recipientId, type, actorId, lapId, commentId);
		if (notifications.insert(row) > 0 && row.getId() != null) {
			events.publishEvent(
					new NotificationEvents.Created(List.of(new NotificationTarget(row.getId(), recipientId))));
		}
	}

	private void followers(NotificationType type, long actorId, long lapId) {
		int count = notifications.countFollowers(actorId);
		if (count == 0) {
			return;
		}
		if (count <= properties.fanOutSyncLimit() || !TransactionSynchronizationManager.isSynchronizationActive()) {
			fanOut.now(type, actorId, lapId);
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				fanOut.later(type, actorId, lapId);
			}
		});
	}

}
