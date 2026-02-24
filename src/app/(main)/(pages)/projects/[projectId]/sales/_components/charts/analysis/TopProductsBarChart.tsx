"use client";

import { useDashboardDataContext } from "../../DashboardDataProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Package } from "lucide-react";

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
    const value = payload[0].value as number;
    return (
      <div className="bg-card border rounded-lg p-3 shadow-xl max-w-xs">
        <p className="font-semibold text-sm text-white mb-2 break-words">{label}</p>
        <p className="text-sm font-bold text-white">{formatCurrency(value)}</p>
      </div>
    );
  }
  return null;
};

const GRAYSCALE_COLORS = ["#ffffff", "#f5f5f5", "#e5e5e5", "#d4d4d4", "#a3a3a3", "#8c8c8c", "#737373", "#525252", "#404040", "#262626"];

export default function TopProductsBarChart() {
  const { topProducts } = useDashboardDataContext();
  const data = topProducts || [];

  // Don't render if no data
  if (data.length === 0) {
    return null;
  }

  const truncatedData = data.map((item) => ({
    ...item,
    displayName: item.product.length > 35 ? item.product.substring(0, 35) + "..." : item.product,
    fullName: item.product,
  }));

  const topProduct = data[0];
  const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0);

  return (
    <Card className="bg-card border">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold text-white flex items-center gap-2">
              <Package className="h-5 w-5" />
              Top Products by Revenue
            </CardTitle>
            <CardDescription className="mt-1 text-sm">
              {topProduct.product.length > 50 ? topProduct.product.substring(0, 50) + "..." : topProduct.product} leads with {formatCurrency(topProduct.revenue)}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="bg-black rounded-lg p-4">
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={truncatedData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" opacity={0.5} />
              <XAxis 
                type="number" 
                stroke="#666"
                tick={{ fill: "#999", fontSize: 12 }}
                tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                tickLine={{ stroke: "#333" }}
              />
              <YAxis 
                dataKey="displayName" 
                type="category" 
                width={180}
                stroke="#666"
                tick={{ fill: "#999", fontSize: 11 }}
                tickLine={{ stroke: "#333" }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="revenue" radius={[0, 8, 8, 0]}>
                {truncatedData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={GRAYSCALE_COLORS[index % GRAYSCALE_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

