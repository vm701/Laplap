package dev.laplap.comment;

/** Insert parameters for {@code comments}; {@code id} is filled in by MyBatis. */
public class NewComment {

	private Long id;

	private final long lapId;

	private final long userId;

	private final Long parentId;

	private final Long mentionedUserId;

	private final String content;

	public NewComment(long lapId, long userId, Long parentId, Long mentionedUserId, String content) {
		this.lapId = lapId;
		this.userId = userId;
		this.parentId = parentId;
		this.mentionedUserId = mentionedUserId;
		this.content = content;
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

	public Long getParentId() {
		return parentId;
	}

	public Long getMentionedUserId() {
		return mentionedUserId;
	}

	public String getContent() {
		return content;
	}

}
