package dev.laplap.notification;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** {@code notifications} (T0004). Notifications are never cascade-deleted with their lap or comment (DB-02). */
@Mapper
public interface NotificationMapper {

	/**
	 * {@code INSERT IGNORE}: a second LAP_LIKED / NEW_FOLLOWER / FOLLOWEE_PUBLISHED for the same target hits
	 * {@code uk_notifications_dedup} and is skipped (T0004-03). Returns 1 when inserted, 0 when skipped.
	 */
	int insert(NewNotification notification);

	/** The highest notification id so far; rows of one fan-out are the ones above it. */
	long maxId();

	/** Live followers of {@code followeeId} with an id above {@code afterId}, ascending (fan-out batches). */
	List<Long> followerIdsAfter(@Param("followeeId") long followeeId, @Param("afterId") long afterId,
			@Param("limit") int limit);

	/** One notification for every live follower whose id is in {@code [fromId, toId]}. */
	int insertForFollowers(@Param("type") NotificationType type, @Param("actorId") long actorId,
			@Param("lapId") long lapId, @Param("fromId") long fromId, @Param("toId") long toId);

	/** What {@link #insertForFollowers} just created (ids above {@code afterId}). */
	List<NotificationTarget> findCreatedForFollowers(@Param("type") NotificationType type,
			@Param("actorId") long actorId, @Param("lapId") long lapId, @Param("fromId") long fromId,
			@Param("toId") long toId, @Param("afterId") long afterId);

	/** T0004-03: was a notification of this type made for this lap in the last hour? */
	boolean existsInLastHour(@Param("lapId") long lapId, @Param("type") NotificationType type);

	int countFollowers(@Param("followeeId") long followeeId);

	/** T0004-01: newest first, before {@code beforeId} when given. */
	List<NotificationRow> findPage(@Param("recipientId") long recipientId, @Param("beforeId") Long beforeId,
			@Param("limit") int limit);

	Optional<NotificationRow> findForRecipient(@Param("id") long id, @Param("recipientId") long recipientId);

	int countUnread(@Param("recipientId") long recipientId);

	/** T0004-05: opening the tab reads everything. */
	int markAllRead(@Param("recipientId") long recipientId);

}
