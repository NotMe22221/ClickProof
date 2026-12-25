import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { RemoteResults } from './components/RemoteResults.tsx'
import { RemoteTester } from './components/RemoteTester.tsx'
import { hasServer, readPage } from './lib/server.ts'

// Tester and founder links exist only on a ClickProof server. A static site is always the one-laptop app.
const page = hasServer() ? readPage(window.location) : { name: 'app' as const }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {page.name === 'app' && <App />}
    {page.name === 'tester' && <RemoteTester id={page.id} />}
    {page.name === 'results' && <RemoteResults id={page.id} token={page.token} />}
  </StrictMode>,
)
