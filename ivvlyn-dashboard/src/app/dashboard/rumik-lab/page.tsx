import { redirect } from "next/navigation";

/** Legacy deep link retained for existing bookmarks. */
export default function RumikLabPage() {
  redirect("/dashboard/voice");
}
