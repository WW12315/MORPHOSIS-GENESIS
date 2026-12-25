import { analyze, Phrase, Spectrum } from './features'
const phrase = new Phrase()
const fft = new Spectrum()
function receive({ data }: MessageEvent) {
  const frame = analyze(data.samples, data.spectrum ?? fft.read(data.samples), data.rate, data.time)
  self.postMessage({ frame, cue: phrase.sample(frame) })
}
self.onmessage = (event) => {
  if (event.data.port) event.data.port.onmessage = receive
  else receive(event)
}
