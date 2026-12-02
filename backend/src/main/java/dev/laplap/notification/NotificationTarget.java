package dev.laplap.notification;

/** A notification that was just created, and for whom: what the real-time relay announces (RT-01). */
public record NotificationTarget(long id, long recipientId) {
}
