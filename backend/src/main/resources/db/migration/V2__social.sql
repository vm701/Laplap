-- M6 social: follows, notifications, My laps sort. Additive only, so the M5 code keeps working while a rolling
-- update runs both versions side by side (INF-06).

-- T0002/T0003 lists are ordered by when the follow started. A follow is one row that is reactivated (DB-04),
-- so created_at is the first follow ever; followed_at moves on every (re)follow.
ALTER TABLE follows
    ADD COLUMN followed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER followee_id,
    ADD KEY ix_follows_follower_list (follower_id, followed_at, id),
    ADD KEY ix_follows_followee_list (followee_id, followed_at, id);

UPDATE follows SET followed_at = created_at WHERE deleted_at IS NULL;

-- T0004-03: one LAP_LIKED / NEW_FOLLOWER per user and target, and one FOLLOWEE_PUBLISHED per lap and follower,
-- guaranteed by the database (DB-05) so concurrent requests cannot create two. Other types get NULL, which a
-- unique key does not compare. FOLLOWEE_UPDATED (one per lap per hour) is checked under the lap's row lock.
ALTER TABLE notifications
    ADD COLUMN dedup_key VARCHAR(80) GENERATED ALWAYS AS (
        CASE WHEN type IN ('LAP_LIKED', 'NEW_FOLLOWER', 'FOLLOWEE_PUBLISHED')
             THEN CONCAT(type, ':', recipient_id, ':', actor_id, ':', IFNULL(lap_id, 0)) END) STORED,
    ADD UNIQUE KEY uk_notifications_dedup (dedup_key),
    ADD KEY ix_notifications_lap_type (lap_id, type, created_at);

-- T0001-02: "status" order = PUBLISHED first ('PUBLISHED' > 'PRIVATE'), then newest.
ALTER TABLE laps
    ADD KEY ix_laps_user_visibility_created (user_id, visibility, created_at, id);
