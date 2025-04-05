"use client";
import { ChevronRightIcon, ChevronLeftIcon } from "@heroicons/react/24/solid";
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { BasicButton } from "@/components/buttons/basicButton";
import { createActivityMap } from "@/components/activitySummary/helpers";
import { renderWeeklySummary } from "@/components/activitySummary/rendering/renderWeeklySummary";
import { renderMonthlySummary } from "@/components/activitySummary/rendering/renderMonthlySummary";
import { renderAnnualSummary } from '@/components/activitySummary/rendering/renderAnnualSummary';

const summaryViewTitles = ["Weekly Summary", "Monthly Summary", "Annual Summary"];
const summaryViewPeriods = ["weekly", "monthly", "annual"];
const renderMethods = [renderWeeklySummary, renderMonthlySummary, renderAnnualSummary];

const fetchActivities = async (period: string) => {
  const response = await fetch(`/api/activities?period=${period}`);
  if (!response.ok) throw new Error("Failed to fetch activities");
  return response.json();
};

export const ActivitySummary = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const period = summaryViewPeriods[currentIndex];

  const { data, isLoading, error } = useQuery({
    queryKey: ['activities', period],
    queryFn: () => fetchActivities(period),
  });

  const activityMap = data ? createActivityMap(data, period).activityMap : new Map();
  const totalDistance = data ? createActivityMap(data, period).totalDistance : 0;

  const onNextClick = () => {
    setCurrentIndex((prevIndex) => (prevIndex + 1) % summaryViewTitles.length);
  };

  const onPrevClick = () => {
    setCurrentIndex((prevIndex) => (prevIndex === 0 ? summaryViewTitles.length - 1 : prevIndex - 1));
  };

  return (
    <div className="flex flex-col justify-center items-center">
      <div className="flex flex-row items-center gap-4">
        <BasicButton onClick={onPrevClick}>
          <ChevronLeftIcon className="h-8 w-8" />
        </BasicButton>
        <h1 className="text-3xl">{summaryViewTitles[currentIndex]}</h1>
        <BasicButton onClick={onNextClick}>
          <ChevronRightIcon className="h-8 w-8" />
        </BasicButton>
      </div>

      {isLoading ? (
        <div className="flex">
          <p className="text-xl text-white">Loading...</p>
        </div>
      ) : error ? (
        <div className="flex">
          <p className="text-xl text-red-500">Failed to load activities</p>
        </div>
      ) : (
        <>
          <div className="flex">
            {renderMethods[currentIndex](activityMap)}
          </div>
          <h1 className="text-3xl">
            {Math.round((totalDistance / 1000) * 100) / 100} km
          </h1>
        </>
      )}
    </div>
  );
};
