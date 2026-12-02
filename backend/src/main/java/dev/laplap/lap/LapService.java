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
import dev.laplap.lap.LapDtos.LapSummary;
import dev.laplap.lap.LapDtos.LapView;
import dev.laplap.lap.LapDtos.LapWriteRequest;
import dev.laplap.lap.LapDtos.VisibilityResponse;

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

	LapService(LapMapper laps) {
		this.laps = laps;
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
		return LapView.of(lap, laps.findItems(id));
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
			return LapView.of(current, laps.findItems(id));
		}
		// Soft-delete first: a removed key may come back later in the same list only as an insert.
		if (!removed.isEmpty()) {
			laps.softDeleteItems(id, removed);
		}
		updates.forEach(laps::updateItem);
		if (!inserts.isEmpty()) {
			laps.upsertItems(inserts);
		}
		laps.updateLap(id, next.title(), true);
		return get(userId, id);
	}

	/** M0005-05, D-11: applied at once and independent of saving; reactions are kept when unpublished. */
	@Transactional
	public VisibilityResponse setVisibility(long userId, long id, Visibility visibility) {
		if (visibility == null) {
			throw ApiException.validation(List.of(new FieldError("visibility", "must be PRIVATE or PUBLISHED")));
		}
		laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		laps.updateVisibility(id, visibility);
		LapRow lap = laps.findOwned(id, userId).orElseThrow(ApiException::notFound);
		return new VisibilityResponse(lap.visibility(), lap.publishedAt());
	}

	/**
	 * SB-05, DB-02: soft-deletes the lap and everything under it in one transaction. Notifications stay
	 * (T0004-03), and so do the download records of a copy (C0002-05): only records whose source is this lap go.
	 */
	@Transactional
	public void delete(long userId, long id) {
		laps.findOwnedForUpdate(id, userId).orElseThrow(ApiException::notFound);
		laps.softDeleteAllItems(id);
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

	/** P0002-01/02: newest first by creation time, filtered, cursor based. */
	@Transactional(readOnly = true)
	public PageResponse<LapSummary> search(long userId, String title, Instant from, Instant to,
			Visibility visibility, String cursorText, Integer size) {
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		String titleLike = title == null || title.isBlank() ? null : escapeLike(title.strip());
		LapSearch search = new LapSearch(userId, titleLike, from, to, visibility,
				cursor == null ? null : cursor.at(), cursor == null ? null : cursor.id(), limit + 1);
		return PageResponse.of(laps.search(search), limit, l -> new Cursor(l.createdAt(), l.id()), LapSummary::of);
	}

	/** Escapes {@code !}, {@code %} and {@code _} for {@code LIKE ... ESCAPE '!'} (SEC-07: still bound with #{}). */
	static String escapeLike(String text) {
		return text.replace("!", "!!").replace("%", "!%").replace("_", "!_");
	}

	private static LapItemRow withLapId(LapItemRow i, long lapId) {
		return new LapItemRow(null, lapId, i.itemKey(), i.parentItemKey(), i.sortOrder(), i.depth(), i.content(),
				i.durationSec(), i.bgColor(), i.textColor());
	}

}
