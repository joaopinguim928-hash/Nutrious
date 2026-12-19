const sounds = {
  start: new Audio('/call-start.mp3'),
  end: new Audio('/call-end.mp3'),
}

let playing: HTMLAudioElement | null = null

for (const sound of Object.values(sounds)) sound.preload = 'auto'

export function playCallSound(kind: keyof typeof sounds) {
  if (playing) {
    playing.pause()
    playing.currentTime = 0
  }
  const sound = sounds[kind]
  playing = sound
  sound.currentTime = 0
  sound.onended = () => { if (playing === sound) playing = null }
  void sound.play().catch(() => { if (playing === sound) playing = null })
}
