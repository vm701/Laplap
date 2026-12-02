package dev.laplap.community;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import dev.laplap.lap.LapRow;

/**
 * Published laps seen by other users (M0007, C0001, C0002) and the reactions on them: likes and downloads.
 * Every query only sees live rows (DB-03).
 */
@Mapper
public interface CommunityMapper {

	List<CommunityLapRow> search(CommunitySearch search);

	/** The lap if the viewer may open its detail: their own lap, or anyone's published lap (SEC-10). */
	Optional<LapRow> findViewable(@Param("id") long id, @Param("viewerId") long viewerId);

	/** Any live lap, locked until the transaction ends: serializes reactions and counter updates per lap. */
	Optional<LapRow> findForUpdate(@Param("id") long id);

	Optional<SourceRow> findSource(@Param("id") long id);

	// --- lap_likes (DB-04: one row per user and lap, toggled through deleted_at) ---

	boolean isLiked(@Param("lapId") long lapId, @Param("userId") long userId);

	/** Brings back a soft-deleted like; 1 when it did. */
	int reactivateLike(@Param("lapId") long lapId, @Param("userId") long userId);

	/** Inserts the first like of this user; 0 when the row already exists. */
	int insertLike(@Param("lapId") long lapId, @Param("userId") long userId);

	/** 1 when a live like was removed. */
	int softDeleteLike(@Param("lapId") long lapId, @Param("userId") long userId);

	// --- lap_downloads ---

	DownloadStats downloadStats(@Param("lapId") long lapId, @Param("userId") long userId);

	void insertDownload(@Param("lapId") long lapId, @Param("userId") long userId,
			@Param("copiedLapId") long copiedLapId);

	// --- counters (DB-05: atomic, in the same transaction as the relation rows) ---

	int addLikeCount(@Param("id") long id, @Param("delta") int delta);

	int incrementDownloadCount(@Param("id") long id);

}
