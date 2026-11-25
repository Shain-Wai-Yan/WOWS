"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type StockHeatmap from "@/components/markets/StockHeatmap";
import type TradingViewWidget from "@/components/TradingViewWidget";
import type NewsSection from "@/components/NewsSection";
import type DashboardTopStories from "@/components/home/DashboardTopStories";

const placeholder = () => <Skeleton className="h-full min-h-44 w-full rounded-lg" />;
const Heatmap = dynamic(() => import("@/components/markets/StockHeatmap"), { ssr: false, loading: placeholder });
const Widget = dynamic(() => import("@/components/TradingViewWidget"), { ssr: false, loading: placeholder });
const News = dynamic(() => import("@/components/NewsSection"), { ssr: false, loading: placeholder });
const Stories = dynamic(() => import("@/components/home/DashboardTopStories"), { ssr: false, loading: placeholder });

function NearViewport({ children }: { children: ReactNode }) {
  const element = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!element.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: "160px" });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);

  return <div ref={element} className="h-full min-h-44 w-full">{visible ? children : placeholder()}</div>;
}

export function DeferredHeatmap(props: ComponentProps<typeof StockHeatmap>) {
  return <NearViewport><Heatmap {...props} /></NearViewport>;
}

export function DeferredWidget(props: ComponentProps<typeof TradingViewWidget>) {
  return <NearViewport><Widget {...props} /></NearViewport>;
}

export function DeferredNews(props: ComponentProps<typeof NewsSection>) {
  return <NearViewport><News {...props} /></NearViewport>;
}

export function DeferredStories(props: ComponentProps<typeof DashboardTopStories>) {
  return <NearViewport><Stories {...props} /></NearViewport>;
}
