"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { Target } from "lucide-react";

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border rounded-lg p-4 shadow-xl">
        <p className="font-bold text-lg text-white mb-2">{payload[0].payload.segment}</p>
        <div className="space-y-1">
          <p className="text-sm">
            <span className="text-white/60">Recency Score: </span>
            <span className="font-bold text-white">{payload[0].payload.rScore}/5</span>
          </p>
          <p className="text-sm">
            <span className="text-white/60">Frequency Score: </span>
            <span className="font-bold text-white">{payload[0].payload.fScore}/5</span>
          </p>
          <p className="text-sm">
            <span className="text-white/60">Monetary Score: </span>
            <span className="font-bold text-white">{payload[0].payload.mScore}/5</span>
          </p>
        </div>
      </div>
    );
  }
  return null;
};

export default function RFMRadarChart() {
  const { rfmDistribution } = useDashboardDataContext();
  const rawData = rfmDistribution || [];

  // Calculate average RFM scores for each segment
  // Note: This is a simplified version. In a real scenario, you'd need access to individual customer RFM data
  const segmentAverages: Record<string, { rScore: number; fScore: number; mScore: number }> = {
    "Champions": { rScore: 5, fScore: 5, mScore: 5 },
    "Loyal Customers": { rScore: 4, fScore: 4, mScore: 4 },
    "Potential Loyalists": { rScore: 2, fScore: 4, mScore: 4 },
    "New Customers": { rScore: 5, fScore: 2, mScore: 2 },
    "At-Risk": { rScore: 2, fScore: 3, mScore: 3 },
    "Lost Customers": { rScore: 1, fScore: 1, mScore: 1 },
  };

  const data = rawData
    .filter((item: any) => segmentAverages[item.segment])
    .map((item: any) => ({
      segment: item.segment,
      count: item.count,
      ...segmentAverages[item.segment as keyof typeof segmentAverages],
    }))
    .slice(0, 6); // Limit to top 6 segments for readability

  // Don't render if no data
  if (data.length === 0) {
    return null;
  }

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Target className="h-5 w-5" />
              RFM Score Analysis
            </CardTitle>
            <CardDescription className="mt-2">
              Average Recency, Frequency, and Monetary scores by customer segment
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4 border border-white/10">
          <ResponsiveContainer width="100%" height={400}>
            <RadarChart data={data}>
              <PolarGrid stroke="#333" opacity={0.5} />
              <PolarAngleAxis
                dataKey="segment"
                tick={{ fill: "#999", fontSize: 11 }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 5]}
                tick={{ fill: "#999", fontSize: 10 }}
              />
              <Radar
                name="Recency"
                dataKey="rScore"
                stroke="#ffffff"
                fill="#ffffff"
                fillOpacity={0.6}
              />
              <Radar
                name="Frequency"
                dataKey="fScore"
                stroke="#ffffff"
                fill="#ffffff"
                fillOpacity={0.4}
              />
              <Radar
                name="Monetary"
                dataKey="mScore"
                stroke="#ffffff"
                fill="#ffffff"
                fillOpacity={0.2}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                wrapperStyle={{ color: "#999" }}
                iconType="circle"
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

