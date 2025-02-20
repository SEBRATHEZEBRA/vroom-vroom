"use client";
import { ChevronRightIcon, ChevronLeftIcon } from '@heroicons/react/24/solid';
import React, { useEffect, useState } from 'react';

import { AthleteActivity } from "@/lib/fetchAthleteActivities";
import { BasicButton } from '@/components/buttons/basicButton';
import { createActivityMap } from '@/components/activitySummary/helpers';
import { renderWeeklySummary } from '@/components/activitySummary/renderWeeklySummary';

const summaryViewTitles = [
  "Weekly Summary",
  "Monthly Summary",
  "Yearly Summary",
  "All Time Summary",
]

export const ActivitySummary = () => {
  const [weeklyActivities, setWeeklyActivities] = useState<AthleteActivity[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch("/api/activities");
        if (!response.ok) throw new Error("Failed to fetch activities");

        const data = await response.json();
        setWeeklyActivities(data);
      } catch (err) {
        console.error("Error loading activities", err);
      }
    };

    fetchData();
  }, []);

  const { activityMap, totalDistance } = createActivityMap(weeklyActivities);

  const onNextClick = () => {
    setCurrentIndex((prevIndex) => (prevIndex + 1) % summaryViewTitles.length);
  }
  const onPrevClick = () => {
    setCurrentIndex((prevIndex) => prevIndex === 0 ? summaryViewTitles.length - 1 : prevIndex - 1);
  }

  return (
    <div className="flex flex-col justify-center items-center">
      <div className="flex flex-row">
        <BasicButton onClick={onPrevClick}>
          <ChevronLeftIcon className="h-8 w-8" />
        </BasicButton>
        <h1 className="text-3xl">{summaryViewTitles[currentIndex]}</h1>
        <BasicButton onClick={onNextClick}>
          <ChevronRightIcon className="h-8 w-8" />
        </BasicButton>
      </div>
      <div className="flex">
        { renderWeeklySummary(activityMap) }
      </div>
      <h1 className="text-3xl">{Math.round((totalDistance / 1000) * 100) / 100}km</h1>
    </div>
  );
}