import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'

const isPublicRoute = createRouteMatcher([
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/webhooks(.*)',
  '/api/clerk-webhook(.*)',
  '/api/auth/callback(.*)',
  '/api/github/webhook(.*)',
  // Jira webhooks; each request must carry the connection's secret (checked in the handler).
  '/api/integrations/jira/webhook(.*)',
  // Inngest calls this from its own servers; requests are verified with INNGEST_SIGNING_KEY.
  '/api/inngest(.*)',
  // Google Drive push notifications (matched by channel resource id in the handler).
  '/api/drive-activity/notification(.*)',
  // Editor API: authenticated by personal access token in the handler
  '/api/v1(.*)',
  '/privacy',
  '/terms',
  '/',
])



const withClerk = clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    const { userId } = await auth()
    
    if (!userId) {
      const signInUrl = new URL('/sign-in', req.url)
      signInUrl.searchParams.set('redirect_url', req.url)
      return NextResponse.redirect(signInUrl)
    }
  }
})

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  // Local-only design previews with fixture data skip auth entirely (the pages 404 outside `next dev`).
  if (process.env.NODE_ENV === 'development' && req.nextUrl.pathname.startsWith('/dev/')) return NextResponse.next()
  return withClerk(req, event)
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}