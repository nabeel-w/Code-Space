"use client";

import { Analytics, type BeforeSend } from "@vercel/analytics/next";

/** Queries can hold the ID of someone's saved code, so only the path is sent. */
const withoutQuery: BeforeSend = (event) => ({ ...event, url: event.url.split(/[?#]/)[0] });

/** Counts page views in Vercel Web Analytics. */
export function SiteAnalytics() {
  return <Analytics beforeSend={withoutQuery} />;
}
