package dev.laplap.play;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorResponse.FieldError;
import dev.laplap.common.web.Cursor;
import dev.laplap.common.web.PageResponse;
import dev.laplap.lap.LapMapper;
import dev.laplap.play.PlayDtos.PlayCreateRequest;
import dev.laplap.play.PlayDtos.PlayView;

/**
 * Play history of the caller's own laps (M0006, P0001). A play, or a lap, that is not the caller's or is deleted is
 * always 404 (SEC-10, DEL-01).
 */
@Service
public class PlayService {

	private final PlayMapper plays;

	private final LapMapper laps;

	PlayService(PlayMapper plays, LapMapper laps) {
		this.plays = plays;
		this.laps = laps;
	}

	/**
	 * M0006-10, M0006-12: stores the snapshot of a play (P0001-04). The lap row is locked so a play can never be
	 * added to a lap whose delete cascade (DB-02) is running at the same time.
	 */
	@Transactional
	public PlayView create(long userId, long lapId, PlayCreateRequest body) {
		laps.findOwnedForUpdate(lapId, userId).orElseThrow(ApiException::notFound);
		List<FieldError> errors = new ArrayList<>();
		if (body.status() == null) {
			errors.add(new FieldError("status", "must be FINISHED or ENDED_EARLY"));
		}
		if (body.startedAt() == null) {
			errors.add(new FieldError("startedAt", "must not be null"));
		}
		if (!errors.isEmpty()) {
			throw ApiException.validation(errors);
		}
		List<PlayItemRow> items = PlayRules.items(body.items());

		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		// A client clock ahead of ours must not produce a play that ends before it starts.
		Instant startedAt = body.startedAt().isAfter(now) ? now : body.startedAt().truncatedTo(ChronoUnit.MILLIS);
		NewPlay row = new NewPlay(lapId, userId, body.status(), startedAt, now);
		plays.insertPlay(row);
		long id = row.getId();
		plays.insertItems(items.stream().map(i -> withHistoryId(i, id)).toList());
		return view(plays.findOwned(id, userId).orElseThrow(ApiException::notFound));
	}

	/** P0001-01, P0001-06: newest first, cursor based, each with its items for the accordion (P0001-03). */
	@Transactional(readOnly = true)
	public PageResponse<PlayView> list(long userId, long lapId, String cursorText, Integer size) {
		laps.findOwned(lapId, userId).orElseThrow(ApiException::notFound);
		int limit = PageResponse.clampSize(size);
		Cursor cursor = Cursor.decode(cursorText);
		List<PlayRow> rows = plays.findPage(lapId, cursor == null ? null : cursor.at(),
				cursor == null ? null : cursor.id(), limit + 1);
		List<PlayRow> page = rows.size() > limit ? rows.subList(0, limit) : rows;
		Map<Long, List<PlayItemRow>> itemsByPlay = page.isEmpty() ? Map.of()
				: plays.findItems(page.stream().map(PlayRow::id).toList()).stream()
					.collect(Collectors.groupingBy(PlayItemRow::historyId));
		return PageResponse.of(rows, limit, p -> new Cursor(p.startedAt(), p.id()),
				p -> PlayView.of(p, itemsByPlay.getOrDefault(p.id(), List.of())));
	}

	/** M0006-11, M0006-12: only results change; actual times are a record and stay as played. */
	@Transactional
	public PlayView updateResults(long userId, long playId, List<PlayResult> results) {
		PlayRow play = plays.findOwned(playId, userId).orElseThrow(ApiException::notFound);
		List<PlayItemRow> items = plays.findItems(List.of(playId));
		if (results == null || results.size() != items.size()) {
			throw ApiException.validation(
					List.of(new FieldError("results", "must have one entry per item (" + items.size() + ")")));
		}
		for (PlayItemRow item : items) {
			PlayResult next = results.get(item.sortOrder());
			if (!Objects.equals(item.result(), next)) {
				plays.updateItemResult(playId, item.sortOrder(), next);
			}
		}
		return view(play);
	}

	/** P0001-05, DB-02: the play and its items in one transaction. */
	@Transactional
	public void delete(long userId, long playId) {
		plays.findOwned(playId, userId).orElseThrow(ApiException::notFound);
		plays.softDeleteItems(playId);
		plays.softDeletePlay(playId);
	}

	private PlayView view(PlayRow play) {
		return PlayView.of(play, plays.findItems(List.of(play.id())));
	}

	private static PlayItemRow withHistoryId(PlayItemRow i, long historyId) {
		return new PlayItemRow(null, historyId, i.label(), i.depth(), i.sortOrder(), i.content(), i.plannedSec(),
				i.actualSec(), i.result(), i.timedOut());
	}

}
