"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Target } from "lucide-react";

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-card border rounded-lg p-4 shadow-xl">
        <p className="font-bold text-lg text-white mb-2">{data.name}</p>
        <p className="text-xl font-bold text-white">{data.value}%</p>
      </div>
    );
  }
  return null;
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
      className="text-sm font-bold"
    >
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

export default function ForecastConfidenceRadial() {
  const { revenueForecast } = useDashboardDataContext();
  const metrics = revenueForecast?.metrics || null;

  if (!metrics) {
    return (
      <Card className="bg-card border">
        <CardHeader className="border-b">
          <CardTitle className="text-lg font-semibold">Forecast Confidence</CardTitle>
          <CardDescription>Model accuracy distribution</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="h-[450px] flex items-center justify-center">
            <p className="text-white/60">No metrics available</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Calculate confidence levels based on MAPE - NO COLOR SEMANTICS
  const mape = metrics.mape || 0;
  let confidenceLevel = "Excellent";
  let confidencePercent = 95;

  if (mape < 10) {
    confidenceLevel = "Excellent";
    confidencePercent = 95;
  } else if (mape < 20) {
    confidenceLevel = "Good";
    confidencePercent = 80;
  } else if (mape < 30) {
    confidenceLevel = "Fair";
    confidencePercent = 65;
  } else {
    confidenceLevel = "Needs Improvement";
    confidencePercent = 50;
  }

  // Monochromatic: use opacity to differentiate, NOT color
  const data = [
    { name: "Confidence", value: confidencePercent, color: "#ffffff" },
    { name: "Uncertainty", value: 100 - confidencePercent, color: "#525252" },
  ];

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Target className="h-5 w-5" />
              Forecast Confidence
            </CardTitle>
            <CardDescription className="mt-2">
              {confidenceLevel} • MAPE: {mape.toFixed(2)}%
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4 border border-white/10">
          <ResponsiveContainer width="100%" height={450}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={renderCustomLabel}
                outerRadius={140}
                fill="#8884d8"
                dataKey="value"
                startAngle={90}
                endAngle={-270}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
              <Legend
                wrapperStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                iconType="circle"
                formatter={(value) => <span className="text-foreground">{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-4 text-center">
            <p className="text-2xl font-bold text-white">
              {confidencePercent}%
            </p>
            <p className="text-sm text-white/60 mt-1">Confidence Level: {confidenceLevel}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

