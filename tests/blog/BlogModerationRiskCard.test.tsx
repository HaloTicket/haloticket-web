// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import i18n from "@/i18n";
import { BlogModerationRiskCard } from "@/features/admin/blog/BlogModerationRiskCard";
import type { BlogRiskAssessment } from "@/types/blog";

const assessment: BlogRiskAssessment = {
  revisionId: "revision-1",
  status: "COMPLETE",
  risk_level: "MEDIUM",
  risk_score: 40,
  complete: false,
  stored: true,
  assessed_at: "2026-11-27T10:01:00Z",
  ruleset_version: "blog-v2",
  coverage: {
    rules: true,
    signals: { assessed: 3, total: 4, missing: ["UNAVAILABLE:blog_event_reference"] },
    ai: "ran",
  },
  reason_items: [
    { layer: "SIGNAL", code: "blog_spam_repetition", weight: 20, message: "Một đoạn bị lặp nhiều lần.",
      evidence: [{ field: "content", text: "đoạn bị lặp" }] },
    { layer: "SIGNAL", code: "blog_suspicious_link", weight: 0, message: "Thông tin liên kết." },
    { layer: "SIGNAL", code: "UNAVAILABLE:blog_event_reference", status: "not_assessed", weight: 0,
      message: "Chưa đối chiếu được." },
  ],
  evaluated_checks: [
    { code: "blog_unsafe_content", layer: "RULE", status: "assessed", weight: 0, message: "Không phát hiện nội dung gây hại." },
    { code: "blog_scam", layer: "RULE", status: "assessed", weight: 0, message: "Không có dấu hiệu lừa đảo." },
    { code: "blog_event_mismatch", layer: "SIGNAL", status: "not_applicable", weight: null, message: "Bài viết chưa gắn sự kiện." },
  ],
};

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("vi");
});

describe("BlogModerationRiskCard", () => {
  it("reconciles the server score with recorded weights and evaluated_checks without fabricating missing rows", () => {
    const { container } = render(
      <BlogModerationRiskCard assessment={assessment} status="COMPLETE" loading={false} refreshing={false} />,
    );

    const heading = screen.getByRole("heading", { name: "Kết quả kiểm duyệt SesiScan", level: 2 });
    expect(heading).toBeTruthy();
    expect(heading.querySelector("svg")).not.toBeNull();
    const detailsHeading = screen.getByRole("heading", { name: "Chi tiết phân tích", level: 3 });
    const detailsToggle = screen.getByRole("button", { name: "Chi tiết phân tích" });
    expect(detailsToggle.getAttribute("aria-expanded")).toBe("true");
    const detailsPanel = detailsHeading.nextElementSibling as HTMLElement | null;
    expect(detailsPanel?.hidden).toBe(false);
    expect(detailsHeading.parentElement?.contains(screen.getByText(/Yếu tố chính.*Nội dung lặp lại/))).toBe(false);
    expect(detailsPanel?.lastElementChild?.textContent).toBe("Tổng điểm rủi ro40/100");
    expect(screen.getByTestId("risk-badge").getAttribute("data-level")).toBe("MEDIUM");
    expect(screen.getByText("40/100")).toBeTruthy();
    expect(screen.getByText(/Yếu tố chính.*Nội dung lặp lại/)).toBeTruthy();
    expect(screen.getByText(/Điều chỉnh điểm/).closest("li")?.textContent).toContain("+20 điểm");
    expect(screen.getByText(/Điều chỉnh điểm/).closest("li")?.querySelector("svg")).not.toBeNull();
    expect(screen.getByText("Nội dung lặp lại").closest("summary")?.textContent).toContain("+20 điểm");
    expect(screen.getByText("Một đoạn bị lặp nhiều lần.")).toBeTruthy();
    expect(screen.getByText("Nội dung lặp lại").closest("summary")?.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText("Liên kết đáng ngờ")).toBeNull();
    expect(screen.queryByText("Nội dung gây hại hoặc hàng cấm")).toBeNull();
    expect(screen.queryByText("Dấu hiệu lừa đảo")).toBeNull();
    expect(screen.queryByText("Thông tin sự kiện không khớp")).toBeNull();

    fireEvent.click(detailsToggle);
    expect(detailsToggle.getAttribute("aria-expanded")).toBe("false");
    expect(detailsPanel?.hidden).toBe(true);
    fireEvent.click(detailsToggle);
    expect(detailsToggle.getAttribute("aria-expanded")).toBe("true");
    expect(detailsPanel?.hidden).toBe(false);
    expect(screen.getByText("Đã phân tích")).toBeTruthy();
    expect(screen.getByText(/Phân tích lúc:/)).toBeTruthy();
    expect(screen.getByText(/ngày hoặc giá vé sự kiện/).textContent).not.toContain("+0");
    expect(container.textContent).not.toMatch(/UNAVAILABLE:|blog_spam_repetition|blog_suspicious_link|blog_unsafe_content|blog_event_mismatch/);
    expect(screen.getByText(/Bộ luật blog-v2 · Đã lưu kết quả/)).toBeTruthy();
    expect(screen.getByText("AI chỉ hỗ trợ đánh giá rủi ro, quyết định kiểm duyệt thuộc về Admin.")).toBeTruthy();
    expect(container.querySelector("time")?.dateTime).toBe("2026-11-27T10:01:00Z");
  });

  it("puts the explanation and working quote action in the expandable finding", () => {
    const onQuote = vi.fn();
    render(
      <BlogModerationRiskCard assessment={assessment} status="COMPLETE" loading={false} refreshing={false}
        renderEvidence={(piece) => <button onClick={() => onQuote(piece)}>{piece.text}</button>} />,
    );

    const disclosure = screen.getByText("Nội dung lặp lại").closest("details");
    expect(disclosure?.open).toBe(false);
    fireEvent.click(screen.getByText("Nội dung lặp lại"));
    expect(disclosure?.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "đoạn bị lặp" }));
    expect(onQuote).toHaveBeenCalledWith({ field: "content", text: "đoạn bị lặp" });
  });

  it("preserves the last score during queued recheck, renders gray badge when unscored, and supports retry", () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <BlogModerationRiskCard assessment={assessment} status="QUEUED" loading={false} refreshing={false}
        onRefresh={onRefresh} />,
    );

    expect(screen.getByRole("status").textContent).toContain("Đang chờ chấm");
    expect(screen.getByText("Đang hiển thị kết quả từ lần chấm trước.")).toBeTruthy();
    expect(screen.getByText("40/100")).toBeTruthy();
    const recheck = screen.getByRole<HTMLButtonElement>("button", { name: "Chấm lại" });
    expect(recheck.disabled).toBe(true);
    fireEvent.click(recheck);
    expect(onRefresh).not.toHaveBeenCalled();

    rerender(
      <BlogModerationRiskCard status="UNSCORED" loading={false} refreshing={false} onRefresh={onRefresh} />,
    );
    expect(screen.getByText("Điểm rủi ro")).toBeTruthy();
    expect(screen.getAllByText("Chưa chấm").length).toBeGreaterThanOrEqual(2);

    rerender(
      <BlogModerationRiskCard status="FAILED" loading={false} refreshing={false} error onRefresh={onRefresh} />,
    );
    expect(screen.getByRole("alert").textContent).toContain("Không thể tải kết quả SesiScan");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("40/100")).toBeNull();

    rerender(
      <BlogModerationRiskCard assessment={assessment} status="QUEUED" loading={false} refreshing={false} error
        onRefresh={onRefresh} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it("renders real 0/100 evaluated_checks without inventing +0 for null weights or legacy results", () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <BlogModerationRiskCard
        assessment={{ revisionId: "legacy", status: "COMPLETE", risk_score: 0, risk_level: "LOW" }}
        status="COMPLETE" loading={false} refreshing={false} onRefresh={onRefresh} />,
    );
    expect(screen.queryByText(/Không phát hiện/)).toBeNull();
    expect(screen.getByText(/Kết quả cũ chưa có chi tiết từng tiêu chí/)).toBeTruthy();
    expect(screen.queryByText("+0")).toBeNull();

    rerender(
      <BlogModerationRiskCard
        assessment={{
          ...assessment,
          risk_score: 0,
          risk_level: "LOW",
          reason_items: [],
          coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "ran" },
          evaluated_checks: [
            { code: "blog_unsafe_content", layer: "RULE", status: "assessed", weight: 0, message: "An toàn" },
            { code: "blog_scam", layer: "RULE", status: "assessed", weight: null, message: "Không lừa đảo" },
            { code: "blog_event_mismatch", layer: "SIGNAL", status: "not_applicable", weight: null, message: "Không có sự kiện" },
          ],
        }}
        status="COMPLETE" loading={false} refreshing={false} />,
    );
    expect(screen.getByText(/Không phát hiện dấu hiệu vi phạm/)).toBeTruthy();
    expect(screen.getByText("0/100")).toBeTruthy();
    expect(screen.getByText("Luật kiểm duyệt").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Tín hiệu dữ liệu (3/3)").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Phân tích ngữ nghĩa (AI)").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.queryByText("Nội dung gây hại hoặc hàng cấm")).toBeNull();
    expect(screen.queryByText("Dấu hiệu lừa đảo")).toBeNull();
    expect(screen.queryByText("Thông tin sự kiện không khớp")).toBeNull();
    expect(screen.getByText("Tổng điểm rủi ro").parentElement?.textContent).toContain("0/100");
  });

  it("handles AI ran, truncated, failed, and skipped states distinctly without duplicate 'Đã chạy' lines", () => {
    const { rerender } = render(
      <BlogModerationRiskCard assessment={assessment} status="COMPLETE" loading={false} refreshing={false} />,
    );
    expect(screen.queryByText("Kết quả phân tích AI")).toBeNull();
    expect(screen.queryByText("Đã chạy")).toBeNull();

    rerender(
      <BlogModerationRiskCard
        assessment={{
          ...assessment,
          coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "ran", ai_meta: { text_truncated: true } },
        }}
        status="COMPLETE" loading={false} refreshing={false} />,
    );
    expect(screen.getByText("Kết quả phân tích AI")).toBeTruthy();
    expect(screen.getByText("Bài viết vượt giới hạn đọc của AI. Kết quả AI chỉ phản ánh phần nội dung đã đọc.")).toBeTruthy();
    expect(screen.queryByText(/đã chạy/i)).toBeNull();

    rerender(
      <BlogModerationRiskCard
        assessment={{
          ...assessment,
          coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "failed" },
        }}
        status="COMPLETE" loading={false} refreshing={false} />,
    );
    expect(screen.getByText("Phân tích AI gặp lỗi nên chưa hoàn tất.")).toBeTruthy();

    rerender(
      <BlogModerationRiskCard
        assessment={{
          ...assessment,
          coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "skipped" },
        }}
        status="COMPLETE" loading={false} refreshing={false} />,
    );
    expect(screen.getByText("Phân tích AI chưa chạy trong lần chấm này.")).toBeTruthy();
  });

  it("automatically displays clean assessed layers from coverage with +0 điểm and skips unrun layers", () => {
    const { rerender } = render(
      <BlogModerationRiskCard
        assessment={{
          revisionId: "clean-all",
          status: "COMPLETE",
          risk_score: 0,
          risk_level: "LOW",
          stored: true,
          assessed_at: "2026-12-02T11:15:00Z",
          ruleset_version: "blog-v2",
          reason_items: [],
          coverage: { rules: true, signals: { assessed: 3, total: 3, missing: [] }, ai: "ran" },
        }}
        status="COMPLETE"
        loading={false}
        refreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Kết quả cũ chưa có chi tiết từng tiêu chí/)).toBeNull();
    expect(screen.queryByText("Kết quả phân tích AI")).toBeNull();
    expect(screen.queryByText("Đã chạy")).toBeNull();
    expect(screen.getByText("Luật kiểm duyệt").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Tín hiệu dữ liệu (3/3)").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Phân tích ngữ nghĩa (AI)").closest("li")?.textContent).toContain("+0 điểm");

    rerender(
      <BlogModerationRiskCard
        assessment={{
          revisionId: "partial-skip",
          status: "COMPLETE",
          risk_score: 0,
          risk_level: "LOW",
          reason_items: [],
          coverage: { rules: true, signals: { assessed: 2, total: 3, missing: ["UNAVAILABLE:blog_image"] }, ai: "skipped" },
        }}
        status="COMPLETE"
        loading={false}
        refreshing={false}
      />,
    );

    expect(screen.getByText("Luật kiểm duyệt").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.getByText("Tín hiệu dữ liệu (2/3)").closest("li")?.textContent).toContain("+0 điểm");
    expect(screen.queryByText("Phân tích ngữ nghĩa (AI)")).toBeNull();
    expect(screen.getByText(/nội dung hình ảnh/).textContent).not.toContain("+0");
    expect(screen.getByText("Kết quả phân tích AI")).toBeTruthy();
    expect(screen.getByText("Phân tích AI chưa chạy trong lần chấm này.")).toBeTruthy();

    rerender(
      <BlogModerationRiskCard
        assessment={{
          revisionId: "rules-down-ai-failed",
          status: "COMPLETE",
          risk_score: 0,
          risk_level: "LOW",
          reason_items: [],
          coverage: { rules: false, signals: { assessed: 0, total: 3, missing: ["UNAVAILABLE:blog_image"] }, ai: "failed" },
        }}
        status="COMPLETE"
        loading={false}
        refreshing={false}
      />,
    );

    expect(screen.queryByText("+0 điểm")).toBeNull();
    expect(screen.getByText("Không đánh giá được bộ luật kiểm duyệt.")).toBeTruthy();
    expect(screen.getByText("Phân tích AI gặp lỗi nên chưa hoàn tất.")).toBeTruthy();
  });

  it("uses English finding names, evaluated_checks labels, and shows a negative adjustment when capped", async () => {
    await i18n.changeLanguage("en");
    render(
      <BlogModerationRiskCard assessment={{
        ...assessment,
        risk_score: 100,
        risk_level: "HIGH",
        reason_items: [
          { layer: "RULE", code: "blog_unsafe_content", weight: 60, message: "Nội dung nguy hiểm" },
          { layer: "RULE", code: "blog_scam", weight: 40, message: "Dấu hiệu lừa đảo" },
          { layer: "AI", code: "BLOG_SPAM", weight: 15, message: "Bài viết lặp lại" },
        ],
        evaluated_checks: [
          { code: "blog_event_mismatch", layer: "SIGNAL", status: "not_applicable", weight: null, message: "No event" },
        ],
      }} status="COMPLETE" loading={false} refreshing={false} />,
    );

    expect(screen.getByRole("heading", { name: "SesiScan moderation results" })).toBeTruthy();
    expect(screen.getByText("Harmful content or prohibited goods")).toBeTruthy();
    expect(screen.queryByText("Event information mismatch")).toBeNull();
    expect(screen.getByText("Score adjustment").closest("li")?.textContent).toContain("−15 pts");
    expect(screen.getByText("Harmful content or prohibited goods").closest("li")?.textContent).toContain("+60 pts");
    expect(screen.getByText("Harmful content or prohibited goods").closest("summary")).toBeNull();
    expect(screen.getByText("Nội dung nguy hiểm")).toBeTruthy();
    expect(screen.getByText("100/100")).toBeTruthy();
  });
});
