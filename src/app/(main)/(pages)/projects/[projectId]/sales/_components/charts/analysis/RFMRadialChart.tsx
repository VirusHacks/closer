"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Users } from "lucide-react";

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-card border rounded-lg p-3 shadow-xl">
        <p className="font-semibold text-sm text-white mb-2">{data.name}</p>
        <p className="text-sm font-bold text-white">{data.value} customers</p>
        <p className="text-xs text-white/60 mt-1">
          {((data.value / data.payload.total) * 100).toFixed(1)}% of total
        </p>
      </div>
    );
  }
  return null;
};

const GRAYSCALE_COLORS = {
  "Champions": "#ffffff",
  "Loyal Customers": "#f5f5f5",
  "Potential Loyalists": "#e5e5e5",
  "New Customers": "#d4d4d4",
  "At-Risk": "#a3a3a3",
  "Lost Customers": "#737373",
};

const RADIAN = Math.PI / 180;
const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor={x > cx ? "start" : "end"}
      dominantBaseline="central"
      className="text-xs font-bold"
    >
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

export default function RFMRadialChart() {
  const { rfmDistribution } = useDashboardDataContext();
  const rawData = rfmDistribution || [];
  const total = rawData.reduce((sum: number, item: any) => sum + item.count, 0);
  const data = rawData.map((item: any) => ({ ...item, total }));

  // Don't render if no data
  if (data.length === 0) {
    return null;
  }

  const totalCustomers = data.reduce((sum, item) => sum + item.count, 0);
  const largestSegment = data.reduce((max, item) => item.count > max.count ? item : max, data[0]);

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold text-white flex items-center gap-2">
              <Users className="h-5 w-5" />
              RFM Customer Segmentation
            </CardTitle>
            <CardDescription className="mt-1 text-sm">
              {largestSegment.segment} is largest ({largestSegment.count} customers) • Total: {totalCustomers} customers
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4">
          <ResponsiveContainer width="100%" height={400}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={renderCustomLabel}
                outerRadius={120}
                fill="#8884d8"
                dataKey="count"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={GRAYSCALE_COLORS[entry.segment as keyof typeof GRAYSCALE_COLORS] || "#ffffff"} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
              <Legend
                wrapperStyle={{ color: "#999", fontSize: "12px" }}
                iconType="circle"
                formatter={(value) => <span className="text-white/60">{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

