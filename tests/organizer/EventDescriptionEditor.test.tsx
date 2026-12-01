// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import "@/i18n";
import { Step1EventInfo } from "@/features/organizer/components/create-event/Step1EventInfo";

vi.mock("@/services/eventApi", () => ({ eventApi: { getAllEvents: async () => [] } }));
vi.mock("@/services/adminConfigApi", () => ({ adminConfigApi: { getCategories: async () => [] } }));

afterEach(cleanup);

const poster = "https://haloticket-media-bucket.s3.ap-southeast-1.amazonaws.com/events/poster.png";
const gallery = "https://haloticket-media-bucket.s3.ap-southeast-1.amazonaws.com/events/gallery.png";
const noop = () => {};

function EventForm({ initialDescription }: { initialDescription: string }) {
  const [description, setDescription] = useState(initialDescription);
  return (
    <>
      <Step1EventInfo
        title="Giáng Hương" setTitle={noop}
        category="" setCategory={noop} locationType="offline" setLocationType={noop}
        locationName="" setLocationName={noop} city="" setCity={noop} ward="" setWard={noop}
        address="" setAddress={noop} posterImage={null} setPosterImage={noop}
        bannerImage={null} setBannerImage={noop} description={description} setDescription={setDescription}
        galleryImages={[gallery]} organizerName="" setOrganizerName={noop} organizerInfo="" setOrganizerInfo={noop}
        organizerLogo={null} setOrganizerLogo={noop} errors={{}} onNext={noop}
      />
      <output data-testid="saved-description">{description}</output>
    </>
  );
}

it("renders stored HTML and inserts a gallery image into the editable description", async () => {
  await act(async () => {
    render(<EventForm initialDescription={`<p><strong>Giáng Hương</strong></p><p><img src="${poster}" alt="Poster Giáng Hương"></p>`} />);
  });
  const editor = screen.getByRole("textbox", { name: "Mô tả chi tiết nội dung sự kiện" });
  expect(within(editor).getByRole("img", { name: "Poster Giáng Hương" })).toHaveAttribute("src", poster);
  expect(editor.querySelector("strong")).toHaveTextContent("Giáng Hương");
  fireEvent.click(screen.getByRole("button", { name: "Chèn ảnh này vào mô tả sự kiện" }));
  expect(within(editor).getAllByRole("img")).toHaveLength(2);
  expect(screen.getByTestId("saved-description").textContent).toContain(`src="${gallery}"`);
});

it("opens an older Markdown description as formatted text", async () => {
  await act(async () => {
    render(<EventForm initialDescription={"## Chương trình\n\n**Mở màn**\n\n1. Phần một\n2. Phần hai"} />);
  });
  const editor = screen.getByRole("textbox", { name: "Mô tả chi tiết nội dung sự kiện" });
  expect(within(editor).getByRole("heading", { level: 2 })).toHaveTextContent("Chương trình");
  expect(editor.querySelector("strong")).toHaveTextContent("Mở màn");
  expect(within(editor).getAllByRole("listitem")).toHaveLength(2);
});

it("keeps a saved video and its alternate source when editing the description", async () => {
  const primary = "https://cdn.example.com/event.mp4";
  const alternate = "https://cdn.example.com/event.webm";
  const cover = "https://cdn.example.com/video-cover.jpg";
  await act(async () => {
    render(<EventForm initialDescription={`<p>Chương trình</p><video controls poster="${cover}" width="560" height="315"><source src="${primary}"><source src="${alternate}"></video>`} />);
  });
  const editor = screen.getByRole("textbox", { name: "Mô tả chi tiết nội dung sự kiện" });
  expect(editor.querySelector("video")).toHaveAttribute("poster", cover);
  expect(editor.querySelector("video")).toHaveAttribute("height", "315");
  fireEvent.click(screen.getByRole("button", { name: "Chèn ảnh này vào mô tả sự kiện" }));
  const saved = screen.getByTestId("saved-description").textContent;
  expect(saved).toContain(`src="${primary}"`);
  expect(saved).toContain(`src="${alternate}"`);
  expect(saved).toContain(`src="${gallery}"`);
});
