import { useEffect } from 'react'

let bufferPromise: Promise<AudioBuffer> | null = null

function loadBuffer(context: AudioContext): Promise<AudioBuffer> {
  if (!bufferPromise) {
    bufferPromise = fetch('/call-thinking.mp3')
      .then(response => {
        if (!response.ok) throw new Error('Áudio indisponível')
        return response.arrayBuffer()
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(error => {
        bufferPromise = null
        throw error
      })
  }
  return bufferPromise
}

export function preloadThinkingSound(context: AudioContext) {
  void loadBuffer(context).catch(() => {})
}

export function useThinkingSound(context: AudioContext, thinking: boolean) {
  useEffect(() => {
    if (!thinking) return
    let active = true
    let source: AudioBufferSourceNode | null = null
    let gain: GainNode | null = null

    void loadBuffer(context).then(async buffer => {
      if (!active || context.state === 'closed') return
      if (context.state !== 'running') await context.resume()
      if (!active || context.state !== 'running') return
      gain = context.createGain()
      gain.gain.value = 0.22
      source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(gain)
      gain.connect(context.destination)
      source.start()
    }).catch(() => {})

    return () => {
      active = false
      if (source) {
        source.stop()
        source.disconnect()
      }
      gain?.disconnect()
    }
  }, [context, thinking])
}
