package dev.laplap.notification;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * The SSE connections of this instance, by user (RT-02). Every instance keeps only its own connections; the
 * Redis relay delivers events to whichever instance holds them. Connections send a heartbeat every 25 seconds
 * (RT-03) and end after 30 minutes, when the browser reconnects by itself.
 */
@Component
public class SseRegistry {

	static final Duration TIMEOUT = Duration.ofMinutes(30);

	/** A user rarely has more tabs open than this; older connections are closed first. */
	static final int MAX_PER_USER = 8;

	private static final Logger log = LoggerFactory.getLogger(SseRegistry.class);

	private final Map<Long, Set<SseEmitter>> byUser = new ConcurrentHashMap<>();

	/** A new connection whose first event is the current unread count (RT-03: reconnects re-read it). */
	SseEmitter open(long userId, Object unreadCount) {
		SseEmitter emitter = new SseEmitter(TIMEOUT.toMillis());
		deliver(userId, emitter, SseEmitter.event().name("unread-count").data(unreadCount, MediaType.APPLICATION_JSON));
		Set<SseEmitter> mine = byUser.computeIfAbsent(userId, id -> new CopyOnWriteArraySet<>());
		mine.add(emitter);
		while (mine.size() > MAX_PER_USER) {
			SseEmitter oldest = mine.iterator().next();
			mine.remove(oldest);
			oldest.complete();
		}
		Runnable remove = () -> remove(userId, emitter);
		emitter.onCompletion(remove);
		emitter.onTimeout(() -> {
			remove.run();
			emitter.complete();
		});
		emitter.onError(e -> remove.run());
		return emitter;
	}

	boolean isConnected(long userId) {
		Set<SseEmitter> mine = byUser.get(userId);
		return mine != null && !mine.isEmpty();
	}

	/** Sends one named event with a JSON body to every connection of the user. */
	void send(long userId, String name, Object data) {
		Set<SseEmitter> mine = byUser.get(userId);
		if (mine == null) {
			return;
		}
		for (SseEmitter emitter : mine) {
			deliver(userId, emitter, SseEmitter.event().name(name).data(data, MediaType.APPLICATION_JSON));
		}
	}

	/** RT-03: a comment line keeps proxies and the browser from closing an idle connection. */
	@Scheduled(fixedRate = 25_000, initialDelay = 25_000)
	void heartbeat() {
		byUser.forEach((userId, emitters) -> emitters
				.forEach(emitter -> deliver(userId, emitter, SseEmitter.event().comment("heartbeat"))));
	}

	/** Graceful shutdown waits for open requests: end the streams first, the browsers reconnect elsewhere. */
	@EventListener(ContextClosedEvent.class)
	void closeAll() {
		List<SseEmitter> all = byUser.values().stream().flatMap(Set::stream).toList();
		byUser.clear();
		all.forEach(SseEmitter::complete);
	}

	int connectionCount() {
		return byUser.values().stream().mapToInt(Set::size).sum();
	}

	private void deliver(long userId, SseEmitter emitter, SseEmitter.SseEventBuilder event) {
		try {
			emitter.send(event);
		}
		catch (IOException | IllegalStateException ex) {
			// The browser went away; the container completes the request.
			log.debug("SSE send failed for user {}", userId, ex);
			remove(userId, emitter);
		}
	}

	private void remove(long userId, SseEmitter emitter) {
		byUser.computeIfPresent(userId, (id, set) -> {
			set.remove(emitter);
			return set.isEmpty() ? null : set;
		});
	}

}
