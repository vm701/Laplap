package dev.laplap.community;

import dev.laplap.lap.Visibility;

/** The live original a downloaded copy points at (C0002-07). */
public record SourceRow(long id, String title, Visibility visibility, String username) {
}
