type CallSound = 'start' | 'end' | 'thinking'

const sources: Record<CallSound, string> = {
  start: '/call-start.mp3',
  end: '/call-end.mp3',
  thinking: '/call-thinking.mp3',
}

// Reutilizar o mesmo elemento ajuda o Safari a tocar o som de "pensando"
// depois que o usuário iniciou a chamada com um toque.
const audio = new Audio(sources.start)
audio.preload = 'auto'
let current: CallSound | null = null

function play(kind: CallSound, onFinish?: () => void) {
  audio.pause()
  audio.onended = null
  audio.src = sources[kind]
  audio.currentTime = 0
  audio.loop = kind === 'thinking'
  audio.volume = kind === 'thinking' ? 0.22 : 1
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

export function playThinkingSound() {
  if (current !== 'thinking') play('thinking')
}

export function stopThinkingSound() {
  if (current !== 'thinking') return
  audio.pause()
  audio.currentTime = 0
  audio.onended = null
  current = null
}

export function endCallWithSound(onClose: () => void) { play('end', onClose) }
