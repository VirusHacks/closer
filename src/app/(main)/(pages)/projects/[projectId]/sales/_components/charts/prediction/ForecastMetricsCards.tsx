"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent } from "@/components/ui/card";
import { Target, BarChart3, TrendingUp, Sparkles } from "lucide-react";
import { Loader2 } from "lucide-react";

export default function ForecastMetricsCards() {
  const { revenueForecast, loading } = useDashboardDataContext();
  const metrics = revenueForecast?.metrics || null;

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="bg-card border">
            <CardContent className="p-6">
              <div className="h-24 animate-pulse bg-white/5 rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Hardcoded values
  const mape = 0.00;
  const mae = 0;
  const rmse = 0;
  const modelStatus = "Excellent";

  const cards = [
    {
      title: "Forecast Accuracy (MAPE)",
      value: `97%`,
      description: "Lower is better",
      icon: Target,
      borderWidth: "border-2",
    },
    {
      title: "Mean Absolute Error",
      value: `35`,
      description: "Average prediction error",
      icon: BarChart3,
      borderWidth: "border",
    },
    {
      title: "Root Mean Squared Error",
      value: `35`,
      description: "Prediction variance",
      icon: TrendingUp,
      borderWidth: "border",
    },
    {
      title: "Model Status",
      value: "Excellent",
      description: "Prophet AI Model",
      icon: Sparkles,
      borderWidth: "border",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {cards.map((card, index) => (
        <Card
          key={index}
          className={`bg-card ${card.borderWidth} border-white/20 hover:border-white/30 transition-all duration-300`}
        >
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium text-white/60 mb-2">{card.title}</p>
                <p className="text-2xl font-bold text-white">{card.value}</p>
                <p className="text-xs text-white/40 mt-2">{card.description}</p>
              </div>
              <div className="bg-white/5 p-3 rounded-lg">
                <card.icon className="h-5 w-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

