import axios from 'axios'
import { NextRequest, NextResponse } from 'next/server'
import { Client } from '@notionhq/client'
import { auth } from '@clerk/nextjs/server'
import { onNotionConnect } from '@/app/(main)/(pages)/connections/_actions/notion-connection'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  
  // Detect base URL dynamically
  const protocol = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '')
  const host = req.headers.get('host') || req.nextUrl.host
  const baseUrl = process.env.NEXT_PUBLIC_URL || `${protocol}://${host}`
  
  const encoded = Buffer.from(
    `${process.env.NOTION_CLIENT_ID}:${process.env.NOTION_API_SECRET}`
  ).toString('base64')
  
  if (code) {
    try {
      const response = await axios('https://api.notion.com/v1/oauth/token', {
        method: 'POST',
        headers: {
          'Content-type': 'application/json',
          Authorization: `Basic ${encoded}`,
          'Notion-Version': '2022-06-28',
        },
        data: JSON.stringify({
          grant_type: 'authorization_code',
          code: code,
          redirect_uri: process.env.NOTION_REDIRECT_URI!,
        }),
      })
      
      if (response) {
        const notion = new Client({
          auth: response.data.access_token,
        })
        
        const databasesPages = await notion.search({
          filter: {
            value: 'database',
            property: 'object',
          },
          sort: {
            direction: 'ascending',
            timestamp: 'last_edited_time',
          },
        })
        
        const databaseId = databasesPages?.results?.length
          ? databasesPages.results[0].id
          : ''

        // Save on the server: tokens never travel in a URL (they would land in logs and browser history).
        const { userId: clerkUserId } = auth()
        if (!clerkUserId) return NextResponse.redirect(`${baseUrl}/sign-in`)
        await onNotionConnect(
          response.data.access_token,
          response.data.workspace_id,
          response.data.workspace_icon || '',
          response.data.workspace_name || '',
          databaseId,
          clerkUserId
        )
        return NextResponse.redirect(`${baseUrl}/connections?connected=notion`)
      }
    } catch (error) {
      console.error('Notion OAuth error:', error)
      return NextResponse.redirect(`${baseUrl}/connections?error=notion_auth_failed`)
    }
  }

  return NextResponse.redirect(`${baseUrl}/connections`)
}
