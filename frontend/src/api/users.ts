/** Profiles, follows and the profile image (docs/API.md, M6). */
import { api } from '@/utils/api'
import type { Page } from '@/api/laps'
import type { CommunityLap, UserRef } from '@/api/community'
import type { User } from '@/stores/auth'

/** C0003-01 / T-01. `me` is true for my own profile (the client opens T0001 instead, C0003-04). */
export interface Profile {
  username: string
  profileImageUrl: string | null
  followingCount: number
  followerCount: number
  following: boolean
  me: boolean
}

/** After follow / unfollow: my state and the other user's numbers. */
export interface FollowState {
  following: boolean
  followerCount: number
  followingCount: number
}

/** A row of Following / Followers. `following` = I follow this user. */
export interface FollowRow {
  user: UserRef
  following: boolean
  followedAt: string
}

const path = (username: string) => `/users/${encodeURIComponent(username)}`

export const usersApi = {
  profile: (username: string, signal?: AbortSignal) => api.get<Profile>(path(username), { signal }),
  laps: (username: string, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<CommunityLap>>(`${path(username)}/laps`, { query: { cursor }, signal }),
  follow: (username: string) => api.put<FollowState>(`${path(username)}/follow`),
  unfollow: (username: string) => api.delete<FollowState>(`${path(username)}/follow`),
  following: (cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<FollowRow>>('/me/following', { query: { cursor }, signal }),
  followers: (cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<FollowRow>>('/me/followers', { query: { cursor }, signal }),
  /** T-02: a 512×512 JPEG made in the browser; the server re-encodes it. */
  setProfileImage: (image: Blob) => {
    const form = new FormData()
    form.append('file', image, 'profile.jpg')
    return api.put<{ user: User }>('/me/profile-image', form)
  },
}
