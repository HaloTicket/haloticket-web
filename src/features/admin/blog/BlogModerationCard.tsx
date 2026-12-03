import type { ReactNode } from "react";
import { ModerationCard } from "@/features/admin/components/ModerationCard";

export function BlogModerationCard({ title, children }: { title: string; children: ReactNode }) {
  return <ModerationCard title={title}>{children}</ModerationCard>;
}
