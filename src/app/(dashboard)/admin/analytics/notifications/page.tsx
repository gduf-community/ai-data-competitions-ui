"use client";
import { AdminAnalyticsDashboardView, AdminAnalyticsDataProvider } from "@/components/admin/analytics-dashboard-view";
export default function AdminAnalyticsNotificationsPage() {
  return <AdminAnalyticsDataProvider><AdminAnalyticsDashboardView activeTab="notifications" /></AdminAnalyticsDataProvider>;
}
