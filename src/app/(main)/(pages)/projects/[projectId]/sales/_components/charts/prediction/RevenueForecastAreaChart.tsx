"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Line } from "recharts";
import { TrendingUp } from "lucide-react";
import { useEffect } from "react";

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-card border rounded-lg p-3 shadow-xl">
        <p className="font-semibold text-sm text-white mb-2 border-b border-white/10 pb-2">{`Month: ${label}`}</p>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium text-white/60">Revenue:</span>
            <span className="text-sm font-bold text-white">
              {formatCurrency(data.value)}
            </span>
          </div>
          {data.type === "forecast" && (
            <>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
                <span className="text-xs text-white/60">Upper Bound:</span>
                <span className="text-xs font-semibold text-white/80">
                  {formatCurrency(data.yhat_upper || data.value)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-white/60">Lower Bound:</span>
                <span className="text-xs font-semibold text-white/60">
                  {formatCurrency(data.yhat_lower || data.value)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }
  return null;
};

export default function RevenueForecastAreaChart({ periods }: { periods: number }) {
  const { revenueForecast } = useDashboardDataContext();
  const data = revenueForecast;
  const error = revenueForecast?.error || null;
  useEffect(() => {
    if (data && !error) {
      console.log("[RevenueForecastAreaChart] Data loaded:", {
        historicalCount: data.historical?.length || 0,
        forecastCount: data.forecast?.length || 0,
        metrics: data.metrics,
      });
    }
  }, [data, error]);

  if (!data || data.error) {
    const errorMessage = error || data?.error || "No forecast available";
    const isServiceError = errorMessage?.includes("Forecast service") || errorMessage?.includes("Python service") || errorMessage?.includes("ECONNREFUSED") || errorMessage?.includes("Failed to fetch");
    
    return (
      <Card className="bg-card border">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Revenue Forecast (Prophet AI)
              </CardTitle>
              <CardDescription className="flex items-center gap-2 mt-1">
                AI-powered revenue predictions
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="h-[450px] flex flex-col items-center justify-center gap-4">
            <p className="text-white/60 text-center px-4">
              {errorMessage}
            </p>
            {isServiceError && (
              <div className="text-sm text-white/40 text-center px-4 max-w-md">
                <p className="mb-2">💡 Troubleshooting:</p>
                <ul className="list-disc list-inside space-y-1 text-left">
                  <li>Ensure Python service is running: <code className="bg-white/5 px-1 rounded text-white/60">cd forecast-service && python app.py</code></li>
                  <li>Check service URL: <code className="bg-white/5 px-1 rounded text-white/60">http://localhost:4000</code></li>
                  <li>Verify service health: <code className="bg-white/5 px-1 rounded text-white/60">curl http://localhost:4000/health</code></li>
                </ul>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data.historical || data.historical.length === 0) {
    return (
      <Card className="bg-card border">
        <CardHeader className="border-b">
          <CardTitle className="text-lg font-semibold text-white">Revenue Forecast (Prophet AI)</CardTitle>
          <CardDescription className="text-sm">AI-powered revenue predictions</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="h-[450px] flex items-center justify-center">
            <p className="text-white/60 text-center px-4">
              No historical data available for forecasting
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = [...(data.historical || []), ...(data.forecast || [])];
  const lastHistoricalIndex = data.historical?.length || 0;

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold text-white flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Revenue Forecast (Prophet AI)
            </CardTitle>
            <CardDescription className="mt-1 text-sm">
              {periods}-month projection • MAPE: {data.metrics?.mape?.toFixed(2) || "N/A"}% • 
              RMSE: {formatCurrency(data.metrics?.rmse || 0)}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4">
          <ResponsiveContainer width="100%" height={450}>
            <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorForecast" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ffffff" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0.05}/>
                </linearGradient>
                <linearGradient id="colorHistorical" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ffffff" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0.1}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" opacity={0.5} />
              <XAxis 
                dataKey="month" 
                stroke="#666"
                tick={{ fill: "#999", fontSize: 12 }}
                angle={-45}
                textAnchor="end"
                height={80}
                tickLine={{ stroke: "#333" }}
              />
              <YAxis 
                stroke="#666"
                tick={{ fill: "#999", fontSize: 12 }}
                tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                tickLine={{ stroke: "#333" }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                wrapperStyle={{ color: "#999", fontSize: "12px" }}
                iconType="circle"
              />
              {/* Confidence interval area */}
              {data.forecast && data.forecast.length > 0 && (
                <Area
                  type="monotone"
                  dataKey="yhat_upper"
                  stroke="none"
                  fill="url(#colorForecast)"
                  data={chartData.slice(lastHistoricalIndex)}
                  connectNulls
                />
              )}
              {/* Historical area */}
              <Area
                type="monotone"
                dataKey="value"
                stroke="#ffffff"
                strokeWidth={3}
                fill="url(#colorHistorical)"
                name="Historical Revenue"
                data={data.historical}
                dot={{ fill: "#ffffff", r: 5, strokeWidth: 2, stroke: "#000" }}
                activeDot={{ r: 8, fill: "#ffffff", stroke: "#000", strokeWidth: 2 }}
              />
              {/* Forecast line (dashed) */}
              <Line
                type="monotone"
                dataKey="value"
                stroke="#ffffff"
                strokeWidth={3}
                strokeDasharray="8 4"
                dot={{ fill: "#ffffff", r: 5, strokeWidth: 2, stroke: "#000" }}
                activeDot={{ r: 8, fill: "#ffffff", stroke: "#000", strokeWidth: 2 }}
                name="Forecasted Revenue"
                data={chartData.slice(lastHistoricalIndex)}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

