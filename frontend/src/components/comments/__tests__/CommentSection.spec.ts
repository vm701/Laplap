import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CommentSection from '@/components/comments/CommentSection.vue'
import { commentsApi, type Comment } from '@/api/community'
import { useDialogStore } from '@/stores/dialog'
import { ApiError } from '@/utils/api'

function comment(id: number, fields: Partial<Comment> = {}): Comment {
  return {
    id,
    parentId: null,
    author: { username: 'bob', profileImageUrl: null },
    mentionedUsername: null,
    content: `comment ${id}`,
    createdAt: '2026-11-29T01:00:00.000Z',
    editedAt: null,
    mine: false,
    replyCount: fields.parentId ? null : 0,
    replies: fields.parentId ? null : [],
    repliesCursor: null,
    ...fields,
  }
}

const reply = comment(2, { parentId: 1 })
const root = comment(1, { replyCount: 1, replies: [reply], repliesCursor: null })

async function mountSection() {
  vi.spyOn(commentsApi, 'list').mockResolvedValue({
    items: [structuredClone(root)],
    nextCursor: null,
  })
  const wrapper = mount(CommentSection, { props: { lapId: 7 } })
  await flushPromises()
  return wrapper
}

async function replyToSecond(wrapper: Awaited<ReturnType<typeof mountSection>>, text: string) {
  const replyButtons = wrapper.findAll('button.action').filter((b) => b.text().includes('Reply'))
  await replyButtons[1]!.trigger('click')
  // FIX-C0002-04: the reply is written in the box that opens under the comment.
  await wrapper.find('form.composer.inline textarea').setValue(text)
  await wrapper.find('form.composer.inline').trigger('submit')
  await flushPromises()
}

describe('CommentSection 404 handling (DEL-03)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    // jsdom has no layout
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('a deleted comment leaves the list and keeps the draft; the lap is not reported missing', async () => {
    const wrapper = await mountSection()
    vi.spyOn(commentsApi, 'create').mockRejectedValue(
      new ApiError(404, { code: 'COMMENT_NOT_FOUND', message: 'This comment has been deleted.' }),
    )
    await replyToSecond(wrapper, 'late answer')

    expect(wrapper.emitted('lapMissing')).toBeUndefined()
    expect(wrapper.emitted('countChange')).toEqual([[-1]])
    expect(wrapper.text()).not.toContain('comment 2')
    expect(wrapper.text()).toContain('comment 1')
    expect(
      (wrapper.find('textarea[aria-label="Comment"]').element as HTMLTextAreaElement).value,
    ).toBe('late answer')
    expect(wrapper.find('.replying').exists()).toBe(false)
    expect(wrapper.find('form.composer.inline').exists()).toBe(false)
    expect(useDialogStore().toasts.map((t) => t.message)).toContain(
      "The comment you're replying to has been deleted.",
    )
  })

  it('FIX-C0002-04/-03: Reply opens a box right under that comment; the boxes have no placeholder', async () => {
    const wrapper = await mountSection()
    expect(wrapper.find('textarea[aria-label="Comment"]').attributes('placeholder')).toBeUndefined()
    const replyButtons = wrapper.findAll('button.action').filter((b) => b.text().includes('Reply'))
    await replyButtons[1]!.trigger('click')
    // comment 2 is a reply: its box opens inside its own row, right under it.
    const row = wrapper.find('.replies > li')
    expect(row.text()).toContain('comment 2')
    const box = row.find('form.composer.inline')
    expect(box.exists()).toBe(true)
    expect(box.find('textarea').attributes('placeholder')).toBeUndefined()
    expect(wrapper.findAll('form.composer.inline')).toHaveLength(1)
    await box
      .findAll('button')
      .find((b) => b.text() === 'Cancel')!
      .trigger('click')
    expect(wrapper.find('form.composer.inline').exists()).toBe(false)
  })

  it('a plain 404 means the lap is gone', async () => {
    const wrapper = await mountSection()
    vi.spyOn(commentsApi, 'create').mockRejectedValue(
      new ApiError(404, { code: 'NOT_FOUND', message: 'x' }),
    )
    await replyToSecond(wrapper, 'hello')
    expect(wrapper.emitted('lapMissing')).toHaveLength(1)
    expect(wrapper.emitted('countChange')).toBeUndefined()
  })
})
