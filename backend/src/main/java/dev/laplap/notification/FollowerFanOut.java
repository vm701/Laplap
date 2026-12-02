package dev.laplap.notification;

import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Notifications for every follower of a user (FOLLOWEE_PUBLISHED, FOLLOWEE_UPDATED), made in batches of
 * followers ordered by id. Small audiences are handled inside the publishing transaction (RT-01); large ones
 * after it commits, one transaction per batch, so a popular user's publish never holds the lap lock for long
 * (RT-05).
 */
@Component
class FollowerFanOut {

	private static final Logger log = LoggerFactory.getLogger(FollowerFanOut.class);

	private final NotificationMapper notifications;

	private final NotificationProperties properties;

	private final ApplicationEventPublisher events;

	private final TransactionTemplate perBatch;

	FollowerFanOut(NotificationMapper notifications, NotificationProperties properties,
			ApplicationEventPublisher events, PlatformTransactionManager transactions) {
		this.notifications = notifications;
		this.properties = properties;
		this.events = events;
		this.perBatch = new TransactionTemplate(transactions);
		this.perBatch.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	/** Every batch in the caller's transaction. */
	void now(NotificationType type, long actorId, long lapId) {
		long after = 0;
		while (after >= 0) {
			after = batch(type, actorId, lapId, after);
		}
	}

	/** After the caller committed: one short transaction per batch. */
	@Async
	public void later(NotificationType type, long actorId, long lapId) {
		try {
			long after = 0;
			while (after >= 0) {
				long from = after;
				Long next = perBatch.execute(status -> batch(type, actorId, lapId, from));
				after = next == null ? -1 : next;
			}
		}
		catch (RuntimeException ex) {
			log.error("Follower notifications failed: type={}, lap={}", type, lapId, ex);
		}
	}

	/** Notifies the next batch of followers after {@code afterId}; returns the last id, or -1 when done. */
	private long batch(NotificationType type, long actorId, long lapId, long afterId) {
		List<Long> followers = notifications.followerIdsAfter(actorId, afterId, properties.batchSize());
		if (followers.isEmpty()) {
			return -1;
		}
		long from = followers.getFirst();
		long to = followers.getLast();
		long before = notifications.maxId();
		if (notifications.insertForFollowers(type, actorId, lapId, from, to) > 0) {
			List<NotificationTarget> created = new ArrayList<>(
					notifications.findCreatedForFollowers(type, actorId, lapId, from, to, before));
			events.publishEvent(new NotificationEvents.Created(created));
		}
		return followers.size() < properties.batchSize() ? -1 : to;
	}

}
