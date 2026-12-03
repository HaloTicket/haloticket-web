// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@/i18n";
import { BlogRevisionHistory } from "@/components/blog/management/BlogRevisionHistory";
import type { BlogAuditEntry } from "@/types/blog";

afterEach(cleanup);

function entry(day: number, action: string, fields?: Partial<BlogAuditEntry>): BlogAuditEntry {
  return {
    id: String(day),
    postId: "post-1",
    action,
    createdAt: `2026-12-${String(day).padStart(2, "0")}T10:05:00Z`,
    ...fields,
  };
}

describe("compact moderation history", () => {
  it.each([0, 2, 3])("shows all %i milestones without an expand control", (count) => {
    const history = [
      entry(1, "CREATE"),
      entry(2, "SUBMIT"),
      entry(3, "APPROVE"),
    ].slice(0, count);

    render(<BlogRevisionHistory compactModeration history={history} />);

    expect(screen.getByText(`${count}/${count} bản ghi`)).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(count);
    expect(screen.queryByRole("button", { name: /Xem thêm lịch sử/ })).not.toBeInTheDocument();
  });

  it("shows the latest three milestones first and restores the collapsed state after viewing older decisions", () => {
    render(<BlogRevisionHistory compactModeration history={[
      entry(1, "CREATE"),
      entry(4, "APPROVE"),
      entry(3, "REJECT"),
      entry(2, "SUBMIT"),
    ]} />);

    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((row) => row.querySelector("time")?.dateTime))
      .toEqual([
        "2026-12-04T10:05:00Z",
        "2026-12-03T10:05:00Z",
        "2026-12-02T10:05:00Z",
      ]);
    expect(screen.queryByText("Tạo bài viết")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem thêm lịch sử (1)" }));

    expect(screen.getByText("4/4 bản ghi")).toBeInTheDocument();
    expect(screen.getByText("Tạo bài viết")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn lịch sử" }));

    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
    expect(screen.queryByText("Tạo bài viết")).not.toBeInTheDocument();
  });

  it("keeps SesiScan retries separately accessible without displacing moderation decisions", () => {
    const revisionId = "revision-1";
    render(<BlogRevisionHistory compactModeration versionNumbers={{ [revisionId]: 3 }} history={[
      entry(11, "RISK_STARTED", { revisionId }),
      entry(10, "RISK_QUEUED", { revisionId }),
      entry(9, "RISK_RECHECKED", { revisionId }),
      entry(8, "RISK_COMPLETED", {
        revisionId, riskScore: 72, rulesetVersion: "blog-2", performedBy: "system:sesiscan",
      }),
      entry(7, "RISK_COMPLETED", { revisionId, riskScore: 44 }),
      entry(6, "APPROVE", { revisionId }),
      entry(5, "RISK_FAILED", { revisionId, riskAttempt: 1, errorCode: "SCORING_FAILED" }),
      entry(4, "SUBMIT", { revisionId }),
      entry(1, "CREATE"),
    ]} />);

    const milestones = within(screen.getByRole("list"));
    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
    const scanLi = milestones.getByText("SesiScan đã chấm").closest("li")!;
    expect(scanLi).toHaveAttribute("data-current", "true");
    expect(within(scanLi).getByText("Hiện tại")).toBeInTheDocument();
    const scan = within(scanLi);
    expect(scan.getByText("Phiên bản v3").parentElement).toHaveTextContent("Phiên bản v3 · Hệ thống SesiScan");
    expect(scan.getByText("Kết quả:")).toBeInTheDocument();
    expect(scan.getByText("72/100")).toBeInTheDocument();
    const approveLi = milestones.getByText("Phê duyệt & xuất bản").closest("li")!;
    expect(approveLi).not.toHaveAttribute("data-current");
    expect(milestones.getByText("Phê duyệt & xuất bản")).toBeInTheDocument();
    expect(milestones.getByText("Gửi kiểm duyệt")).toBeInTheDocument();
    expect(screen.queryByText(/44\/100/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lần chấm/)).not.toBeInTheDocument();
    expect(screen.queryByText(/SCORING_FAILED/)).not.toBeInTheDocument();

    const techToggle = screen.getByRole("button", { name: "Nhật ký kỹ thuật (5)" });
    expect(techToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(techToggle);

    expect(screen.getByText(/44\/100/)).toBeInTheDocument();
    expect(screen.getByText("SesiScan bắt đầu chấm")).toBeInTheDocument();
    expect(screen.getByText("SesiScan chấm thất bại")).toBeInTheDocument();
    expect(screen.getByText(/Lần chấm 1.*SCORING_FAILED/)).toBeInTheDocument();
  });

  it("maps actor UUIDs to role labels and hides internal status transitions on compact milestones", () => {
    const revisionId = "f15661be-bd3e-481e-ba96-fa20cba4b1aa";
    const actorUuid = "123e4567-e89b-12d3-a456-426614174000";
    const organizerUuid = "223e4567-e89b-12d3-a456-426614174001";
    render(<BlogRevisionHistory compactModeration history={[
      entry(2, "APPROVE", {
        revisionId,
        previousStatus: "PENDING_REVIEW",
        newStatus: "APPROVED",
        performedBy: actorUuid,
        reason: "Updated source",
        overrideReason: "Verified with the organizer",
      }),
      entry(1, "SUBMIT", {
        revisionId,
        previousStatus: "DRAFT",
        newStatus: "PENDING_REVIEW",
        performedBy: organizerUuid,
      }),
    ]} />);

    expect(screen.getAllByText("Phiên bản")[0]).toHaveAttribute("title", revisionId);
    expect(screen.queryByText(new RegExp(revisionId))).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(actorUuid))).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(organizerUuid))).not.toBeInTheDocument();
    expect(screen.queryByText("Chờ duyệt → Đã duyệt")).not.toBeInTheDocument();
    expect(screen.getAllByText("Phiên bản").map((el) => el.parentElement?.textContent)).toEqual([
      "Phiên bản · Quản trị viên",
      "Phiên bản · Ban tổ chức",
    ]);
    expect(screen.getByText(/Updated source/)).toBeInTheDocument();
    expect(screen.getByText(/Verified with the organizer/)).toBeInTheDocument();
    expect(screen.getAllByRole("time")[0]).toHaveAttribute("datetime", "2026-12-02T10:05:00Z");
  });

  it("routes latest RISK_FAILED into technical logs without displacing business milestones", () => {
    const revisionId = "revision-2";
    render(<BlogRevisionHistory compactModeration versionNumbers={{ [revisionId]: 2 }} history={[
      entry(5, "RISK_FAILED", { revisionId, riskAttempt: 2, errorCode: "TIMEOUT" }),
      entry(4, "RISK_COMPLETED", { revisionId, riskScore: 15, riskLevel: "LOW" }),
      entry(3, "SUBMIT", { revisionId }),
      entry(2, "CREATE", { revisionId }),
    ]} />);

    expect(screen.getByText("3/3 bản ghi")).toBeInTheDocument();
    expect(screen.queryByText("SesiScan chấm thất bại")).not.toBeInTheDocument();
    expect(screen.getByText("SesiScan đã chấm")).toBeInTheDocument();
    const techToggle = screen.getByRole("button", { name: "Nhật ký kỹ thuật (1)" });
    expect(techToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(techToggle);
    expect(screen.getByText("SesiScan chấm thất bại")).toBeInTheDocument();
    expect(screen.getByText(/Lần chấm 2.*TIMEOUT/)).toBeInTheDocument();
  });

  it("keeps the full audit history visible for existing callers", () => {
    render(<BlogRevisionHistory history={[
      entry(4, "RISK_STARTED"),
      entry(3, "RISK_QUEUED"),
      entry(2, "SUBMIT"),
      entry(1, "CREATE"),
    ]} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByText("SesiScan bắt đầu chấm")).toBeInTheDocument();
  });

  it("highlights the newest revision and history item and expands/collapses in editor collapsible mode", () => {
    const revs = [1, 2, 3, 4, 5].map((num) => ({
      id: `rev-${num}`,
      postId: "post-1",
      versionNumber: num,
      version: num,
      status: num === 5 ? ("REJECTED" as const) : ("SUPERSEDED" as const),
      title: `Tiêu đề v${num}`,
      content: { type: "doc" as const, content: [] },
      tagIds: [],
      relatedEventIds: [],
      readingTime: 1,
      updatedAt: `2026-12-0${num}T10:00:00Z`,
    }));

    render(
      <BlogRevisionHistory
        collapsible
        revisions={revs}
        latestRevisionId="rev-5"
        publishedRevisionId="rev-3"
        versionNumbers={{ "rev-5": 5, "rev-4": 4, "rev-3": 3 }}
        history={[
          entry(1, "CREATE", { revisionId: "rev-3" }),
          entry(2, "SUBMIT", { revisionId: "rev-4" }),
          entry(3, "APPROVE", { revisionId: "rev-3" }),
          entry(4, "REQUEST_CHANGES", { revisionId: "rev-5", reason: "Bổ sung ảnh" }),
        ]}
      />,
    );

    expect(screen.getByText("3/5 phiên bản")).toBeInTheDocument();
    const currentRevLi = screen.getByText("v5").closest("li")!;
    expect(currentRevLi).toHaveAttribute("data-current", "true");
    expect(within(currentRevLi).getByText("Hiện tại")).toBeInTheDocument();
    expect(screen.queryByText("v2")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem thêm phiên bản (2)" }));
    expect(screen.getByText("5/5 phiên bản")).toBeInTheDocument();
    expect(screen.getByText("v2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn phiên bản" }));
    expect(screen.getByText("3/5 phiên bản")).toBeInTheDocument();

    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
    const currentAuditLi = screen.getByText("Yêu cầu chỉnh sửa").closest("li")!;
    expect(currentAuditLi).toHaveAttribute("data-current", "true");
    expect(within(currentAuditLi).getByText("Hiện tại")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xem thêm lịch sử (1)" }));
    expect(screen.getByText("4/4 bản ghi")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn lịch sử" }));
    expect(screen.getByText("3/4 bản ghi")).toBeInTheDocument();
  });
});
