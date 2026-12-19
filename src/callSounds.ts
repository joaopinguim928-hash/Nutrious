type CallSound = 'start' | 'end'

const sources: Record<CallSound, string> = {
  start: '/call-start.mp3',
  end: '/call-end.mp3',
}

const audio = new Audio(sources.start)
audio.preload = 'auto'
let current: CallSound | null = null

function play(kind: CallSound, onFinish?: () => void) {
  audio.pause()
  audio.onended = null
  audio.src = sources[kind]
  audio.currentTime = 0
  audio.loop = false
  audio.volume = 1
  current = kind

  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    if (current === kind) current = null
    onFinish?.()
  }
  audio.onended = finish
  void audio.play().catch(finish)
  if (kind === 'end') window.setTimeout(finish, 1000)
}

export function playCallSound(kind: 'start' | 'end') { play(kind) }

export function endCallWithSound(onClose: () => void) { play('end', onClose) }
