import { useEffect, useRef } from "react";

interface WebVitalsMetric {
  name: string;
  value: number;
  rating: "good" | "needs-improvement" | "poor";
  delta: number;
  id: string;
  entries: PerformanceEntry[];
}

const VITALS_STORAGE_KEY = "web_vitals_metrics";

// Type guard for PerformanceEntry with value property
interface PerformanceEntryWithValue extends PerformanceEntry {
  value: number;
}

function hasValue(entry: PerformanceEntry): entry is PerformanceEntryWithValue {
  return "value" in entry && typeof (entry as PerformanceEntryWithValue).value === "number";
}

export function useWebVitalsCollection(): void {
  const reportedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === "undefined" || !("PerformanceObserver" in window)) {
      return;
    }

    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (reportedRef.current.has(entry.name)) continue;

        // Collect INP, CLS, LCP, FID, TTFB
        if (["inp", "cls", "lcp", "fid", "ttfb"].includes(entry.entryType) && hasValue(entry)) {
          const metric: WebVitalsMetric = {
            name: entry.name,
            value: entry.value,
            rating: getRating(entry.name, entry.value),
            delta: entry.value,
            id: `${entry.name}-${Date.now()}`,
            entries: [entry],
          };

          storeMetric(metric);
          reportedRef.current.add(entry.name);
        }
      }
    });

    observer.observe({ type: "event", buffered: true });
    observer.observe({ type: "largest-contentful-paint", buffered: true });
    observer.observe({ type: "first-input", buffered: true });
    observer.observe({ type: "layout-shift", buffered: true });
    observer.observe({ type: "navigation", buffered: true });

    return () => observer.disconnect();
  }, []);
}

function getRating(name: string, value: number): "good" | "needs-improvement" | "poor" {
  switch (name) {
    case "inp":
      return value <= 200 ? "good" : value <= 500 ? "needs-improvement" : "poor";
    case "cls":
      return value <= 0.1 ? "good" : value <= 0.25 ? "needs-improvement" : "poor";
    case "lcp":
      return value <= 2500 ? "good" : value <= 4000 ? "needs-improvement" : "poor";
    case "fid":
      return value <= 100 ? "good" : value <= 300 ? "needs-improvement" : "poor";
    case "ttfb":
      return value <= 800 ? "good" : value <= 1800 ? "needs-improvement" : "poor";
    default:
      return "good";
  }
}

function storeMetric(metric: WebVitalsMetric): void {
  try {
    const stored = localStorage.getItem(VITALS_STORAGE_KEY);
    const metrics: WebVitalsMetric[] = stored ? JSON.parse(stored) : [];
    metrics.push(metric);
    // Keep only last 100 metrics
    if (metrics.length > 100) {
      metrics.splice(0, metrics.length - 100);
    }
    localStorage.setItem(VITALS_STORAGE_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore storage errors
  }
}

export function getStoredWebVitals(): WebVitalsMetric[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(VITALS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function clearStoredWebVitals(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(VITALS_STORAGE_KEY);
  }
}