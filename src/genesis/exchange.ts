import { type PeerRecord } from './peer'
import { type ExperienceRecord, check, traits, drawing, pose, name } from '../runtime/profile'
export function publicRecord(data: ExperienceRecord, shareMotion = true) {
  return {
    format: 'NOA·GUEST',
    version: 1,
    name: 'NØA / ' + String(data.traits.experience).padStart(3, '0'),
    traits: { ...data.traits, visits: 0 },
    pose: shareMotion ? data.takes.at(-1)?.frames.at(-1) : undefined,
    draw: shareMotion ? data.drawings.at(-1) : undefined,
  }
}
export function visitor(input: unknown, n: number): PeerRecord {
  const v = input as ReturnType<typeof publicRecord>
  check(v.format === 'NOA·GUEST' && v.version === 1)
  return {
    name: name(v.name),
    traits: traits(v.traits),
    pose: v.pose ? pose(v.pose, n) : undefined,
    draw: v.draw ? drawing(v.draw) : undefined,
  }
}
