import { redirect } from "next/navigation";

/** The admin now uses the same pass page as other staff. Kept because older notifications link here. */
export default async function MovedPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/staff/pass/${(await params).id}`);
}
