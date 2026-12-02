package dev.laplap.play;

/** A live row of {@code play_history_items}: a snapshot of one item as it was played (P0001-04). */
public record PlayItemRow(Long id, long historyId, String label, int depth, int sortOrder, String content,
		int plannedSec, Integer actualSec, PlayResult result, boolean timedOut) {
}
