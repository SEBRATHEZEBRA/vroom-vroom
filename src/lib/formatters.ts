// ---------------------------------------------------------------------------
// Formatting utilities for pace, distance, time, elevation
// ---------------------------------------------------------------------------

export function formatPace(secsPerKm: number): string {
  if (!secsPerKm || !isFinite(secsPerKm)) return "--:--";
  const mins = Math.floor(secsPerKm / 60);
  const secs = Math.round(secsPerKm % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${mins.toString().padStart(2, "0")}m`;
  }
  return `${mins}m ${Math.round(secs).toString().padStart(2, "0")}s`;
}

export function formatDistance(meters: number): string {
  const km = meters / 1000;
  if (km >= 100) return `${Math.round(km)} km`;
  if (km >= 10) return `${km.toFixed(1)} km`;
  return `${km.toFixed(2)} km`;
}

export function formatElevation(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)}k m`;
  return `${Math.round(meters)} m`;
}

export function metersPerSecToSecsPerKm(mps: number): number {
  if (!mps || mps === 0) return 0;
  return 1000 / mps;
}

export function secsPerKmToMinPerKm(secsPerKm: number): number {
  return secsPerKm / 60;
}

export function formatRelativeTime(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
