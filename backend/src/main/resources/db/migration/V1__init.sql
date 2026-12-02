-- Laplap initial schema (REQUIREMENTS 10장).
-- Rules applied to every table:
--   * created_at / updated_at / deleted_at as DATETIME(3), stored in UTC (DB-01, TZ-01)
--   * utf8mb4 / utf8mb4_0900_ai_ci (DB-07)
--   * no physical deletes; deleted_at IS NULL means the row is alive (DB-02, DB-03)
-- The session time zone is forced to UTC by the JDBC settings, so CURRENT_TIMESTAMP(3) is UTC.

CREATE TABLE users (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    username            VARCHAR(20)  NOT NULL,
    password_hash       VARCHAR(100) NOT NULL,
    security_code_hash  VARCHAR(100) NOT NULL,
    profile_image_key   VARCHAR(200) NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    -- DB-04: username is unique among live rows only (case-insensitive through the _ci collation).
    active_username     VARCHAR(20)  GENERATED ALWAYS AS (IF(deleted_at IS NULL, username, NULL)) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uk_users_active_username (active_username)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE laps (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    user_id             BIGINT       NOT NULL,
    title               VARCHAR(100) NOT NULL,
    visibility          VARCHAR(16)  NOT NULL DEFAULT 'PRIVATE',
    published_at        DATETIME(3)  NULL,
    content_updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    like_count          INT          NOT NULL DEFAULT 0,
    comment_count       INT          NOT NULL DEFAULT 0,
    download_count      INT          NOT NULL DEFAULT 0,
    source_lap_id       BIGINT       NULL,
    version             INT          NOT NULL DEFAULT 0,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_laps_visibility CHECK (visibility IN ('PRIVATE', 'PUBLISHED')),
    CONSTRAINT ck_laps_counts CHECK (like_count >= 0 AND comment_count >= 0 AND download_count >= 0),
    CONSTRAINT fk_laps_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_laps_source FOREIGN KEY (source_lap_id) REFERENCES laps (id),
    -- Sidebar, View all, My laps (DB-06)
    KEY ix_laps_user_created (user_id, created_at, id),
    -- Community sorting: latest, likes, comments, downloads (M0007-03)
    KEY ix_laps_published (visibility, published_at, id),
    KEY ix_laps_published_likes (visibility, like_count, published_at, id),
    KEY ix_laps_published_comments (visibility, comment_count, published_at, id),
    KEY ix_laps_published_downloads (visibility, download_count, published_at, id),
    -- C0003 published laps of a user
    KEY ix_laps_user_published (user_id, visibility, published_at, id),
    KEY ix_laps_source (source_lap_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE lap_items (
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
    UNIQUE KEY uk_lap_items_key (lap_id, item_key),
    KEY ix_lap_items_order (lap_id, sort_order),
    CONSTRAINT ck_lap_items_depth CHECK (depth BETWEEN 1 AND 2),
    CONSTRAINT ck_lap_items_duration CHECK (duration_sec BETWEEN 0 AND 359999),
    CONSTRAINT fk_lap_items_lap FOREIGN KEY (lap_id) REFERENCES laps (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE play_histories (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    lap_id              BIGINT       NOT NULL,
    user_id             BIGINT       NOT NULL,
    status              VARCHAR(16)  NOT NULL,
    started_at          DATETIME(3)  NOT NULL,
    ended_at            DATETIME(3)  NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    KEY ix_play_histories_lap (lap_id, started_at, id),
    KEY ix_play_histories_user (user_id),
    CONSTRAINT ck_play_histories_status CHECK (status IN ('FINISHED', 'ENDED_EARLY')),
    CONSTRAINT fk_play_histories_lap FOREIGN KEY (lap_id) REFERENCES laps (id),
    CONSTRAINT fk_play_histories_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE play_history_items (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    history_id          BIGINT       NOT NULL,
    label               VARCHAR(8)   NOT NULL,
    depth               TINYINT      NOT NULL,
    sort_order          INT          NOT NULL,
    content             VARCHAR(500) NOT NULL DEFAULT '',
    planned_sec         INT          NOT NULL,
    actual_sec          INT          NULL,
    result              VARCHAR(8)   NULL,
    -- M0006-11: item moved on automatically because its time ran out (shown with a timer icon).
    timed_out           TINYINT(1)   NOT NULL DEFAULT 0,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    KEY ix_play_history_items_order (history_id, sort_order),
    CONSTRAINT ck_play_history_items_depth CHECK (depth BETWEEN 1 AND 2),
    CONSTRAINT ck_play_history_items_result CHECK (result IS NULL OR result IN ('DONE', 'FAILED')),
    CONSTRAINT fk_play_history_items_history FOREIGN KEY (history_id) REFERENCES play_histories (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE comments (
    id                  BIGINT        NOT NULL AUTO_INCREMENT,
    lap_id              BIGINT        NOT NULL,
    user_id             BIGINT        NOT NULL,
    parent_id           BIGINT        NULL,
    mentioned_user_id   BIGINT        NULL,
    content             VARCHAR(1000) NOT NULL,
    edited_at           DATETIME(3)   NULL,
    created_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)   NULL,
    PRIMARY KEY (id),
    -- Root comments newest first, replies oldest first (C0002-06)
    KEY ix_comments_lap_root (lap_id, parent_id, id),
    KEY ix_comments_parent (parent_id, id),
    KEY ix_comments_user (user_id),
    CONSTRAINT fk_comments_lap FOREIGN KEY (lap_id) REFERENCES laps (id),
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments (id),
    CONSTRAINT fk_comments_mentioned FOREIGN KEY (mentioned_user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE lap_likes (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    lap_id              BIGINT       NOT NULL,
    user_id             BIGINT       NOT NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    -- DB-04: toggled by reactivating the same row, never by inserting a new one.
    UNIQUE KEY uk_lap_likes (lap_id, user_id),
    KEY ix_lap_likes_user (user_id),
    CONSTRAINT fk_lap_likes_lap FOREIGN KEY (lap_id) REFERENCES laps (id),
    CONSTRAINT fk_lap_likes_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE lap_downloads (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    source_lap_id       BIGINT       NOT NULL,
    user_id             BIGINT       NOT NULL,
    copied_lap_id       BIGINT       NOT NULL,
    downloaded_at       DATETIME(3)  NOT NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    KEY ix_lap_downloads_source_user (source_lap_id, user_id, downloaded_at),
    KEY ix_lap_downloads_copied (copied_lap_id),
    KEY ix_lap_downloads_user (user_id),
    CONSTRAINT fk_lap_downloads_source FOREIGN KEY (source_lap_id) REFERENCES laps (id),
    CONSTRAINT fk_lap_downloads_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_lap_downloads_copied FOREIGN KEY (copied_lap_id) REFERENCES laps (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE follows (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    follower_id         BIGINT       NOT NULL,
    followee_id         BIGINT       NOT NULL,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    -- DB-04: toggled by reactivating the same row.
    UNIQUE KEY uk_follows (follower_id, followee_id),
    KEY ix_follows_followee (followee_id, follower_id),
    CONSTRAINT ck_follows_not_self CHECK (follower_id <> followee_id),
    CONSTRAINT fk_follows_follower FOREIGN KEY (follower_id) REFERENCES users (id),
    CONSTRAINT fk_follows_followee FOREIGN KEY (followee_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE notifications (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    recipient_id        BIGINT       NOT NULL,
    type                VARCHAR(32)  NOT NULL,
    actor_id            BIGINT       NOT NULL,
    lap_id              BIGINT       NULL,
    comment_id          BIGINT       NULL,
    is_read             TINYINT(1)   NOT NULL DEFAULT 0,
    created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at          DATETIME(3)  NULL,
    PRIMARY KEY (id),
    KEY ix_notifications_recipient (recipient_id, id),
    KEY ix_notifications_unread (recipient_id, is_read),
    KEY ix_notifications_dedup (recipient_id, type, actor_id, lap_id),
    CONSTRAINT ck_notifications_type CHECK (type IN ('FOLLOWEE_PUBLISHED', 'FOLLOWEE_UPDATED', 'LAP_COMMENTED',
                                                    'COMMENT_REPLIED', 'LAP_LIKED', 'NEW_FOLLOWER')),
    CONSTRAINT fk_notifications_recipient FOREIGN KEY (recipient_id) REFERENCES users (id),
    CONSTRAINT fk_notifications_actor FOREIGN KEY (actor_id) REFERENCES users (id),
    CONSTRAINT fk_notifications_lap FOREIGN KEY (lap_id) REFERENCES laps (id),
    CONSTRAINT fk_notifications_comment FOREIGN KEY (comment_id) REFERENCES comments (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
