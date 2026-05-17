"use client";

import { motion } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { WeekSummary } from "@/types/analysis";

interface TrainingLoadChartProps {
  weekSummaries: WeekSummary[];
}

export function TrainingLoadChart({ weekSummaries }: TrainingLoadChartProps) {
  const data = weekSummaries.map((w) => ({
    week: new Date(w.weekStart).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    distance: Math.round(w.totalDistanceKm * 10) / 10,
    elevation: Math.round(w.totalElevationGain),
    duration: Math.round(w.totalDurationMinutes),
    runs: w.activityCount,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Weekly Volume</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='h-[240px]'>
            <ResponsiveContainer width='100%' height='100%'>
              <AreaChart
                data={data}
                margin={{ top: 4, right: 0, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id='distanceGradient'
                    x1='0'
                    y1='0'
                    x2='0'
                    y2='1'
                  >
                    <stop
                      offset='5%'
                      stopColor='hsl(142, 71%, 45%)'
                      stopOpacity={0.3}
                    />
                    <stop
                      offset='95%'
                      stopColor='hsl(142, 71%, 45%)'
                      stopOpacity={0}
                    />
                  </linearGradient>
                  <linearGradient id='elevGradient' x1='0' y1='0' x2='0' y2='1'>
                    <stop
                      offset='5%'
                      stopColor='hsl(38, 92%, 50%)'
                      stopOpacity={0.3}
                    />
                    <stop
                      offset='95%'
                      stopColor='hsl(38, 92%, 50%)'
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey='week'
                  tick={{ fontSize: 11, fill: "hsl(240, 5%, 64.9%)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId='left'
                  tick={{ fontSize: 11, fill: "hsl(142, 71%, 45%)" }}
                  axisLine={false}
                  tickLine={false}
                  unit=' km'
                />
                <YAxis
                  yAxisId='right'
                  orientation='right'
                  tick={{ fontSize: 11, fill: "hsl(38, 92%, 50%)" }}
                  axisLine={false}
                  tickLine={false}
                  unit=' m'
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(240, 6%, 10%)",
                    border: "1px solid hsl(240, 3.7%, 15.9%)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "hsl(0, 0%, 98%)",
                  }}
                  formatter={(value, name) => {
                    if (name === "distance") return [`${value} km`, "Distance"];
                    if (name === "elevation")
                      return [`${value} m`, "Elevation"];
                    return [`${value}`, String(name)];
                  }}
                />
                <Area
                  yAxisId='left'
                  type='monotone'
                  dataKey='distance'
                  stroke='hsl(142, 71%, 45%)'
                  strokeWidth={2}
                  fill='url(#distanceGradient)'
                />
                <Area
                  yAxisId='right'
                  type='monotone'
                  dataKey='elevation'
                  stroke='hsl(38, 92%, 50%)'
                  strokeWidth={2}
                  fill='url(#elevGradient)'
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
