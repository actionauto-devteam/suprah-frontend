import type { Metadata } from "next";
import { RepoUpdatesView } from "@/components/repo-updates/RepoUpdatesView";

export const metadata: Metadata = {
  title: "Repo Update · Suprah AI",
  description: "Push activity from tracked frontend, backend, and future repositories.",
};

export default function RepoUpdatesPage() {
  return <RepoUpdatesView />;
}
