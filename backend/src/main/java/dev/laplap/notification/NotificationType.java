package dev.laplap.notification;

/** T0004-02: the six kinds of notifications ({@code notifications.type}). */
public enum NotificationType {

	/** Someone I follow published a lap. */
	FOLLOWEE_PUBLISHED,
	/** Someone I follow changed the content of a published lap (at most once an hour per lap). */
	FOLLOWEE_UPDATED,
	/** A comment or a reply on my lap. */
	LAP_COMMENTED,
	/** A reply to my comment, or a reply that mentions me. */
	COMMENT_REPLIED,
	/** A like on my lap (once per user and lap). */
	LAP_LIKED,
	/** Someone started following me (once per user). */
	NEW_FOLLOWER

}
