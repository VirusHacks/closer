"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { HardDrive, File, FolderOpen, Image, FileText, Table, Loader2, ExternalLink } from "lucide-react"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import Link from "next/link"
import { cn } from "@/lib/utils"

interface DriveFile {
  id: string
  name: string
  mimeType: string
  iconLink: string
  webViewLink: string
  createdTime: string
  modifiedTime: string
  size: string
}

interface DriveIntelligenceWidgetProps {
  files: DriveFile[]
  isLoading?: boolean
}

export default function DriveIntelligenceWidget({ files = [], isLoading }: DriveIntelligenceWidgetProps) {
  const router = useRouter()

  const getFileTypeStats = () => {
    const stats: Record<string, { count: number; icon: any; color: string }> = {}
    
    files.forEach((file) => {
      if (file.mimeType.includes('folder')) {
        stats['Folders'] = stats['Folders'] || { count: 0, icon: FolderOpen, color: 'text-yellow-500' }
        stats['Folders'].count++
      } else if (file.mimeType.includes('image')) {
        stats['Images'] = stats['Images'] || { count: 0, icon: Image, color: 'text-blue-500' }
        stats['Images'].count++
      } else if (file.mimeType.includes('pdf')) {
        stats['PDFs'] = stats['PDFs'] || { count: 0, icon: FileText, color: 'text-red-500' }
        stats['PDFs'].count++
      } else if (file.mimeType.includes('document') || file.mimeType.includes('word')) {
        stats['Docs'] = stats['Docs'] || { count: 0, icon: FileText, color: 'text-blue-600' }
        stats['Docs'].count++
      } else if (file.mimeType.includes('spreadsheet') || file.mimeType.includes('excel')) {
        stats['Sheets'] = stats['Sheets'] || { count: 0, icon: Table, color: 'text-green-600' }
        stats['Sheets'].count++
      } else {
        stats['Other'] = stats['Other'] || { count: 0, icon: File, color: 'text-muted-foreground' }
        stats['Other'].count++
      }
    })
    
    return stats
  }

  const getRecentFiles = () => {
    return files
      .sort((a, b) => new Date(b.modifiedTime).getTime() - new Date(a.modifiedTime).getTime())
      .slice(0, 5)
  }

  const fileTypeStats = getFileTypeStats()
  const recentFiles = getRecentFiles()
  const totalFiles = files.length

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <HardDrive className="h-5 w-5" />
            Drive Intelligence
          </CardTitle>
          <CardDescription>Recent files and type breakdown</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!files.length) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <HardDrive className="h-5 w-5" />
            Drive Intelligence
          </CardTitle>
          <CardDescription>Recent files and type breakdown</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <HardDrive className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm font-medium text-muted-foreground mb-1">No Drive files</p>
            <p className="text-xs text-muted-foreground">Connect Google Drive to see insights</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
      <CardHeader className="flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <HardDrive className="h-5 w-5" />
              Drive Intelligence
            </CardTitle>
            <CardDescription>
              {totalFiles} file{totalFiles !== 1 ? 's' : ''} analyzed
            </CardDescription>
          </div>
          <Link href="https://drive.google.com" target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="sm" className="text-xs">
              <ExternalLink className="h-3 w-3 mr-1" />
              Open Drive
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto space-y-4">
        {/* File Type Breakdown */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">File Type Distribution</h3>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(fileTypeStats).map(([type, data]) => {
              const Icon = data.icon
              const percentage = (data.count / totalFiles) * 100
              
              return (
                <div
                  key={type}
                  className="flex items-center gap-2 p-2 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                >
                  <Icon className={cn("h-4 w-4 flex-shrink-0", data.color)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium truncate">{type}</span>
                      <span className="text-xs text-muted-foreground">{data.count}</span>
                    </div>
                    <Progress value={percentage} className="h-1" />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Recent Files */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Recently Modified</h3>
          <div className="space-y-1">
            {recentFiles.map((file) => {
              const Icon = file.mimeType.includes('folder') ? FolderOpen : File
              const modifiedAgo = formatDistanceToNow(new Date(file.modifiedTime), { addSuffix: true })
              
              return (
                <Link
                  key={file.id}
                  href={file.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 p-2 rounded-lg border hover:bg-accent/50 hover:border-primary/50 transition-all group"
                >
                  <Icon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{modifiedAgo}</p>
                  </div>
                  <ExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                </Link>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
