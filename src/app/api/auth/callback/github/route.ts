import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { onGitHubConnect } from '@/app/(main)/(pages)/connections/_actions/github-connection'
import { exchangeCodeForToken, getUserProfile, getUserInstallations } from '@/lib/github-app'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const installationId = req.nextUrl.searchParams.get('installation_id')
  const setupAction = req.nextUrl.searchParams.get('setup_action') // 'install' | 'update'

  // Detect base URL dynamically
  const protocol = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '')
  const host = req.headers.get('host') || req.nextUrl.host
  const baseUrl = process.env.NEXT_PUBLIC_URL || `${protocol}://${host}`

  // GitHub App installation callback (no code, just installation_id)
  // This happens when a user installs the app from GitHub Marketplace or the app page
  if (!code && installationId && setupAction) {
    return NextResponse.redirect(
      `${baseUrl}/connections?github_installation_id=${installationId}&github_setup_action=${setupAction}`
    )
  }

  if (!code) {
    return NextResponse.redirect(`${baseUrl}/connections?error=no_code`)
  }

  try {
    // Exchange code for access token using GitHub App OAuth
    const tokenResult = await exchangeCodeForToken(code)
    const accessToken = tokenResult.accessToken

    // Get user profile
    const userData = await getUserProfile(accessToken)

    if (!userData.login) {
      console.error('Failed to get GitHub user data')
      return NextResponse.redirect(`${baseUrl}/connections?error=github_user_failed`)
    }

    const username = userData.login

    // Try to get the user's installation of our app
    let detectedInstallationId = installationId || ''
    let appSlug = ''
    try {
      const installations = await getUserInstallations(accessToken)
      if (installations.length > 0) {
        // Use the first installation (most users will have one)
        detectedInstallationId = String(installations[0].id)
        appSlug = installations[0].app_slug || ''
      }
    } catch (err) {
      console.warn('[GITHUB_CALLBACK] Could not fetch installations:', err)
    }

    // Save on the server: tokens never travel in a URL.
    const { userId: clerkUserId } = auth()
    if (!clerkUserId) return NextResponse.redirect(`${baseUrl}/sign-in`)
    await onGitHubConnect(
      accessToken,
      username,
      clerkUserId,
      detectedInstallationId ? parseInt(detectedInstallationId) : undefined,
      appSlug || undefined,
      tokenResult.refreshToken || undefined,
      tokenResult.expiresIn || undefined
    )
    return NextResponse.redirect(`${baseUrl}/connections?connected=github`)
  } catch (error) {
    console.error('GitHub OAuth error:', error)
    return NextResponse.redirect(`${baseUrl}/connections?error=github_auth_failed`)
  }
}
