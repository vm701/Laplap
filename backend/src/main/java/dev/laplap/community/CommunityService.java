package dev.laplap.community;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.laplap.common.error.ApiException;
import dev.laplap.common.error.ErrorCode;
import dev.laplap.common.web.PageResponse;
import dev.laplap.common.web.RankCursor;
import dev.laplap.common.web.SqlLike;
import dev.laplap.community.CommunityDtos.CommunityLap;
import dev.laplap.community.CommunityDtos.DownloadResponse;
import dev.laplap.community.CommunityDtos.DownloadView;
import dev.laplap.community.CommunityDtos.LapDetail;
import dev.laplap.community.CommunityDtos.LikeResponse;
import dev.laplap.community.CommunityDtos.SourceView;
import dev.laplap.community.CommunityDtos.UserRef;
import dev.laplap.lap.LapDtos.ItemView;
import dev.laplap.lap.LapItemRow;
import dev.laplap.lap.LapMapper;
import dev.laplap.lap.LapRow;
import dev.laplap.lap.NewLap;
import dev.laplap.lap.Visibility;
import dev.laplap.notification.NotificationService;
import dev.laplap.user.User;
import dev.laplap.user.UserMapper;

/**
 * The community (M0007), lap details (C0001, C0002), likes and downloads (C0002-04, C0002-05).
 * <p>
 * Every reaction first locks the lap row ({@code FOR UPDATE}), then changes the relation row and the counter in
 * the same transaction (DB-05). Locking the lap first keeps one lock order everywhere (the delete cascade also
 * starts at the lap row), so concurrent reactions and deletes cannot deadlock.
 */
@Service
public class CommunityService {

	private final CommunityMapper community;

	private final LapMapper laps;

	private final UserMapper users;

	private final NotificationService notifications;

	CommunityService(CommunityMapper community, LapMapper laps, UserMapper users,
			NotificationService notifications) {
		this.community = community;
		this.laps = laps;
		this.users = users;
		this.notifications = notifications;
	}

	/** M0007-01..04: published laps, filtered and sorted, 20 per page by default. */
	@Transactional(readOnly = true)
	public PageResponse<CommunityLap> search(String title, String publisher, Instant from, Instant to,
			CommunitySort sort, String cursorText, Integer size) {
		CommunitySort order = sort == null ? CommunitySort.LATEST : sort;
		int limit = PageResponse.clampSize(size);
		RankCursor cursor = RankCursor.decode(cursorText);
		// FIX-M0007-04: part of a username is enough (LIKE, still bound with #{}; %, _ and ! are escaped).
		String who = publisher == null ? null
				: SqlLike.containsOrNull(publisher.strip().replaceFirst("^@", "").toLowerCase(java.util.Locale.ROOT));
		CommunitySearch search = new CommunitySearch(SqlLike.containsOrNull(title), who, from, to, order,
				cursor == null ? null : cursor.count(), cursor == null ? null : cursor.at(),
				cursor == null ? null : cursor.id(), limit + 1);
		return PageResponse.ofEncoded(community.search(search), limit,
				r -> new RankCursor(r.rank(order), r.publishedAt(), r.id()).encode(), CommunityLap::of);
	}

	/** C0001 / C0002: the owner sees any of their laps, others only published ones (SEC-10, DEL-01). */
	@Transactional(readOnly = true)
	public LapDetail detail(long viewerId, long id) {
		LapRow lap = community.findViewable(id, viewerId).orElseThrow(ApiException::notFound);
		User author = users.findById(lap.userId()).orElseThrow(ApiException::notFound);
		boolean mine = lap.userId() == viewerId;
		DownloadView download = null;
		if (!mine) {
			DownloadStats stats = community.downloadStats(id, viewerId);
			download = new DownloadView(DownloadState.of(stats, lap.contentUpdatedAt()), stats.latestLiveCopyId());
		}
		List<ItemView> items = visibleItems(lap).stream().map(ItemView::of).toList();
		return new LapDetail(lap.id(), lap.title(), lap.visibility(), lap.publishedAt(), lap.createdAt(),
				lap.contentUpdatedAt(), UserRef.of(author.username(), author.profileImageKey()), mine,
				lap.likeCount(), lap.commentCount(), lap.downloadCount(), !mine && community.isLiked(id, viewerId),
				download, source(lap.sourceLapId()), items);
	}

	/**
	 * C0002-07: only the original right above; nothing to link to once it is deleted or private. Also shown in
	 * the editor (FIX-C0002-01).
	 */
	public SourceView source(Long sourceLapId) {
		if (sourceLapId == null) {
			return null;
		}
		return community.findSource(sourceLapId)
				.filter(s -> s.visibility() == Visibility.PUBLISHED)
				.map(s -> new SourceView(true, s.id(), s.title(), s.username()))
				.orElse(SourceView.UNAVAILABLE);
	}

	/** C0002-04: idempotent; the counter moves only when the like really changed (DB-04, DB-05). */
	@Transactional
	public LikeResponse setLiked(long userId, long id, boolean liked) {
		LapRow lap = lockOthersPublished(userId, id);
		int changed;
		if (liked) {
			changed = community.reactivateLike(id, userId);
			if (changed == 0) {
				changed = community.insertLike(id, userId);
			}
		}
		else {
			changed = community.softDeleteLike(id, userId);
		}
		int count = lap.likeCount();
		if (changed > 0) {
			int delta = liked ? 1 : -1;
			community.addLikeCount(id, delta);
			count += delta;
			if (liked) {
				notifications.lapLiked(lap.userId(), userId, id);
			}
		}
		return new LikeResponse(liked, count);
	}

	/**
	 * C0002-05: copies title, items and colors into a new private lap of the caller and records the download.
	 * Only the user's first download of this lap counts; {@code Downloaded} is refused with 409.
	 */
	@Transactional
	public DownloadResponse download(long userId, long id) {
		LapRow source = lockOthersPublished(userId, id);
		DownloadStats stats = community.downloadStats(id, userId);
		if (DownloadState.of(stats, source.contentUpdatedAt()) == DownloadState.DOWNLOADED) {
			throw new ApiException(ErrorCode.ALREADY_DOWNLOADED);
		}

		NewLap copy = new NewLap(userId, source.title(), id);
		laps.insertLap(copy);
		long copyId = copy.getId();
		List<LapItemRow> items = copyItems(visibleItems(source), copyId);
		if (!items.isEmpty()) {
			laps.upsertItems(items);
		}
		community.insertDownload(id, userId, copyId);

		int count = source.downloadCount();
		if (stats.records() == 0) {
			community.incrementDownloadCount(id);
			count++;
		}
		return new DownloadResponse(copyId, count, DownloadState.DOWNLOADED);
	}

	/**
	 * FIX-M0005-09: a published lap shows its published copy to everyone, the owner included (C0002 shows what
	 * others see); a private lap (C0001, owner only) shows the working copy.
	 */
	private List<LapItemRow> visibleItems(LapRow lap) {
		return lap.visibility() == Visibility.PUBLISHED ? laps.findPublishedItems(lap.id()) : laps.findItems(lap.id());
	}

	/** New keys for the copy, with each sub-item pointing at its parent's new key. */
	static List<LapItemRow> copyItems(List<LapItemRow> items, long copyId) {
		Map<String, String> keys = new HashMap<>();
		items.forEach(i -> keys.put(i.itemKey(), UUID.randomUUID().toString()));
		return items.stream()
				.map(i -> new LapItemRow(null, copyId, keys.get(i.itemKey()),
						i.parentItemKey() == null ? null : keys.get(i.parentItemKey()), i.sortOrder(), i.depth(),
						i.content(), i.durationSec(), i.bgColor(), i.textColor()))
				.toList();
	}

	/**
	 * Someone else's published lap, locked. Private or deleted laps are 404 like any missing lap (SEC-10,
	 * DEL-01); the owner's own lap is 403 (C0002-02).
	 */
	private LapRow lockOthersPublished(long userId, long id) {
		LapRow lap = community.findForUpdate(id).orElseThrow(ApiException::notFound);
		if (lap.userId() == userId) {
			throw new ApiException(ErrorCode.OWN_LAP);
		}
		if (lap.visibility() != Visibility.PUBLISHED) {
			throw ApiException.notFound();
		}
		return lap;
	}

}
