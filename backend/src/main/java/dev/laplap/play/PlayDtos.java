package dev.laplap.play;

import java.time.Instant;
import java.util.List;

/** Request and response bodies of the play history API (shapes documented in docs/API.md). */
public final class PlayDtos {

	private PlayDtos() {
	}

	/**
	 * One played item, in play order (pre-order, M0006-04). The server derives the number label ({@code 3},
	 * {@code 3-1}) from the order and depth, so the stored snapshot is always consistent.
	 */
	public record PlayItemInput(Integer depth, String content, Integer plannedSec, Integer actualSec,
			PlayResult result, Boolean timedOut) {
	}

	/** {@code POST /api/laps/{id}/plays}: the snapshot of what was played (P0001-04). */
	public record PlayCreateRequest(PlayStatus status, Instant startedAt, List<PlayItemInput> items) {
	}

	/** {@code PATCH /api/plays/{playId}}: the result of every item in order (M0006-11: times never change). */
	public record PlayResultsRequest(List<PlayResult> results) {
	}

	public record PlayItemView(String label, int depth, String content, int plannedSec, Integer actualSec,
			PlayResult result, boolean timedOut) {

		static PlayItemView of(PlayItemRow row) {
			return new PlayItemView(row.label(), row.depth(), row.content(), row.plannedSec(), row.actualSec(),
					row.result(), row.timedOut());
		}

	}

	/** P0001-02: ✓ 5 · ✕ 2 · – 1. */
	public record Summary(int done, int failed, int empty) {

		static Summary of(List<PlayItemRow> items) {
			int done = 0;
			int failed = 0;
			for (PlayItemRow item : items) {
				if (item.result() == PlayResult.DONE) {
					done++;
				}
				else if (item.result() == PlayResult.FAILED) {
					failed++;
				}
			}
			return new Summary(done, failed, items.size() - done - failed);
		}

	}

	public record PlayView(long id, long lapId, PlayStatus status, Instant startedAt, Instant endedAt,
			Summary summary, List<PlayItemView> items) {

		static PlayView of(PlayRow play, List<PlayItemRow> items) {
			return new PlayView(play.id(), play.lapId(), play.status(), play.startedAt(), play.endedAt(),
					Summary.of(items), items.stream().map(PlayItemView::of).toList());
		}

	}

}
