package dev.laplap.notification;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Notification settings.
 *
 * @param fanOutSyncLimit followers up to this many are notified in the publishing transaction; above it the
 *                        notifications are created after commit, in batches (RT-05)
 * @param batchSize       followers per batch
 */
@ConfigurationProperties(prefix = "app.notifications")
public record NotificationProperties(@DefaultValue("1000") int fanOutSyncLimit, @DefaultValue("500") int batchSize) {
}
