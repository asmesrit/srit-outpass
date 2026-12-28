// Which list an open page shows, so it reloads only when that list changes.
// Shared by src/components/AutoRefresh.tsx and src/app/api/changes/route.ts.
export const REFRESH_VIEWS = ["warden", "leaves", "queue", "gate", "notifications"] as const;
export type RefreshView = (typeof REFRESH_VIEWS)[number];
