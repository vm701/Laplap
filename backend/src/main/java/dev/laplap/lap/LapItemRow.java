package dev.laplap.lap;

/**
 * A row of {@code lap_items}. Items are kept in pre-order ({@code sortOrder} 0..n-1); {@code depth} is 1
 * for top-level items and 2 for sub-items, whose {@code parentItemKey} is the key of their parent.
 */
public record LapItemRow(Long id, long lapId, String itemKey, String parentItemKey, int sortOrder, int depth,
		String content, int durationSec, String bgColor, String textColor) {

	/** True when the stored row already holds exactly these values (unchanged items are not touched, M0005-23). */
	boolean sameAs(LapItemRow other) {
		return java.util.Objects.equals(parentItemKey, other.parentItemKey) && sortOrder == other.sortOrder
				&& depth == other.depth && content.equals(other.content) && durationSec == other.durationSec
				&& java.util.Objects.equals(bgColor, other.bgColor)
				&& java.util.Objects.equals(textColor, other.textColor);
	}

}
