package dev.laplap.notification;

/** Insert parameter of one notification; {@code id} is filled in only when the row was really inserted. */
public class NewNotification {

	private Long id;

	private final long recipientId;

	private final NotificationType type;

	private final long actorId;

	private final Long lapId;

	private final Long commentId;

	NewNotification(long recipientId, NotificationType type, long actorId, Long lapId, Long commentId) {
		this.recipientId = recipientId;
		this.type = type;
		this.actorId = actorId;
		this.lapId = lapId;
		this.commentId = commentId;
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public long getRecipientId() {
		return recipientId;
	}

	public NotificationType getType() {
		return type;
	}

	public long getActorId() {
		return actorId;
	}

	public Long getLapId() {
		return lapId;
	}

	public Long getCommentId() {
		return commentId;
	}

}
