// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import "@/i18n";
import { readEventFeedback } from "@/utils/rejectionFeedback";
import { EventChangeRequest } from "@/features/organizer/components/create-event/EventChangeRequest";

afterEach(cleanup);

const draft = {
  eventApprovalStatus: "DRAFT",
  moderationHistory: [{ action: "CHANGES_REQUESTED" }],
  rejectionReason: "Kiểm tra lại các hạng vé",
  rejectionNotes: JSON.stringify({
    noteText: "Ghi rõ điều kiện đổi vé",
    flaggedFields: ["tickets"],
    flaggedQuotes: [{ field: "description", text: "Đổi vé tự do" }],
  }),
};

it("shows the full feedback after saving the returned application as a draft", () => {
  render(<EventChangeRequest feedback={readEventFeedback(draft)} />);
  for (const text of [draft.rejectionReason, "Ghi rõ điều kiện đổi vé", "Danh sách Hạng vé", "Đổi vé tự do"]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
});

it("keeps plain notes but hides previous requests after resubmission or approval", () => {
  const prior = readEventFeedback({ ...draft, moderationHistory: undefined, eventApprovalStatus: "PENDING" }, true);
  expect(prior?.historical).toBe(true);
  expect(prior?.reason).toBe(draft.rejectionReason);
  expect(readEventFeedback({ ...draft, eventApprovalStatus: "REJECTED", rejectionNotes: "Sửa ngày" })?.noteText).toBe("Sửa ngày");
  for (const eventApprovalStatus of ["PENDING", "UPDATE_PENDING", "APPROVED"]) {
    expect(readEventFeedback({ ...draft, eventApprovalStatus })).toBeNull();
  }
  expect(readEventFeedback({ eventApprovalStatus: "DRAFT" })).toBeNull();
});
