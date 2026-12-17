import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerAnalyticsHandler } from './lib/analytics'

// PRD 21.3 events go to the page's tag manager data layer when one is loaded. `track()` already
// checks analytics consent before calling this. Which analytics tool to load is still open (AX-47).
registerAnalyticsHandler((event) => {
  const w = window as unknown as { dataLayer?: unknown[] }
  if (Array.isArray(w.dataLayer)) w.dataLayer.push({ event: event.name, ...event.props })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
