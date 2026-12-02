package dev.laplap.notification;

import java.nio.charset.StandardCharsets;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.PatternTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Real-time delivery across instances (RT-01, RT-02). After a transaction commits, each recipient's channel
 * {@code laplap:notify:{userId}} gets the new notification id (or {@code read} when the unread count changed
 * otherwise). Every instance subscribes to all channels and forwards to the SSE connections it holds:
 * {@code unread-count} always, {@code notification} for a new one.
 */
@Configuration(proxyBeanMethods = false)
class NotificationRelay implements MessageListener {

	static final String CHANNEL_PREFIX = "laplap:notify:";

	static final String READ = "read";

	private static final Logger log = LoggerFactory.getLogger(NotificationRelay.class);

	private final StringRedisTemplate redis;

	private final SseRegistry connections;

	private final NotificationService notifications;

	NotificationRelay(StringRedisTemplate redis, SseRegistry connections, NotificationService notifications) {
		this.redis = redis;
		this.connections = connections;
		this.notifications = notifications;
	}

	@Bean
	RedisMessageListenerContainer notificationListenerContainer(RedisConnectionFactory connectionFactory) {
		RedisMessageListenerContainer container = new RedisMessageListenerContainer();
		container.setConnectionFactory(connectionFactory);
		container.addMessageListener(this, new PatternTopic(CHANNEL_PREFIX + "*"));
		return container;
	}

	/** Only after commit: a rolled-back action never announces anything. */
	@TransactionalEventListener(fallbackExecution = true)
	void created(NotificationEvents.Created event) {
		event.targets().forEach(t -> publish(t.recipientId(), String.valueOf(t.id())));
	}

	@TransactionalEventListener(fallbackExecution = true)
	void unreadChanged(NotificationEvents.UnreadChanged event) {
		publish(event.userId(), READ);
	}

	@Override
	public void onMessage(Message message, byte[] pattern) {
		try {
			String channel = new String(message.getChannel(), StandardCharsets.UTF_8);
			long userId = Long.parseLong(channel.substring(CHANNEL_PREFIX.length()));
			if (!connections.isConnected(userId)) {
				return;
			}
			String body = new String(message.getBody(), StandardCharsets.UTF_8);
			deliver(userId, READ.equals(body) ? null : Long.parseLong(body));
		}
		catch (RuntimeException ex) {
			log.warn("Could not relay a notification message", ex);
		}
	}

	/** What a fresh connection and every message get: the unread count, then the new notification if any. */
	void deliver(long userId, Long notificationId) {
		connections.send(userId, "unread-count", notifications.unreadCount(userId));
		if (notificationId != null) {
			notifications.find(userId, notificationId).ifPresent(n -> connections.send(userId, "notification", n));
		}
	}

	private void publish(long userId, String body) {
		try {
			redis.convertAndSend(CHANNEL_PREFIX + userId, body);
		}
		catch (RuntimeException ex) {
			// The notification is saved; the badge catches up on the next reconnect or page load (RT-03).
			log.warn("Could not publish a notification event for user {}", userId, ex);
		}
	}

}
