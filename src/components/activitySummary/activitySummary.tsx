"use client";
import { ChevronRightIcon, ChevronLeftIcon } from "@heroicons/react/24/solid";
import React, { useEffect, useState } from "react";

import { AthleteActivity } from "@/lib/fetchAthleteActivities";
import { BasicButton } from "@/components/buttons/basicButton";
import { createActivityMap } from "@/components/activitySummary/helpers";
import { renderWeeklySummary } from "@/components/activitySummary/rendering/renderWeeklySummary";
import { renderMonthlySummary } from "@/components/activitySummary/rendering/renderMonthlySummary";
import { renderAnnualSummary } from '@/components/activitySummary/rendering/renderAnnualSummary';

const summaryViewTitles = ["Weekly Summary", "Monthly Summary", "Annual Summary"];

const summaryViewPeriods = ["weekly", "monthly", "annual"];

const renderMethods = [
  renderWeeklySummary,
  renderMonthlySummary,
  renderAnnualSummary,
];

export const ActivitySummary = () => {
  const [activityMap, setActivityMap] = useState<Map<string | number, AthleteActivity[]>>(new Map());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [totalDistance, setTotalDistance] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const period = summaryViewPeriods[currentIndex];
        const response = await fetch(`/api/activities?period=${period}`);
        if (!response.ok) throw new Error("Failed to fetch activities");

        const data = await response.json();
        const { activityMap: newActivityMap, totalDistance: newTotalDistance } = createActivityMap(data, period);
        setActivityMap(newActivityMap);
        setTotalDistance(newTotalDistance);
      } catch (err) {
        console.error("Error loading activities", err);
      } finally {
        setLoading(false); //
      }
    };

    fetchData();
  }, [currentIndex]);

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

      {loading ? (
        <div className="flex">
          <p className="text-xl text-white">Loading...</p>
        </div>
        ) : (
        <>
        <div className="flex">
          {renderMethods[currentIndex](activityMap)}
        </div>
        <h1 className="text-3xl">{Math.round((totalDistance / 1000) * 100) / 100} km</h1>
        </>
      )}
    </div>
  );
};

