import { createContext, useContext } from 'react'
import { useStore } from 'zustand'
import type { ExperienceBridge, StageState } from '../bridge/experience'
import type { LabState } from '../bridge/workbench'
import type { PanelState } from '../symbiosis/panel'

export const BridgeContext = createContext<ExperienceBridge | null>(null)
export function useBridge() {
  const bridge = useContext(BridgeContext)
  if (!bridge) throw Error('Missing experience bridge')
  return bridge
}
export const useStage = <T>(select: (s: StageState) => T) => useStore(useBridge().stage, select)
export const useLab = <T>(select: (s: LabState) => T) => useStore(useBridge().lab.store, select)
export const useBond = <T>(select: (s: PanelState) => T) => useStore(useBridge().bond.store, select)
