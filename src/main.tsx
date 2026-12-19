import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './style.css'
import './apple.css'
import { isAppleDevice, isAppleTouchDevice } from './applePlatform'

if (isAppleDevice(navigator.userAgent, navigator.platform)) {
  document.documentElement.classList.add('apple-device')
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
}
if (isAppleTouchDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) document.documentElement.classList.add('apple-touch')

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
