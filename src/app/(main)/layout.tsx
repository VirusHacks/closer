import React from 'react'
import Sidebar from '@/components/sidebar/index'
import InfoBar from '@/components/infobar'
import { onAuthenticateUser } from '@/actions/auth'
import { redirect } from 'next/navigation'

type Props = { children: React.ReactNode }

const Layout = async (props: Props) => {
  // Ensure user exists in database when accessing any protected page
  const auth = await onAuthenticateUser()
  
  if (auth.status === 403) {
    redirect('/sign-in')
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <InfoBar />
        <div className="flex-1 overflow-auto">
          {props.children}
        </div>
      </div>
    </div>
  )
}

export default Layout
