import { createApp } from './app.ts'
import { readConfig } from './config.ts'
import { RateLimiter } from './rateLimit.ts'
import { Site } from './static.ts'
import { Store } from './store.ts'

const apiOnly = process.argv.includes('--api-only')

try {
  const config = readConfig()
  const store = new Store(config.dataDir, config)
  const limiter = new RateLimiter()
  const server = createApp({ config, store, limiter, site: apiOnly ? null : new Site(config.distDir) })

  store.sweep()
  setInterval(() => {
    store.sweep()
    limiter.sweep()
  }, 10 * 60 * 1000).unref()

  server.on('error', (e) => {
    console.error(`Could not start: ${e.message}`)
    process.exit(1)
  })
  server.listen(config.port, config.host, () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : config.port
    console.log(`ClickProof is running at http://localhost:${port}`)
    console.log(`Studies are saved in ${config.dataDir}`)
    if (!config.publishCode) console.log('Anyone who can open this site can publish a study. Set PUBLISH_CODE to change that.')
  })

  const stop = () => {
    server.close(() => {
      store.close()
      process.exit(0)
    })
    server.closeIdleConnections()
    setTimeout(() => process.exit(0), 5000).unref()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
