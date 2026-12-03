import type { AdminAccountStatus } from "@/types";
import { format } from "date-fns";
import { ROLE_LABEL, type AssignableRole } from "./roleOptions";

export const ACCOUNT_STATUS_LABELS: Record<AdminAccountStatus, string> = {
  ACTIVE: "Hoạt động",
  INACTIVE: "Bị khóa",
  BANNED: "Bị cấm",
};

export function isAccountStatus(value: string): value is AdminAccountStatus {
  return Object.hasOwn(ACCOUNT_STATUS_LABELS, value);
}

export function accountStatusLabel(value: string) {
  return isAccountStatus(value) ? ACCOUNT_STATUS_LABELS[value] : value || "—";
}

export function accountRoleLabel(value: string) {
  if (value === "ADMIN") return "Admin";
  return Object.hasOwn(ROLE_LABEL, value) ? ROLE_LABEL[value as AssignableRole] : value;
}

export function formatAccountDate(value?: string | null, pattern = "dd/MM/yyyy HH:mm") {
  return value && Number.isFinite(Date.parse(value)) ? format(new Date(value), pattern) : "—";
}
