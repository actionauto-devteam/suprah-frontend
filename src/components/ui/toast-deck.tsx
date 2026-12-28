"use client"

import * as React from "react"
import { ChevronRight, XIcon } from "lucide-react"
import { toast as sonnerToast, useSonner, type Action, type ToastT } from "sonner"
import { cn } from "@/lib/utils"
import {
  clearableToasts,
  countingDownIds,
  deckIndexAfterChange,
  deckPositionLabel,
  deckSwitchLabel,
  nextDeckIndex,
  swipeAxis,
  swipeCloses,
  swipeShift,
  toastLifetime,
  waitingLifetime,
  type DeckToastId,
  type SwipeAxis,
  type SwipeEdge,
} from "@/lib/toast-deck"
import {
  isNotificationDrawerOpen,
  subscribeNotificationDrawerOpen,
  toastDeckZIndex,
} from "@/lib/notification-drawer-open"

type DeckPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "top-center" | "bottom-center"
type DeckIcons = Partial<Record<"success" | "info" | "warning" | "error" | "loading", React.ReactNode>>

export interface ToastDeckProps {
  position?: DeckPosition
  /** Distance from each screen edge, as CSS lengths. */
  offset?: { top?: string; bottom?: string; left?: string; right?: string }
  icons?: DeckIcons
  /** For toasts that don't set their own duration. */
  duration?: number
  /** Show a close button on every toast (a toast can still hide its own). */
  closeButton?: boolean
}

const isAction = (value: unknown): value is Action =>
  typeof value === "object" && value !== null && "label" in value && "onClick" in value

const show = (value: ToastT["title"]): React.ReactNode => (typeof value === "function" ? value() : value)

const sameIds = (a: readonly DeckToastId[], b: readonly DeckToastId[]) =>
  a.length === b.length && a.every((id, index) => id === b[index])

/**
 * The app's toasts as ONE card (2026-11-13). Every screen keeps calling
 * sonner's toast(); this reads sonner's list of open toasts and shows one of
 * them. With several open, a row under the message shows the next one
 * (1 → 2 → 3 → 1 …) or clears them all. A new toast shows at once; waiting
 * toasts close by themselves after a while, so they can't pile up. Pointing at
 * the card or tabbing into it pauses the countdown.
 */
export function ToastDeck({ position = "top-right", offset = {}, icons = {}, duration, closeButton = true }: ToastDeckProps) {
  const { toasts } = useSonner()
  const ids = React.useMemo(() => toasts.map((toast) => toast.id), [toasts])

  // Which toast is on show, kept with the list it was chosen from.
  const [deck, setDeck] = React.useState<{ ids: DeckToastId[]; index: number }>({ ids: [], index: 0 })
  if (!sameIds(deck.ids, ids)) {
    setDeck({ ids, index: deckIndexAfterChange(deck.ids, ids, deck.ids[deck.index] ?? null, deck.index) })
  }
  const count = toasts.length
  const index = Math.min(deck.index, Math.max(count - 1, 0))
  const shown: ToastT | undefined = toasts[index]
  const shownId = shown?.id

  const card = React.useRef<HTMLDivElement>(null)
  const [pointedAt, setPointedAt] = React.useState(false)
  const [tabbedInto, setTabbedInto] = React.useState(false)
  // The card is gone, so nothing points at it any more. Browsers don't say so
  // when the thing under the mouse disappears.
  if (count === 0 && (pointedAt || tabbedInto)) {
    setPointedAt(false)
    setTabbedInto(false)
  }
  const interacting = pointedAt || tabbedInto
  // The same when the button that had the keyboard's focus closed with its toast.
  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!card.current?.contains(document.activeElement)) setTabbedInto(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [shownId])

  const [pageHidden, setPageHidden] = React.useState(false)
  React.useEffect(() => {
    const update = () => setPageHidden(document.visibilityState === "hidden")
    update()
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])

  // The Notifications panel already lists these messages. Hide the floating
  // stack while that panel is open so it cannot cover the panel header.
  const [notificationDrawerOpen, setNotificationDrawerOpen] = React.useState(isNotificationDrawerOpen)
  const useBrowserLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect
  useBrowserLayoutEffect(() => subscribeNotificationDrawerOpen(setNotificationDrawerOpen), [])

  // Time left per toast: on screen, and waiting behind another one. A toast's
  // own time only runs while it's on screen (or the one on screen is still
  // loading, see countingDownIds); a waiting toast closes after its waiting time.
  const remaining = React.useRef(new Map<DeckToastId, { onScreen: number; waiting: number; key: string }>())
  React.useEffect(() => {
    for (const id of [...remaining.current.keys()]) {
      if (!ids.includes(id)) remaining.current.delete(id)
    }
  }, [ids])

  const dismiss = React.useCallback((toast: ToastT) => {
    remaining.current.delete(toast.id)
    sonnerToast.dismiss(toast.id)
  }, [])
  const close = React.useCallback(
    (toast: ToastT) => {
      toast.onDismiss?.(toast)
      dismiss(toast)
    },
    [dismiss],
  )
  const clearAll = React.useCallback(() => clearableToasts(toasts).forEach(close), [toasts, close])

  const counting = React.useMemo(() => countingDownIds(toasts, index, duration), [toasts, index, duration])
  React.useEffect(() => {
    if (interacting || pageHidden || notificationDrawerOpen) return
    const stops: Array<() => void> = []
    for (const toast of toasts) {
      // A loading toast that turns into success starts a fresh countdown.
      const key = `${toast.type ?? ""}:${toast.duration ?? ""}`
      let entry = remaining.current.get(toast.id)
      if (!entry || entry.key !== key) {
        entry = { onScreen: toastLifetime(toast, duration), waiting: waitingLifetime(toast, duration), key }
        remaining.current.set(toast.id, entry)
      }
      const clock = counting.includes(toast.id) ? "onScreen" : "waiting"
      if (entry[clock] === Infinity || (clock === "waiting" && toast.id === shownId)) continue
      const current = entry
      const startedAt = Date.now()
      const timer = window.setTimeout(() => {
        toast.onAutoClose?.(toast)
        dismiss(toast)
      }, current[clock])
      stops.push(() => {
        window.clearTimeout(timer)
        current[clock] = Math.max(0, current[clock] - (Date.now() - startedAt))
      })
    }
    return () => stops.forEach((stop) => stop())
  }, [toasts, counting, shownId, interacting, pageHidden, notificationDrawerOpen, duration, dismiss])

  const showNext = React.useCallback(() => {
    setDeck((current) => ({ ...current, index: nextDeckIndex(current.index, current.ids.length) }))
  }, [])

  const vertical = position.startsWith("bottom") ? "bottom" : "top"
  const horizontal = position.endsWith("left") ? "left" : position.endsWith("center") ? "center" : "right"

  if (notificationDrawerOpen) return null

  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      aria-relevant="additions text"
      data-toast-deck=""
      className={cn(
        "pointer-events-none fixed flex left-[var(--toast-deck-left)] right-[var(--toast-deck-right)]",
        horizontal === "right" && "sm:left-auto",
        horizontal === "left" && "sm:right-auto",
        horizontal === "center" && "sm:left-1/2 sm:right-auto sm:-translate-x-1/2",
      )}
      style={
        {
          [vertical]: offset[vertical] ?? "1rem",
          "--toast-deck-left": offset.left ?? "1rem",
          "--toast-deck-right": offset.right ?? "1rem",
          zIndex: toastDeckZIndex(notificationDrawerOpen),
        } as React.CSSProperties
      }
    >
      {shown ? (
        <div
          ref={card}
          className="pointer-events-auto w-full sm:w-[356px]"
          onPointerEnter={() => setPointedAt(true)}
          onPointerLeave={() => setPointedAt(false)}
          // Only the keyboard's focus pauses the countdown: a tap leaves focus
          // on the button it pressed, with nobody there any more.
          onFocus={(event) => setTabbedInto(event.target.matches(":focus-visible"))}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTabbedInto(false)
          }}
        >
          <DeckCard
            toast={shown}
            icons={icons}
            closeButton={closeButton}
            edge={vertical}
            index={index}
            count={count}
            onNext={showNext}
            onClearAll={clearAll}
            onClose={close}
            onAct={dismiss}
          />
        </div>
      ) : null}
    </section>
  )
}

/**
 * Swipe a toast sideways, or towards its edge of the screen, to close it. A
 * swipe can start anywhere on the card, buttons included: a press only becomes
 * a swipe once it has moved, and then it doesn't press the button.
 */
function useSwipeToClose(edge: SwipeEdge, enabled: boolean, onClose: () => void) {
  const press = React.useRef<{ x: number; y: number; axis: SwipeAxis | null } | null>(null)
  const swiped = React.useRef(false)
  const [drag, setDrag] = React.useState<{ axis: SwipeAxis; shift: number } | null>(null)

  const end = () => {
    press.current = null
    setDrag(null)
  }
  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      swiped.current = false
      if (!enabled || !event.isPrimary || event.button !== 0) return
      press.current = { x: event.clientX, y: event.clientY, axis: null }
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      const start = press.current
      if (!start) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!start.axis) {
        start.axis = swipeAxis(dx, dy)
        if (!start.axis) return
        swiped.current = true
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }
      setDrag({ axis: start.axis, shift: swipeShift(start.axis, dx, dy, edge) })
    },
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
      const start = press.current
      end()
      if (!start?.axis) return
      const shift = swipeShift(start.axis, event.clientX - start.x, event.clientY - start.y, edge)
      if (swipeCloses(start.axis, shift)) onClose()
    },
    onPointerCancel: end,
    onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
      if (!swiped.current) return
      swiped.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
  const style: React.CSSProperties = drag
    ? {
        transform: drag.axis === "x" ? `translateX(${drag.shift}px)` : `translateY(${drag.shift}px)`,
        opacity: Math.max(0.3, 1 - Math.abs(drag.shift) / 200),
      }
    : {}
  return { handlers, style, dragging: drag !== null }
}

/** Whether an element's text is taller than the room it has. */
function useOverflows() {
  const [overflows, setOverflows] = React.useState(false)
  const box = React.useRef<HTMLDivElement>(null)
  const content = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const outer = box.current
    const inner = content.current
    if (!outer || !inner || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => setOverflows(outer.scrollHeight > outer.clientHeight + 1))
    observer.observe(outer)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [])
  return { box, content, overflows }
}

function DeckCard({
  toast,
  icons,
  closeButton,
  edge,
  index,
  count,
  onNext,
  onClearAll,
  onClose,
  onAct,
}: {
  toast: ToastT
  icons: DeckIcons
  closeButton: boolean
  edge: SwipeEdge
  index: number
  count: number
  onNext: () => void
  onClearAll: () => void
  onClose: (toast: ToastT) => void
  onAct: (toast: ToastT) => void
}) {
  const swipe = useSwipeToClose(edge, toast.dismissible !== false, () => onClose(toast))
  const entrance = "animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none"
  const follow = !swipe.dragging && "transition-[transform,opacity] duration-200"

  // 40 px to look at, 44 px to tap.
  const rowButton =
    "relative flex h-10 items-center rounded-[calc(var(--radius)-2px)] px-2.5 text-xs font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
  const deckButtons =
    count > 1 ? (
      <div className="ml-auto flex shrink-0 items-center">
        <button type="button" onClick={onClearAll} aria-label={`Clear all ${count} messages`} className={rowButton}>
          Clear all
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label={deckSwitchLabel(index, count)}
          title="Show the next message"
          className={cn(rowButton, "gap-0.5 tabular-nums")}
        >
          <span aria-hidden="true">{deckPositionLabel(index, count)}</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    ) : null

  // A fully custom toast keeps its own look; the buttons sit under it.
  if (toast.jsx) {
    return (
      <div
        className={cn("flex w-full touch-none flex-col gap-1.5", entrance, follow)}
        style={swipe.style}
        {...swipe.handlers}
      >
        <div key={toast.id}>{toast.jsx}</div>
        {deckButtons ? (
          <div className="ml-auto rounded-[var(--radius)] border border-border bg-popover shadow-lg">{deckButtons}</div>
        ) : null}
      </div>
    )
  }

  const type = toast.type ?? "default"
  const icon =
    toast.icon !== undefined
      ? toast.icon
      : type === "success" || type === "info" || type === "warning" || type === "error" || type === "loading"
        ? icons[type]
        : null
  const showClose = (toast.closeButton ?? closeButton) && toast.dismissible !== false && type !== "loading"

  // 32 px to look at, 44 px to tap.
  const choice =
    "relative flex min-h-8 items-center rounded-[6px] px-3 py-1 text-xs font-medium after:absolute after:inset-x-0 after:-inset-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
  const choices =
    toast.action || toast.cancel ? (
      <div className="flex max-w-full flex-wrap items-center gap-2">
        {React.isValidElement(toast.cancel) ? (
          toast.cancel
        ) : isAction(toast.cancel) ? (
          <button
            type="button"
            style={toast.cancelButtonStyle}
            onClick={(event) => {
              ;(toast.cancel as Action).onClick?.(event)
              onAct(toast)
            }}
            className={cn(choice, "bg-muted text-foreground", toast.classNames?.cancelButton)}
          >
            {toast.cancel.label}
          </button>
        ) : null}
        {React.isValidElement(toast.action) ? (
          toast.action
        ) : isAction(toast.action) ? (
          <button
            type="button"
            style={toast.actionButtonStyle}
            onClick={(event) => {
              ;(toast.action as Action).onClick(event)
              if (!event.defaultPrevented) onAct(toast)
            }}
            className={cn(
              choice,
              "bg-primary text-primary-foreground transition-opacity hover:opacity-90",
              toast.classNames?.actionButton,
            )}
          >
            {toast.action.label}
          </button>
        ) : null}
      </div>
    ) : null

  // With one message open its choice sits on the right: under the close button,
  // or beside it when the message is only a title. With several open it joins
  // the row under the message. So the text keeps its width and the card stays small.
  const choicesBeside = choices && !deckButtons
  const titleOnly = !toast.description

  return (
    <div
      data-type={type}
      className={cn(
        "relative w-full touch-none rounded-[var(--radius)] border border-border bg-popover text-[13px] text-popover-foreground shadow-lg [overflow-wrap:anywhere]",
        entrance,
        follow,
        toast.className,
        toast.classNames?.toast,
      )}
      style={{ ...toast.style, ...swipe.style }}
      {...swipe.handlers}
    >
      <div
        className={cn(
          "flex gap-3 px-4",
          deckButtons ? "pt-2.5" : !choicesBeside ? "py-3" : titleOnly ? "items-center py-1.5" : "py-2.5",
          choicesBeside && titleOnly && showClose && "pr-11",
        )}
      >
        <DeckMessage key={toast.id} toast={toast} icon={icon} besideClose={showClose && !choicesBeside} />
        {choicesBeside ? (
          <div className={cn("max-w-[45%] shrink-0", !titleOnly && "self-end", !titleOnly && showClose && "pt-6.5")}>{choices}</div>
        ) : null}
      </div>
      {deckButtons ? (
        <div className="flex flex-wrap items-center gap-x-2 pl-4 pr-1">
          {choices}
          {deckButtons}
        </div>
      ) : null}
      {showClose ? (
        // 28 px to look at, 44 px to tap, all of it inside the card.
        <button
          type="button"
          aria-label="Close"
          onClick={() => onClose(toast)}
          className={cn(
            "group absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none",
            toast.classNames?.closeButton,
          )}
        >
          <span className="flex size-7 items-center justify-center rounded-full transition-colors group-hover:bg-muted group-focus-visible:ring-2 group-focus-visible:ring-ring">
            <XIcon className="size-4" aria-hidden="true" />
          </span>
        </button>
      ) : null}
    </div>
  )
}

/** The message in full. A very long one scrolls inside the card, so it can't cover the screen. */
function DeckMessage({ toast, icon, besideClose }: { toast: ToastT; icon: React.ReactNode; besideClose: boolean }) {
  const { box, content, overflows } = useOverflows()
  const title = show(toast.title)
  const description = show(toast.description)
  return (
    <div className="flex min-w-0 flex-1 items-start gap-1.5">
      {icon ? (
        <span className={cn("flex h-5 w-4 shrink-0 items-center", toast.classNames?.icon)} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <div
        ref={box}
        // Only a message that has to scroll keeps the up and down swipe for itself.
        className={cn("max-h-[30dvh] min-w-0 flex-1 overflow-y-auto overscroll-contain", overflows ? "touch-pan-y" : "touch-none", overflows && besideClose && "mr-5")}
        {...(overflows ? { tabIndex: 0, role: "group", "aria-label": "Message" } : {})}
      >
        <div ref={content} className={cn("flex flex-col gap-0.5", toast.classNames?.content)}>
          {title ? (
            <div className={cn("font-medium leading-normal text-foreground", besideClose && !overflows && "pr-5", toast.classNames?.title)}>{title}</div>
          ) : null}
          {description ? (
            <div className={cn("leading-[1.4] text-foreground/90", toast.descriptionClassName, toast.classNames?.description)}>
              {description}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
