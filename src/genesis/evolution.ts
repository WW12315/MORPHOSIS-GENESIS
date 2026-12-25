import { limit } from '../runtime/types'
export type Traits = {
  calm: number
  openness: number
  rhythm: number
  curiosity: number
  visits: number
  experience: number
}
export const newborn = (): Traits => ({
  calm: 0.5,
  openness: 0.5,
  rhythm: 0.5,
  curiosity: 0.5,
  visits: 0,
  experience: 0,
})
export function evolve(
  t: Traits,
  event: 'touch' | 'open' | 'fold' | 'music' | 'draw' | 'grow',
  intensity: number,
) {
  const k = 0.035 + limit(intensity) * 0.045
  t.calm = limit(t.calm + k * (1 - limit(intensity) - t.calm))
  if (event === 'open' || event === 'fold') t.openness += k * ((event === 'open' ? 1 : 0) - t.openness)
  t.rhythm = limit(
    t.rhythm + (event === 'music' ? 0.085 : 0.006) * ((event === 'music' ? 1 : 0) - t.rhythm),
  )
  t.curiosity = limit(t.curiosity + k * ((event === 'grow' || event === 'draw' ? 1 : 0.32) - t.curiosity))
  t.experience = Math.min(1e7, t.experience + 1)
}
