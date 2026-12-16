declare module 'opaque-worker' {
  export { server, ready } from '@serenity-kit/opaque'
}
declare namespace Cloudflare {
  interface Env {
    DB: D1Database
    MEDIA: R2Bucket
    AUTH_LIMIT: RateLimit
    OPAQUE_SERVER_SETUP?: string
  }
}
