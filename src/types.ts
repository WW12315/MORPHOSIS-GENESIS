export interface View {
  readonly kind?: 'wave'
  cx: number
  cy: number
  factor: number
  zoom: number
  quality: number
  resize(q?: number): void
  draw(frame: import('./state').Frame): void
  touchAt?(x: number, y: number): import('./runtime/types').Pick | undefined
  pick?(x: number, y: number): number
  pickPart?(x:number,y:number):import('./runtime/types').Pick | undefined
  joints?: import('./runtime/types').JointDefinition[]
  locate?(id:number):{x:number;y:number;z?:number}
  project(t: number): { x: number; y: number }
}


