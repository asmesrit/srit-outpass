import { AutoRefreshClient, type AutoRefreshProps } from "@/components/AutoRefreshClient";

// Runs once each time the server makes the page, which is what it should mark.
const now = () => Date.now();

/** Keeps the page up to date while it is open. See ./AutoRefreshClient. */
export async function AutoRefresh(props: AutoRefreshProps) {
  return <AutoRefreshClient {...props} loadedAt={now()} />;
}
