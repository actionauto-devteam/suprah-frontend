/**
 * Week and day calendar (2026-12-15): appointments at the same time sit side
 * by side instead of covering each other. When there isn't room for all of
 * them, the last space becomes a "+N" block that lists the rest.
 */

export interface TimeBlock<T> {
  item: T
  /** Minutes since midnight. */
  start: number
  end: number
}

export interface PlacedBlock<T> extends TimeBlock<T> {
  /** 0 is the leftmost space. */
  lane: number
  /** How many spaces share the width here. */
  lanes: number
}

export interface MoreBlock<T> {
  items: T[]
  start: number
  end: number
  lane: number
  lanes: number
}

/** Runs of blocks that touch in time, each sorted by start. */
function overlappingRuns<T>(blocks: TimeBlock<T>[]): TimeBlock<T>[][] {
  const runs: TimeBlock<T>[][] = []
  let runEnd = -Infinity
  for (const block of [...blocks].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (block.start >= runEnd) runs.push([])
    runs[runs.length - 1].push(block)
    runEnd = Math.max(runEnd, block.end)
  }
  return runs
}

export function placeSideBySide<T>(blocks: TimeBlock<T>[], mostLanes: number): { placed: PlacedBlock<T>[]; more: MoreBlock<T>[] } {
  const placed: PlacedBlock<T>[] = []
  const more: MoreBlock<T>[] = []
  const limit = Math.max(2, Math.floor(mostLanes))

  for (const run of overlappingRuns(blocks)) {
    const laneEnds: number[] = []
    const inLanes = run.map((block) => {
      const free = laneEnds.findIndex((end) => end <= block.start)
      const lane = free === -1 ? laneEnds.length : free
      laneEnds[lane] = block.end
      return { ...block, lane }
    })
    const lanes = Math.min(laneEnds.length, limit)
    const last = limit - 1
    const tooMany = laneEnds.length > limit
    const rest: TimeBlock<T>[] = []
    for (const block of inLanes) {
      if (tooMany && block.lane >= last) rest.push(block)
      else placed.push({ ...block, lanes })
    }
    for (const group of overlappingRuns(rest)) {
      if (group.length === 1) {
        placed.push({ ...group[0], lane: last, lanes })
        continue
      }
      more.push({
        items: group.map((block) => block.item),
        start: group[0].start,
        end: Math.max(...group.map((block) => block.end)),
        lane: last,
        lanes,
      })
    }
  }
  return { placed, more }
}

/** How many appointments fit next to each other in a space this wide, in pixels. */
export const lanesThatFit = (width: number, narrowest: number, most: number): number =>
  Math.min(most, Math.max(2, Math.floor(width / narrowest)))
