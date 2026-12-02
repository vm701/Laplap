import type { InjectionKey } from 'vue'

/** Lets screens inside <AppLayout> leave room for the sidebar toggle when the sidebar is hidden. */
export interface SidebarContext {
  open: () => void
  isVisible: () => boolean
}

export const SIDEBAR_KEY: InjectionKey<SidebarContext> = Symbol('laplap-sidebar')
