'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Download, FileText, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

type ExportFormat = 'CSV' | 'JSON' | 'PDF'

type Props = {
  projectId: string
}

export default function FinancialExportCard({ projectId }: Props) {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('CSV')
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handleExport = async () => {
    setIsExporting(true)
    setExportError(null)

    try {
      // Call export API
      const response = await fetch(`/api/finance/export?projectId=${projectId}&format=${selectedFormat}`)
      
      if (!response.ok) {
        throw new Error('Export failed')
      }

      // Get file blob
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)

      // Create download link
      const link = document.createElement('a')
      link.href = url
      
      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `finance-report-${timestamp}.${selectedFormat.toLowerCase()}`
      link.download = filename

      // Trigger download
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      // Cleanup
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('[EXPORT_FINANCE]', error)
      setExportError('Failed to export financial data. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const formats: { value: ExportFormat; label: string; description: string }[] = [
    { value: 'CSV', label: 'CSV', description: 'Spreadsheet format' },
    { value: 'JSON', label: 'JSON', description: 'Raw data format' },
    { value: 'PDF', label: 'PDF', description: 'Report document' },
  ]

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="h-5 w-5" />
          Export Financial Data
        </CardTitle>
        <CardDescription>Download budget, expenses, and cost reports</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Format Selection */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">EXPORT FORMAT</p>
          <div className="grid grid-cols-3 gap-3">
            {formats.map((format) => (
              <button
                key={format.value}
                onClick={() => setSelectedFormat(format.value)}
                className={cn(
                  'rounded-lg border p-4 text-center transition-all',
                  selectedFormat === format.value
                    ? 'border-white/40 bg-white/20'
                    : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
                )}
              >
                <p className="text-sm font-semibold mb-1">{format.label}</p>
                <p className="text-xs text-white/60">{format.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Export Contents */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">INCLUDED DATA</p>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">Budget overview and breakdown</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">12-week cost trend analysis</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">Resource cost breakdown by team member</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">Expense history by category</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">ROI and revenue metrics</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="text-white/70">Budget alerts and optimization suggestions</span>
            </div>
          </div>
        </div>

        {/* Export Button */}
        <Button
          onClick={handleExport}
          disabled={isExporting}
          className="w-full bg-white/10 hover:bg-white/20 border border-white/20 text-white"
        >
          <Download className="h-4 w-4 mr-2" />
          {isExporting ? 'Exporting...' : `Export as ${selectedFormat}`}
        </Button>

        {/* Error Message */}
        {exportError && (
          <div className="rounded-lg border border-white/30 bg-white/15 p-3 text-sm text-white/80">
            ⚠ {exportError}
          </div>
        )}

        {/* Info Note */}
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="flex items-start gap-3">
            <FileText className="h-5 w-5 flex-shrink-0 text-white/60" />
            <div>
              <p className="text-sm font-semibold mb-1">Export Information</p>
              <p className="text-xs text-white/60">
                Exports include all financial data for the current fiscal period. Historical data beyond
                12 weeks can be accessed through the full reporting API.
              </p>
            </div>
          </div>
        </div>

        {/* Recent Exports (Placeholder) */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">RECENT EXPORTS</p>
          <div className="text-center py-6 text-sm text-white/60">
            <Calendar className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No recent exports</p>
            <p className="text-xs mt-1">Your export history will appear here</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
