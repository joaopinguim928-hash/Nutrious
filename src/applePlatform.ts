export function isAppleDevice(userAgent: string, platform: string): boolean {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(userAgent) || /^Mac/i.test(platform)
}

export function isAppleTouchDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/^Mac/i.test(platform) && maxTouchPoints > 1)
}
