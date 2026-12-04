package dev.laplap.lap;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * {@code laps} and {@code lap_items}, plus the soft-delete cascade of a lap (DB-02).
 * Every query only sees live rows (DB-03).
 */
@Mapper
public interface LapMapper {

	// --- laps ---

	Optional<LapRow> findOwned(@Param("id") long id, @Param("userId") long userId);

	/** Same as {@link #findOwned} but locks the row until the transaction ends (save, visibility, delete). */
	Optional<LapRow> findOwnedForUpdate(@Param("id") long id, @Param("userId") long userId);

	List<LapRow> findCreatedBetween(@Param("userId") long userId, @Param("from") Instant from,
			@Param("to") Instant to, @Param("limit") int limit);

	List<LapRow> search(LapSearch search);

	void insertLap(NewLap lap);

	/** Saves the title and bumps {@code version}; {@code contentChanged} also moves {@code content_updated_at}. */
	int updateLap(@Param("id") long id, @Param("title") String title, @Param("contentChanged") boolean contentChanged);

	int updateVisibility(@Param("id") long id, @Param("visibility") Visibility visibility);

	/** FIX-M0005-09: the published title and version follow the working copy (publish, re-publish). */
	int updatePublishedCopy(@Param("id") long id, @Param("itemsChanged") boolean itemsChanged);

	// --- lap_published_items (FIX-M0005-09: what others see of a published lap) ---

	List<LapItemRow> findPublishedItems(@Param("lapId") long lapId);

	int softDeletePublishedItems(@Param("lapId") long lapId);

	void upsertPublishedItems(@Param("items") List<LapItemRow> items);

	// --- lap_items ---

	List<LapItemRow> findItems(@Param("lapId") long lapId);

	/**
	 * Inserts new items. A key that belonged to an item deleted earlier in the same lap (e.g. undo after
	 * save) reactivates that row instead of breaking the {@code (lap_id, item_key)} unique key (DB-04).
	 */
	void upsertItems(@Param("items") List<LapItemRow> items);

	int updateItem(LapItemRow item);

	int softDeleteItems(@Param("lapId") long lapId, @Param("keys") Collection<String> keys);

	// --- delete cascade (DB-02) ---

	int softDeleteLap(@Param("id") long id);

	int softDeleteAllItems(@Param("lapId") long lapId);

	int softDeleteAllPublishedItems(@Param("lapId") long lapId);

	int softDeletePlayHistoryItems(@Param("lapId") long lapId);

	int softDeletePlayHistories(@Param("lapId") long lapId);

	int softDeleteComments(@Param("lapId") long lapId);

	int softDeleteLikes(@Param("lapId") long lapId);

	/** Download records of the copies made from this lap. A copy's own record stays (C0002-05). */
	int softDeleteDownloadsOfSource(@Param("lapId") long lapId);

}
