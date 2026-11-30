// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationInbox } from "@/components/notifications/NotificationInbox";
import { setLanguage } from "@/i18n";
import { notificationCopy } from "@/utils/notificationCopy";

afterEach(async () => {
  cleanup();
  await setLanguage("vi");
});

it("localizes stored system notifications without translating organizer-authored copy", async () => {
  await setLanguage("en");
  render(
    <MemoryRouter initialEntries={["/notifications?notificationId=review"]}>
      <NotificationInbox
        notifications={[
          { id: "review", userId: "u1", type: "REVIEW_CREATED", title: "Có đánh giá mới cho sự kiện",
            message: "Có người đánh giá Đêm nhạc.", variablesJson: JSON.stringify({ actorName: "An", eventTitle: "Đêm nhạc", rating: 5 }) },
          { id: "announcement", userId: "u1", type: "ORGANIZER_ANNOUNCEMENT", title: "Mở cửa lúc 18 giờ",
            message: "Vui lòng đến sớm." },
        ]}
        onNotificationClick={vi.fn()} onMarkAllAsRead={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: "New event review" })).toBeTruthy();
  expect(screen.getAllByText("An posted a 5-star review for “Đêm nhạc”.")).toHaveLength(2);
  expect(screen.getByText("Mở cửa lúc 18 giờ")).toBeTruthy();
  await act(async () => { await setLanguage("vi"); });
  expect(screen.getByRole("heading", { name: "Có đánh giá mới cho sự kiện" })).toBeTruthy();
});

it("keeps moderation notes and localized group counts in generated copy", () => {
  const interaction = { id: "notice", userId: "u1", title: "Thông báo", message: "Thông báo gốc" };
  expect(notificationCopy({
    ...interaction, type: "BLOG_COMMENT_LIKED", aggregatedCount: 3,
    variablesJson: JSON.stringify({ actorName: "An", postTitle: "Đêm nhạc" }),
  }, "en-US")).toEqual({
    title: "3 new likes on your comment",
    message: "An and 2 other people liked your comment on “Đêm nhạc”.",
  });
  expect(notificationCopy({
    ...interaction, type: "REVIEW_HIDDEN",
    variablesJson: JSON.stringify({ eventTitle: "Đêm nhạc", reason: "Có thông tin cá nhân" }),
  }, "en-US").message).toBe("A moderator hid your review of “Đêm nhạc”. Reason: Có thông tin cá nhân");
});
