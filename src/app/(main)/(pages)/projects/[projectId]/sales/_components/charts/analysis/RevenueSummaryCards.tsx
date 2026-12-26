"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, DollarSign, ShoppingCart, Users } from "lucide-react";

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

export default function RevenueSummaryCards() {
  const { monthlySales, aovTrend, topCustomers, loading } = useDashboardDataContext();

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="bg-card border">
            <CardContent className="p-6">
              <div className="h-20 animate-pulse bg-white/5 rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const totalRevenue = (monthlySales || []).reduce((sum: number, item: any) => sum + item.revenue, 0);
  const avgAOV = (aovTrend || []).length > 0 
    ? (aovTrend || []).reduce((sum: number, item: any) => sum + item.aov, 0) / (aovTrend || []).length 
    : 0;
  const totalOrders = Math.round(totalRevenue / (avgAOV || 1));
  const totalCustomers = (topCustomers || []).length;

  const stats = { totalRevenue, totalOrders, avgAOV, totalCustomers };

  const cards = [
    {
      title: "Total Revenue",
      value: formatCurrency(stats.totalRevenue),
      icon: DollarSign,
      borderWidth: "border",
    },
    {
      title: "Total Orders",
      value: stats.totalOrders.toLocaleString(),
      icon: ShoppingCart,
      borderWidth: "border",
    },
    {
      title: "Average Order Value",
      value: formatCurrency(stats.avgAOV),
      icon: TrendingUp,
      borderWidth: "border-2",
    },
    {
      title: "Total Customers",
      value: stats.totalCustomers.toLocaleString(),
      icon: Users,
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

