import { redirect } from "next/navigation";

/** Leave requests have their own page now. Kept because older notifications link here. */
export default function MovedPage() {
  redirect("/staff/leaves");
}
