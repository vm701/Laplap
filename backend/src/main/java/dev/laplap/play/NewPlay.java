package dev.laplap.play;

import java.time.Instant;

/** Insert parameters for {@code play_histories}; {@code id} is filled in by MyBatis. */
public class NewPlay {

	private Long id;

	private final long lapId;

	private final long userId;

	private final PlayStatus status;

	private final Instant startedAt;

	private final Instant endedAt;

	public NewPlay(long lapId, long userId, PlayStatus status, Instant startedAt, Instant endedAt) {
		this.lapId = lapId;
		this.userId = userId;
		this.status = status;
		this.startedAt = startedAt;
		this.endedAt = endedAt;
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public long getLapId() {
		return lapId;
	}

	public long getUserId() {
		return userId;
	}

	public PlayStatus getStatus() {
		return status;
	}

	public Instant getStartedAt() {
		return startedAt;
	}

	public Instant getEndedAt() {
		return endedAt;
	}

}
