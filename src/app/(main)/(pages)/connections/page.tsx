import { CONNECTIONS } from '@/lib/constant'
import React from 'react'
import ConnectionCard from './_components/connection-card'
import JiraCard from './_components/jira-card'
import { currentUser } from '@clerk/nextjs/server'
import { clerkClient } from '@clerk/nextjs/server'
import { getUserData } from './_actions/get-user'

type Props = {
  searchParams?: { [key: string]: string | undefined }
}

const Connections = async (props: Props) => {

  const user = await currentUser()
  if (!user) return null

  const onUserConnections = async () => {
    const connections: Record<string, boolean> = {}
    
    // Connections are saved by each provider's callback on the server; nothing is read from the URL.

    try {
      const user_info = await getUserData(user.id)

      // Get user info with all connections - verify the actual service record exists
      if (user_info?.connections) {
        user_info.connections.forEach((connection: any) => {
          let isActuallyConnected = false
          switch (connection.type) {
            case 'GitHub':
              isActuallyConnected = !!connection.GitHub
              break
            case 'Discord':
              isActuallyConnected = !!connection.DiscordWebhook
              break
            case 'Slack':
              isActuallyConnected = !!connection.Slack
              break
            case 'Notion':
              isActuallyConnected = !!connection.Notion
              break
            default:
              isActuallyConnected = true
              break
          }
          connections[connection.type] = isActuallyConnected
        })
      }
    } catch (error) {
      console.error('Error getting user data:', error)
    }

    // Check if user has Google Drive connected
    let googleDriveConnected = false
    let googleCalendarConnected = false
    let gmailConnected = false
    try {
      const client = await clerkClient()
      const clerkUser = await client.users.getUser(user.id)
      
      // Check custom OAuth token (has Drive, Calendar, and Gmail scope)
      const googleToken = clerkUser.privateMetadata?.googleAccessToken
      googleDriveConnected = !!googleToken
      googleCalendarConnected = !!googleToken  // Same OAuth token covers Drive, Calendar, and Gmail
      gmailConnected = !!googleToken
    } catch (error) {
      console.error('Google OAuth check error:', error)
      googleDriveConnected = false
      googleCalendarConnected = false
      gmailConnected = false
    }

    return { ...connections, 'Google Drive': googleDriveConnected, 'Google Calendar': googleCalendarConnected, 'Gmail': gmailConnected }
  }

  const connections = await onUserConnections()

  return (
    <div className="relative flex flex-col gap-4">
      <h1 className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 text-4xl backdrop-blur-lg">
        Connections
      </h1>
      <div className="relative flex flex-col gap-4">
        <section className="flex flex-col gap-4 p-6 text-muted-foreground">
          Connect all your apps directly from here. You may need to connect
          these apps regularly to refresh verification
          {CONNECTIONS.map((connection) => (
            <ConnectionCard
              key={connection.title}
              description={connection.description}
              title={connection.title}
              icon={connection.image}
              type={connection.title}
              connected={connections}
            />
          ))}
          <JiraCard userId={user.id} />
        </section>
      </div>
    </div>
  )
}

export default Connections
