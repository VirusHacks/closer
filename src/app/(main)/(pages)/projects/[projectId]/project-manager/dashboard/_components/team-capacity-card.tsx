'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Users,
  AlertCircle,
  TrendingUp,
  User,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type TeamMember = {
  id: string
  name: string
  image?: string
  role: string
  assignedIssues: number
  capacity: number // percentage (0-100+)
  availability: 'available' | 'limited' | 'unavailable'
}

type Props = {
  projectId: string
  members: TeamMember[]
  totalCapacity: number // percentage
}

const TeamCapacityCard = ({ projectId, members, totalCapacity }: Props) => {
  const overloadedMembers = members.filter(m => m.capacity > 100)
  const availableMembers = members.filter(m => m.availability === 'available' && m.capacity < 80)

  const getCapacityColor = (capacity: number) => {
    if (capacity > 100) return 'text-red-500 font-bold'
    if (capacity > 80) return 'text-yellow-500 font-semibold'
    if (capacity > 50) return 'text-green-500 font-medium'
    return 'text-blue-500 font-normal'
  }

  const getCapacityBgColor = (capacity: number) => {
    if (capacity > 100) return 'bg-red-500'
    if (capacity > 80) return 'bg-yellow-500'
    if (capacity > 50) return 'bg-green-500'
    return 'bg-blue-500'
  }

  const getAvailabilityBadge = (availability: string) => {
    switch (availability) {
      case 'available':
        return <Badge variant="outline" className="h-5 border-green-500/30 bg-green-500/10 text-green-500 text-[10px]">Available</Badge>
      case 'limited':
        return <Badge variant="outline" className="h-5 border-yellow-500/30 bg-yellow-500/10 text-yellow-500 text-[10px]">Limited</Badge>
      case 'unavailable':
        return <Badge variant="outline" className="h-5 border-red-500/30 bg-red-500/10 text-red-500 text-[10px]">Unavailable</Badge>
      default:
        return null
    }
  }

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5" />
            Team Capacity
          </CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-semibold">{totalCapacity}%</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Overall Capacity Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Team Utilization</span>
            <span className={cn('font-semibold', getCapacityColor(totalCapacity))}>
              {totalCapacity > 100 ? 'Overloaded' : totalCapacity > 80 ? 'High' : totalCapacity > 50 ? 'Optimal' : 'Available'}
            </span>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-muted/20">
            <div
              className={cn('h-full transition-all duration-300', getCapacityBgColor(totalCapacity))}
              style={{ width: `${Math.min(totalCapacity, 100)}%` }}
            />
          </div>
        </div>

        {/* Alerts */}
        {overloadedMembers.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-500">
                {overloadedMembers.length} team member{overloadedMembers.length > 1 ? 's' : ''} overloaded
              </p>
              <p className="text-xs text-muted-foreground">
                Consider redistributing work or adjusting sprint scope
              </p>
            </div>
          </div>
        )}

        {/* Team Members List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Team Members</h3>
            <span className="text-xs text-muted-foreground">{members.length} members</span>
          </div>

          {members.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-6 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#111111]">
                <Users className="h-5 w-5 text-gray-400" />
              </div>
              <p className="text-sm text-muted-foreground">No team members</p>
            </div>
          ) : (
            <div className="space-y-2">
              {members.slice(0, 5).map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-4 rounded-lg border border-[#222222] bg-[#111111] p-4"
                >
                  {/* Avatar */}
                  <div className="relative h-10 w-10 flex-shrink-0">
                    {member.image ? (
                      <Image
                        src={member.image}
                        alt={member.name}
                        fill
                        className="rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#222222]">
                        <User className="h-5 w-5 text-gray-400" />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{member.name}</p>
                      {getAvailabilityBadge(member.availability)}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                      <span>{member.role}</span>
                      <span>•</span>
                      <span>{member.assignedIssues} issues</span>
                    </div>
                  </div>

                  {/* Capacity */}
                  <div className="flex flex-col items-end gap-1">
                    <span className={cn('text-sm font-semibold', getCapacityColor(member.capacity))}>
                      {member.capacity}%
                    </span>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted/20">
                      <div
                        className={cn('h-full transition-all duration-300', getCapacityBgColor(member.capacity))}
                        style={{ width: `${Math.min(member.capacity, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
              {members.length > 5 && (
                <Link href={`/projects/${projectId}/project-manager/team`}>
                  <Button variant="ghost" size="sm" className="w-full text-xs">
                    View all {members.length} members
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5 text-green-500" />
              Available
            </div>
            <span className="text-lg font-semibold">{availableMembers.length}</span>
            <span className="text-xs text-muted-foreground">members</span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <AlertCircle className="h-3.5 w-3.5 text-red-500" />
              Overloaded
            </div>
            <span className="text-lg font-semibold text-red-500">{overloadedMembers.length}</span>
            <span className="text-xs text-muted-foreground">members</span>
          </div>
        </div>

        {/* Action */}
        <Link href={`/projects/${projectId}/project-manager/team`}>
          <Button variant="outline" className="w-full">
            Manage Team
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}

export default TeamCapacityCard
