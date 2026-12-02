package dev.laplap.play;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** {@code play_histories} and {@code play_history_items}. Every query only sees live rows (DB-03). */
@Mapper
public interface PlayMapper {

	void insertPlay(NewPlay play);

	void insertItems(@Param("items") List<PlayItemRow> items);

	/** The caller's play, only while both the play and its lap are live (SEC-10, DEL-01). */
	Optional<PlayRow> findOwned(@Param("id") long id, @Param("userId") long userId);

	/** P0001-01: newest first, keyset over {@code (started_at DESC, id DESC)} (COM-08). */
	List<PlayRow> findPage(@Param("lapId") long lapId, @Param("cursorAt") Instant cursorAt,
			@Param("cursorId") Long cursorId, @Param("limit") int limit);

	List<PlayItemRow> findItems(@Param("historyIds") Collection<Long> historyIds);

	int updateItemResult(@Param("historyId") long historyId, @Param("sortOrder") int sortOrder,
			@Param("result") PlayResult result);

	int softDeletePlay(@Param("id") long id);

	int softDeleteItems(@Param("historyId") long historyId);

}
