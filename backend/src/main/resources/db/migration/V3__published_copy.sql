-- FIX-M0005-09: a published lap has two copies. `laps.title` + `lap_items` are the owner's working copy (saved
-- by the editor); `laps.published_*` + `lap_published_items` are what everyone else sees. Saving changes only the
-- working copy; publishing (PRIVATE → PUBLISHED) and re-publishing copy it over. The lap keeps its id, so likes,
-- comments and downloads stay. Additive only (INF-06).
ALTER TABLE laps
    ADD COLUMN published_title      VARCHAR(100) NULL AFTER published_at,
    ADD COLUMN published_version    INT          NULL AFTER published_title,
    ADD COLUMN published_content_at DATETIME(3)  NULL AFTER published_version;

CREATE TABLE lap_published_items (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    lap_id              BIGINT       NOT NULL,
    item_key            CHAR(36)     NOT NULL,
    parent_item_key     CHAR(36)     NULL,
    sort_order          INT          NOT NULL,
    depth               TINYINT      NOT NULL,
    content             VARCHAR(500) NOT NULL DEFAULT '',
    duration_sec        INT          NOT NULL DEFAULT 0,
    bg_color            CHAR(7)      NULL,
    text_color          CHAR(7)      NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_lap_published_items_key (lap_id, item_key),
    KEY ix_lap_published_items_order (lap_id, sort_order),
    CONSTRAINT ck_lap_published_items_depth CHECK (depth BETWEEN 1 AND 2),
    CONSTRAINT ck_lap_published_items_duration CHECK (duration_sec BETWEEN 0 AND 359999),
    CONSTRAINT fk_lap_published_items_lap FOREIGN KEY (lap_id) REFERENCES laps (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Laps published today: their current content is what others already see.
UPDATE laps
SET published_title = title,
    published_version = version,
    published_content_at = content_updated_at
WHERE visibility = 'PUBLISHED'
  AND deleted_at IS NULL;

INSERT INTO lap_published_items (lap_id, item_key, parent_item_key, sort_order, depth, content, duration_sec,
                                 bg_color, text_color)
SELECT i.lap_id, i.item_key, i.parent_item_key, i.sort_order, i.depth, i.content, i.duration_sec, i.bg_color,
       i.text_color
FROM lap_items i
JOIN laps l ON l.id = i.lap_id
WHERE l.visibility = 'PUBLISHED'
  AND l.deleted_at IS NULL
  AND i.deleted_at IS NULL;
