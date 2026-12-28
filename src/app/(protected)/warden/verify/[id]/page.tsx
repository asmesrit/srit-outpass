import { redirect } from "next/navigation";

/** The parent call is now on the pass's own page. Kept because older notifications link here. */
export default async function MovedPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/staff/pass/${(await params).id}`);
}
