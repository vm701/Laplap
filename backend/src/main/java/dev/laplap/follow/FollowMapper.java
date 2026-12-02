package dev.laplap.follow;

import java.time.Instant;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** {@code follows}: one row per pair, toggled by reactivating it (DB-04). */
@Mapper
public interface FollowMapper {

	/** Brings a soft-deleted follow back. Returns 1 when it did. */
	int reactivate(@Param("followerId") long followerId, @Param("followeeId") long followeeId);

	/** {@code INSERT IGNORE} on {@code uk_follows}: 0 when the pair already exists (DB-05). */
	int insert(@Param("followerId") long followerId, @Param("followeeId") long followeeId);

	int softDelete(@Param("followerId") long followerId, @Param("followeeId") long followeeId);

	boolean isFollowing(@Param("followerId") long followerId, @Param("followeeId") long followeeId);

	int countFollowing(@Param("userId") long userId);

	int countFollowers(@Param("userId") long userId);

	/** T0002: whom {@code userId} follows, latest follow first. */
	List<FollowRow> findFollowing(@Param("userId") long userId, @Param("cursorAt") Instant cursorAt,
			@Param("cursorId") Long cursorId, @Param("limit") int limit);

	/** T0003: who follows {@code userId}, latest follow first. */
	List<FollowRow> findFollowers(@Param("userId") long userId, @Param("cursorAt") Instant cursorAt,
			@Param("cursorId") Long cursorId, @Param("limit") int limit);

}
