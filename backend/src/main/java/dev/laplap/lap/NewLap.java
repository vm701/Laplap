package dev.laplap.lap;

/** Insert parameters for {@code laps}; {@code id} is filled in by MyBatis. */
public class NewLap {

	private Long id;

	private final long userId;

	private final String title;

	private final Long sourceLapId;

	public NewLap(long userId, String title, Long sourceLapId) {
		this.userId = userId;
		this.title = title;
		this.sourceLapId = sourceLapId;
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public long getUserId() {
		return userId;
	}

	public String getTitle() {
		return title;
	}

	public Long getSourceLapId() {
		return sourceLapId;
	}

}
