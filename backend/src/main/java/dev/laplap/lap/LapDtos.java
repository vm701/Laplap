package dev.laplap.lap;

import java.time.Instant;
import java.util.List;

/** Request and response bodies of {@code /api/laps/**} (shapes documented in docs/API.md). */
public final class LapDtos {

	private LapDtos() {
	}

	/**
	 * One item as the editor sends it. Items come in pre-order (M0006-04); the server derives order and depth
	 * from the list and {@code parentKey} (M0005-23).
	 */
	public record ItemInput(String key, String parentKey, String content, Integer durationSec, String bgColor,
			String textColor) {
	}

	/** {@code POST /api/laps} ignores {@code version}; {@code PUT /api/laps/{id}} requires it (DB-05). */
	public record LapWriteRequest(String title, Integer version, List<ItemInput> items) {
	}

	public record VisibilityRequest(Visibility visibility) {
	}

	public record ItemView(String key, String parentKey, String content, int durationSec, String bgColor,
			String textColor) {

		public static ItemView of(LapItemRow row) {
			return new ItemView(row.itemKey(), row.parentItemKey(), row.content(), row.durationSec(), row.bgColor(),
					row.textColor());
		}

	}

	public record LapView(long id, String title, Visibility visibility, Instant publishedAt, Instant contentUpdatedAt,
			Instant createdAt, Instant updatedAt, int version, int likeCount, int commentCount, int downloadCount,
			Long sourceLapId, List<ItemView> items) {

		static LapView of(LapRow lap, List<LapItemRow> items) {
			return new LapView(lap.id(), lap.title(), lap.visibility(), lap.publishedAt(), lap.contentUpdatedAt(),
					lap.createdAt(), lap.updatedAt(), lap.version(), lap.likeCount(), lap.commentCount(),
					lap.downloadCount(), lap.sourceLapId(), items.stream().map(ItemView::of).toList());
		}

	}

	/** A row of the sidebar (SB-04) and View all (P0002) lists. */
	public record LapSummary(long id, String title, Visibility visibility, Instant createdAt, Instant publishedAt,
			int likeCount, int commentCount, int downloadCount) {

		static LapSummary of(LapRow lap) {
			return new LapSummary(lap.id(), lap.title(), lap.visibility(), lap.createdAt(), lap.publishedAt(),
					lap.likeCount(), lap.commentCount(), lap.downloadCount());
		}

	}

	public record RecentResponse(List<LapSummary> items) {
	}

	public record VisibilityResponse(Visibility visibility, Instant publishedAt) {
	}

}
