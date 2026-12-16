import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import type { SiteData } from './site'

// 公开页用普通链接导航，只接管服务端生成的阅读区域。后台保留完整路由。
const publication = document.getElementById('publication')
if (publication) {
  const { PublicSite } = await import('./site')
  const data = JSON.parse(publication.dataset.page!) as SiteData | null
  if (data?.article)
    data.article.html = publication.querySelector('article')!.innerHTML
  else if (data?.path === '/archive')
    data.archive = { __html: publication.querySelector('#archive')!.innerHTML }
  startTransition(() => {
    hydrateRoot(publication, <PublicSite data={data} />)
  })
} else {
  const { StartClient } = await import('@tanstack/react-start/client')
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>
    )
  })
}
