"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { TrendingUp } from "lucide-react";

const GRAYSCALE_COLORS = {
  "Champions": "#ffffff",
  "Loyal Customers": "#f5f5f5",
  "Potential Loyalists": "#e5e5e5",
  "New Customers": "#d4d4d4",
  "At-Risk": "#a3a3a3",
  "Lost Customers": "#737373",
};

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-card border rounded-lg p-4 shadow-xl">
        <p className="font-bold text-lg text-white mb-2">{data.payload.segment}</p>
        <p className="text-xl font-bold text-white">{data.value} customers</p>
        <p className="text-sm text-white/60 mt-1">
          {((data.value / data.payload.total) * 100).toFixed(1)}% of total customers
        </p>
      </div>
    );
  }
  return null;
};

export default function RFMBarChart() {
  const { rfmDistribution } = useDashboardDataContext();
  const rawData = rfmDistribution || [];
  const total = rawData.reduce((sum: number, item: any) => sum + item.count, 0);
  const data = rawData
    .map((item: any) => ({ ...item, total }))
    .sort((a: any, b: any) => b.count - a.count); // Sort by count descending

  // Don't render if no data
  if (data.length === 0) {
    return null;
  }

  const totalCustomers = data.reduce((sum, item) => sum + item.count, 0);
  const largestSegment = data[0]; // Already sorted

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              RFM Segment Comparison
            </CardTitle>
            <CardDescription className="mt-2">
              {largestSegment.segment} leads with {largestSegment.count} customers • Total: {totalCustomers} customers
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4 border border-white/10">
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 60 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" opacity={0.5} />
              <XAxis
                dataKey="segment"
                angle={-45}
                textAnchor="end"
                height={100}
                stroke="#666"
                tick={{ fill: "#999", fontSize: 12 }}
                tickLine={{ stroke: "#333" }}
              />
              <YAxis
                stroke="#666"
                tick={{ fill: "#999", fontSize: 12 }}
                tickLine={{ stroke: "#333" }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                {data.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={GRAYSCALE_COLORS[entry.segment as keyof typeof GRAYSCALE_COLORS] || "#ffffff"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

