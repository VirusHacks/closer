import { useRef } from 'react'

/**
 * These dialogs open from state, not from a Radix trigger, so Radix has nothing to return focus to.
 * Spread the result on the dialog content to send focus back to whatever opened it.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement as HTMLElement | null
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      opener.current?.focus()
    },
  }
}
