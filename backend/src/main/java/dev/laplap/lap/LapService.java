package dev.laplap.lap;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.error.ErrorResponse.FieldError;
import dev.laplap.common.web.Cursor;
import dev.laplap.common.web.PageResponse;
import dev.laplap.common.web.RankCursor;
import dev.laplap.common.web.SqlLike;
import dev.laplap.community.CommunityService;
import dev.laplap.lap.LapDtos.LapSummary;
import dev.laplap.lap.LapDtos.LapView;
import dev.laplap.lap.LapDtos.LapWriteRequest;
import dev.laplap.lap.LapDtos.VisibilityResponse;
import dev.laplap.notification.NotificationService;

/**
 * The owner's laps: editor (M0005), sidebar (SB-04/05) and View all (P0002).
 * A lap that is not the caller's, or deleted, is always 404 (SEC-10, DEL-01).
 */
@Service
public class LapService {

	/** The sidebar asks for 7 local days; anything wider than a month is a client bug. */
	private static final Duration MAX_RECENT_RANGE = Duration.ofDays(31);

	private static final int MAX_RECENT_ROWS = 500;

	private final LapMapper laps;

	private final NotificationService notifications;

	private final CommunityService community;

	LapService(LapMapper laps, NotificationService notifications, CommunityService community) {
		this.laps = laps;
		this.notifications = notifications;
		this.community = community;
	}

	@Transactional
	public LapView create(long userId, LapWriteRequest body) {
		LapRules.Normalized lap = LapRules.normalize(body.title(), body.items(), 0);
		NewLap row = new NewLap(userId, lap.title(), null);
		laps.insertLap(row);
		long id = row.getId();
		List<LapItemRow> items = lap.items().stream().map(i -> withLapId(i, id)).toList();
		if (!items.isEmpty()) {
			laps.upsertItems(items);
		}
		return get(userId, id);
	}

	@Transactional(readOnly = true)
	public LapView get(long userId, long id) {
		LapRow lap = laps.findOwned(id, userId).orElseThrow(ApiException::notFound);
		return view(lap);
	}

	/**
	 * M0005-23, DB-05: saves title and the whole item tree in one transaction with an optimistic lock.
	 * Items are matched by key: new keys are inserted, changed ones updated, missing ones soft-deleted, and
	 * unchanged ones are not touched. {@code content_updated_at} moves only when title or items changed.
	 */
	@Transactional
	public LapView save(long userId, long id, LapWriteRequest body) {
		if (body.version() == null) {
			throw ApiException.validation(List.of(new FieldError("version", "must not be null")));
		}
		LapRow current = laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		if (current.version() != body.version()) {
			throw new ApiException(ErrorCode.LAP_VERSION_CONFLICT);
		}
		LapRules.Normalized next = LapRules.normalize(body.title(), body.items(), id);

		Map<String, LapItemRow> existing = laps.findItems(id).stream()
				.collect(Collectors.toMap(LapItemRow::itemKey, Function.identity()));
		List<LapItemRow> inserts = new ArrayList<>();
		List<LapItemRow> updates = new ArrayList<>();
		Set<String> kept = new HashSet<>();
		for (LapItemRow item : next.items()) {
			LapItemRow old = existing.get(item.itemKey());
			kept.add(item.itemKey());
			if (old == null) {
				inserts.add(item);
			}
			else if (!old.sameAs(item)) {
				updates.add(item);
			}
		}
		List<String> removed = existing.keySet().stream().filter(k -> !kept.contains(k)).toList();

		boolean changed = !current.title().equals(next.title()) || !inserts.isEmpty() || !updates.isEmpty()
				|| !removed.isEmpty();
		if (!changed) {
			return view(current);
		}
		// Soft-delete first: a removed key may come back later in the same list only as an insert.
		if (!removed.isEmpty()) {
			laps.softDeleteItems(id, removed);
		}
		updates.forEach(laps::updateItem);
		if (!inserts.isEmpty()) {
			laps.upsertItems(inserts);
		}
		// FIX-M0005-09: only the working copy changes; others keep seeing the published copy until a re-publish.
		laps.updateLap(id, next.title(), true);
		return get(userId, id);
	}

	/** M0005-05, D-11: applied at once and independent of saving; reactions are kept when unpublished. */
	@Transactional
	public VisibilityResponse setVisibility(long userId, long id, Visibility visibility) {
		if (visibility == null) {
			throw ApiException.validation(List.of(new FieldError("visibility", "must be PRIVATE or PUBLISHED")));
		}
		LapRow before = laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		laps.updateVisibility(id, visibility);
		if (before.visibility() != Visibility.PUBLISHED && visibility == Visibility.PUBLISHED) {
			// FIX-M0005-09: publishing shows the saved content as it is now.
			copyToPublished(before);
			// M0005-05: "your followers will be notified" (FOLLOWEE_PUBLISHED, once per lap and follower).
			notifications.published(userId, id);
		}
		LapRow lap = laps.findOwned(id, userId).orElseThrow(ApiException::notFound);
		return new VisibilityResponse(lap.visibility(), lap.publishedAt());
	}

	/**
	 * FIX-M0005-09: the separate trigger that shows saved changes of a published lap to everyone else. Likes,
	 * comments and downloads stay (same lap id). Followers get {@code FOLLOWEE_UPDATED} (at most hourly, T0004-03)
	 * when the content they see really changed. A lap that is not published is refused with 409.
	 */
	@Transactional
	public LapView republish(long userId, long id) {
		LapRow lap = laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		if (lap.visibility() != Visibility.PUBLISHED) {
			throw new ApiException(ErrorCode.LAP_NOT_PUBLISHED);
		}
		if (lap.hasUnpublishedChanges() && copyToPublished(lap)) {
			notifications.updated(userId, id);
		}
		return get(userId, id);
	}

	/** Copies the working title and items over the published copy; true when what others see changed. */
	private boolean copyToPublished(LapRow lap) {
		long id = lap.id();
		List<LapItemRow> working = laps.findItems(id);
		boolean itemsChanged = !sameItems(working, laps.findPublishedItems(id));
		if (itemsChanged) {
			laps.softDeletePublishedItems(id);
			if (!working.isEmpty()) {
				laps.upsertPublishedItems(working);
			}
		}
		laps.updatePublishedCopy(id, itemsChanged);
		return itemsChanged || !lap.title().equals(lap.publishedTitle());
	}

	private static boolean sameItems(List<LapItemRow> a, List<LapItemRow> b) {
		if (a.size() != b.size()) {
			return false;
		}
		for (int i = 0; i < a.size(); i++) {
			if (!a.get(i).itemKey().equals(b.get(i).itemKey()) || !a.get(i).sameAs(b.get(i))) {
				return false;
			}
		}
		return true;
	}

	/**
	 * SB-05, DB-02: soft-deletes the lap and everything under it in one transaction. Notifications stay
	 * (T0004-03), and so do the download records of a copy (C0002-05): only records whose source is this lap go.
	 */
	@Transactional
	public void delete(long userId, long id) {
		laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		laps.softDeleteAllItems(id);
		laps.softDeleteAllPublishedItems(id);
		laps.softDeletePlayHistoryItems(id);
		laps.softDeletePlayHistories(id);
		laps.softDeleteComments(id);
		laps.softDeleteLikes(id);
		laps.softDeleteDownloadsOfSource(id);
		laps.softDeleteLap(id);
	}

	/** SB-04: laps created in {@code [from, to)} (the client's last 7 local days, TZ-04). */
	@Transactional(readOnly = true)
	public List<LapSummary> recent(long userId, Instant from, Instant to) {
		if (!from.isBefore(to) || Duration.between(from, to).compareTo(MAX_RECENT_RANGE) > 0) {
			throw new ApiException(ErrorCode.BAD_REQUEST, "The date range is invalid.");
		}
		return laps.findCreatedBetween(userId, from, to, MAX_RECENT_ROWS).stream().map(LapSummary::of).toList();
	}

	/**
	 * P0002-01/02 and T0001-01/02: filtered, cursor based; newest first by creation time unless {@code sort}
	 * says otherwise. A STATUS cursor carries the row's visibility as a rank (1 = published).
	 */
	@Transactional(readOnly = true)
	public PageResponse<LapSummary> search(long userId, String title, Instant from, Instant to,
			Visibility visibility, LapSort sort, String cursorText, Integer size) {
		LapSort order = sort == null ? LapSort.LATEST : sort;
		int limit = PageResponse.clampSize(size);
		String titleLike = SqlLike.containsOrNull(title);
		if (order == LapSort.STATUS) {
			RankCursor cursor = RankCursor.decode(cursorText);
			Visibility cursorVisibility = cursor == null ? null
					: cursor.count() == 1 ? Visibility.PUBLISHED : Visibility.PRIVATE;
			LapSearch search = new LapSearch(userId, titleLike, from, to, visibility, order, cursorVisibility,
					cursor == null ? null : cursor.at(), cursor == null ? null : cursor.id(), limit + 1);
			return PageResponse.ofEncoded(laps.search(search), limit,
					l -> new RankCursor(l.visibility() == Visibility.PUBLISHED ? 1 : 0, l.createdAt(), l.id())
						.encode(),
					LapSummary::of);
		}
		Cursor cursor = Cursor.decode(cursorText);
		LapSearch search = new LapSearch(userId, titleLike, from, to, visibility, order, null,
				cursor == null ? null : cursor.at(), cursor == null ? null : cursor.id(), limit + 1);
		return PageResponse.of(laps.search(search), limit, l -> new Cursor(l.createdAt(), l.id()), LapSummary::of);
	}

	private LapView view(LapRow lap) {
		return LapView.of(lap, community.source(lap.sourceLapId()), laps.findItems(lap.id()));
	}

	private static LapItemRow withLapId(LapItemRow i, long lapId) {
		return new LapItemRow(null, lapId, i.itemKey(), i.parentItemKey(), i.sortOrder(), i.depth(), i.content(),
				i.durationSec(), i.bgColor(), i.textColor());
	}

}
