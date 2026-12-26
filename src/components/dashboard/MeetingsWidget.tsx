"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Video, Calendar, Clock, Users, Loader2, VideoIcon } from "lucide-react"
import { useGetCalls } from "@/hooks/useGetCalls"
import { useRouter } from "next/navigation"
import { formatDistanceToNow, format, differenceInMinutes } from "date-fns"

export default function MeetingsWidget() {
  const router = useRouter()
  const { upcomingCalls, isLoading } = useGetCalls()

  // Get next 3 upcoming meetings
  const nextMeetings = upcomingCalls?.slice(0, 3) || []

  // Get today's meetings count
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const todaysMeetings = upcomingCalls?.filter((call) => {
    const startsAt = new Date(call.state.startsAt!)
    return startsAt >= today && startsAt < tomorrow
  }) || []

  const getTimeUntilMeeting = (startsAt: string) => {
    const meetingTime = new Date(startsAt)
    const now = new Date()
    const minutesUntil = differenceInMinutes(meetingTime, now)

    if (minutesUntil < 60) {
      return { text: `Starts in ${minutesUntil} min`, urgent: minutesUntil <= 15 }
    }
    return { text: formatDistanceToNow(meetingTime, { addSuffix: true }), urgent: false }
  }

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Video className="h-5 w-5" />
            Upcoming Meetings
          </CardTitle>
          <CardDescription>Your scheduled video calls</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!nextMeetings.length) {
    return (
      <Card className="col-span-12 md:col-span-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Video className="h-5 w-5" />
            Upcoming Meetings
          </CardTitle>
          <CardDescription>Your scheduled video calls</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <VideoIcon className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm text-muted-foreground mb-4">No meetings scheduled</p>
            <Button
              onClick={() => router.push("/dashboard/meet-home")}
              size="sm"
              className="bg-white hover:bg-gray-50"
            >
              <Calendar className="mr-2 h-4 w-4" />
              Schedule Meeting
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12 md:col-span-8">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Video className="h-5 w-5" />
              Upcoming Meetings
            </CardTitle>
            <CardDescription>
              {todaysMeetings.length} meeting{todaysMeetings.length !== 1 ? 's' : ''} today
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/dashboard/meet-home/upcoming")}
            className="text-xs"
          >
            View All
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {nextMeetings.map((call) => {
          const startsAt = call.state.startsAt!
          const startsAtString = startsAt instanceof Date ? startsAt.toISOString() : startsAt
          const timeInfo = getTimeUntilMeeting(startsAtString)
          const meetingTime = new Date(startsAtString)
          const description = call.state.custom?.description as string || "Instant Meeting"
          const participantCount = call.state.members?.length || 0

          return (
            <div
              key={call.id}
              className="flex items-center justify-between rounded-lg border bg-card p-4 hover:bg-accent/50 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <h4 className="font-medium truncate">{description}</h4>
                <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {format(meetingTime, "MMM d, h:mm a")}
                  </span>
                  {participantCount > 0 && (
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {participantCount} participant{participantCount !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  {timeInfo.urgent ? (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-orange-500 bg-orange-500/10 px-2 py-0.5 text-xs font-semibold text-orange-500">
                      <span className="animate-pulse">●</span>
                      {timeInfo.text}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">{timeInfo.text}</span>
                  )}
                </div>
              </div>
              <Button
                onClick={() => router.push(`/dashboard/meeting/${call.id}`)}
                size="sm"
                className={timeInfo.urgent ? "bg-white hover:bg-gray-50" : ""}
              >
                <Video className="mr-1 h-4 w-4" />
                Join
              </Button>
            </div>
          )
        })}

        {/* Today's schedule visualization */}
        {todaysMeetings.length > 0 && (
          <div className="pt-4 border-t">
            <p className="text-xs text-muted-foreground mb-2">Today's Schedule</p>
            <div className="flex gap-1">
              {Array.from({ length: 24 }).map((_, hour) => {
                const hasMeeting = todaysMeetings.some((call) => {
                  const meetingHour = new Date(call.state.startsAt!).getHours()
                  return meetingHour === hour
                })
                return (
                  <div
                    key={hour}
                    className={`h-2 flex-1 rounded-sm ${
                      hasMeeting ? "bg-primary" : "bg-muted"
                    }`}
                    title={`${hour}:00`}
                  />
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
