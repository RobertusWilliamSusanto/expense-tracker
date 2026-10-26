"use client";

import { notFound } from "next/navigation";
import DemoTracker from "@/components/demo-tracker";

export default function DevDemoPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DemoTracker />;
}
