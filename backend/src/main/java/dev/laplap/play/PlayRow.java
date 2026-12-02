package dev.laplap.play;

import java.time.Instant;

/** A live row of {@code play_histories}. */
public record PlayRow(long id, long lapId, long userId, PlayStatus status, Instant startedAt, Instant endedAt) {
}
