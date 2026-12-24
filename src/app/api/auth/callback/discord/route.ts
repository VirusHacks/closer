import axios from 'axios'
import { NextResponse, NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { onDiscordConnect } from '@/app/(main)/(pages)/connections/_actions/discord-connection'
import url from 'url'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  
  // Detect the base URL from the incoming request to ensure redirect_uri matches
  const protocol = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '')
  const host = req.headers.get('host') || req.nextUrl.host
  const detectedBaseUrl = `${protocol}://${host}`
  const baseUrl = process.env.NEXT_PUBLIC_URL || detectedBaseUrl
  
  // Use the same redirect URI that was used to initiate the OAuth flow
  const redirectUri = `${baseUrl}/api/auth/callback/discord`
  
  console.log('Discord callback - Using redirect_uri:', redirectUri)
  
  if (code) {
    try {
      const data = new url.URLSearchParams()
      data.append('client_id', process.env.DISCORD_CLIENT_ID!)
      data.append('client_secret', process.env.DISCORD_CLIENT_SECRET!)
      data.append('grant_type', 'authorization_code')
      data.append('redirect_uri', redirectUri)
      data.append('code', code.toString())

      const output = await axios.post(
        'https://discord.com/api/oauth2/token',
        data,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      )

      if (output.data) {
        const access = output.data.access_token
        
        // Get user's guilds to find the guild name
        const UserGuilds: any = await axios.get(
          `https://discord.com/api/users/@me/guilds`,
          {
            headers: {
              Authorization: `Bearer ${access}`,
            },
          }
        )

        const UserGuild = UserGuilds.data.filter(
          (guild: any) => guild.id == output.data.webhook.guild_id
        )

        const guildName = UserGuild[0]?.name || 'Unknown Server'

        // Save on the server: the webhook URL is a secret and never travels in a URL.
        const { userId: clerkUserId } = auth()
        if (!clerkUserId) return NextResponse.redirect(`${baseUrl}/sign-in`)
        const hook = output.data.webhook
        await onDiscordConnect(hook.channel_id, hook.id, hook.name || '', hook.url, clerkUserId, guildName, hook.guild_id)
        return NextResponse.redirect(`${baseUrl}/connections?connected=discord`)
      }
    } catch (error) {
      console.error('Discord OAuth error:', error)
    }

    return NextResponse.redirect(`${baseUrl}/connections?error=discord_auth_failed`)
  }
  
  return NextResponse.redirect(`${baseUrl}/connections?error=no_code`)
}
