// Playback interface used by the TypeScript app. The standalone board also supports WAV export.
export function createBank(): {
  readonly rate: number
  readonly suggested: readonly number[]
  gain(volume?: number): number
  get(role: number, voice: number): Float32Array
}
