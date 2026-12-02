package dev.laplap.notification;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import dev.laplap.common.security.AuthUser;
import dev.laplap.common.web.PageResponse;
import dev.laplap.notification.NotificationDtos.NotificationView;
import dev.laplap.notification.NotificationDtos.UnreadCount;

/** {@code /api/notifications/**} (T0004, SB-02, 12장). Shapes are documented in docs/API.md. */
@RestController
@RequestMapping("/api/notifications")
class NotificationController {

	private final NotificationService notifications;

	private final SseRegistry connections;

	NotificationController(NotificationService notifications, SseRegistry connections) {
		this.notifications = notifications;
		this.connections = connections;
	}

	@GetMapping
	PageResponse<NotificationView> list(@AuthenticationPrincipal AuthUser me,
			@RequestParam(required = false) String cursor, @RequestParam(required = false) Integer size) {
		return notifications.list(me.id(), cursor, size);
	}

	@GetMapping("/unread-count")
	UnreadCount unreadCount(@AuthenticationPrincipal AuthUser me) {
		return notifications.unreadCount(me.id());
	}

	@PostMapping("/read")
	ResponseEntity<Void> read(@AuthenticationPrincipal AuthUser me) {
		notifications.markAllRead(me.id());
		return ResponseEntity.noContent().build();
	}

	/**
	 * SSE (12장): {@code unread-count} right away and on every change, {@code notification} for each new one.
	 * {@code X-Accel-Buffering: no} keeps proxies from holding events back (RT-04).
	 */
	@GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	ResponseEntity<SseEmitter> stream(@AuthenticationPrincipal AuthUser me) {
		SseEmitter emitter = connections.open(me.id(), notifications.unreadCount(me.id()));
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.header("X-Accel-Buffering", "no")
				.body(emitter);
	}

}
