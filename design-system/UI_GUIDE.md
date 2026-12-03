# HaloTicket UI Guide

This guide translates `DESIGN.md` into day-to-day UI rules for HaloTicket. Use it before creating or refactoring screens in `haloticket-web`.

HaloTicket is one shared React 19 + TypeScript + Vite app. Client, resale, customer account, and admin UI must all follow the existing `src` structure. Do not create separate `client/` or `admin/` apps.

## What awesome-design-md Is For

The `awesome-design-md` skill is used to create Google Stitch-style `DESIGN.md` files: a structured design specification that tells agents and developers how a product should look and behave.

For HaloTicket, it defines:

- The visual mood: energetic event discovery, calm checkout, dense admin operations.
- The token system: colors, typography, spacing, radius, shadows, and state roles.
- Component rules: buttons, event cards, forms, badges, navigation, tables, modals.
- Layout rules: grids, containers, admin shells, mobile collapse behavior.
- Guardrails: what to do, what to avoid, and how future UI should be prompted.

Primary source of truth:

- `design-system/DESIGN.md` for design intent and UI rules.
- `src/index.css` for the app theme entry point and Light Mode.
- [charcoal-dark.tokens.css](charcoal-dark.tokens.css) for the Dark Mode palette and aliases.

## UI Personality

HaloTicket should feel like a polished event commerce platform:

- Public pages are image-led, lively, and fast to scan.
- Ticket selection and checkout are calm, explicit, and trust-focused.
- Customer account pages are clear and reassuring.
- Admin pages are compact, quiet, and optimized for repeated work.

Use event artwork for emotion. Let the interface provide structure.

## Color Rules

Use token-backed colors instead of hardcoded hex values in components.

Main roles:

- `--color-brand-primary`: primary CTA, active nav, selected filters, progress.
- `--color-brand-accent`: discovery accents, gradients, focus details.
- `--color-brand-rose`: hot events, resale, urgency, destructive emphasis.
- `--bg-page`: app background.
- `--bg-card`: cards and panels.
- `--text-main`: headings and primary content.
- `--text-muted`: metadata and secondary copy.
- `--border-color`: default borders.

Use rose carefully. It should mean urgency, resale, destructive action, or high-attention status.

## Typography Rules

Use `Plus Jakarta Sans` everywhere.

Suggested usage:

- Page title: `text-2xl` or `text-3xl`, bold.
- Section title: `text-xl` or `text-2xl`, bold.
- Card title: `text-sm` to `text-base`, bold, max 2 lines.
- Body: `text-sm` or `text-base`.
- Metadata: `text-xs` or `text-sm`, muted.
- Price: bold or extra-bold, primary or rose depending on context.

Do not use viewport-scaled type. Keep letter spacing at normal unless a tiny label truly needs uppercase treatment.

## Layout Rules

Public layout:

- Use a centered container with max width around `1200px`.
- Use full-width page sections, not floating section cards.
- Event grids collapse by reducing columns, not by shrinking text too far.
- Keep image ratios stable: `16 / 9` for standard cards, `3 / 4` for poster cards.

Checkout layout:

- Mobile: single-column flow.
- Desktop: content + summary columns.
- Totals, vouchers, fees, and final CTA must stay visually obvious.

Admin layout:

- Future admin features live under `src/features/admin/*`.
- Use admin layout components under `src/layouts`, still inside the same Vite app.
- Prefer tables, filter bars, compact panels, and status chips.
- Use borders and row hover states more than shadows.

## Trang quản lý bài viết Blog

Dùng giao diện **Quản lý bài viết** của Admin làm mẫu cho **Bài viết của tôi** và **Bài viết sự kiện**.

- Token CSS của Blog bắt đầu bằng `--blog-` trong [blog-management.tokens.css](blog-management.tokens.css). Các màu nền, chữ, viền và nút chính kế thừa theme HaloTicket qua `--bg-page`, `--bg-card`, `--text-main`, `--border-color` và `--color-brand-primary`.
- Dùng [blogManagement.css](../src/components/blog/management/blogManagement.css) với container `blog-management-workspace`. Bộ lọc xếp theo chiều rộng vùng nội dung để phù hợp khi sidebar mở. Bọc bảng bằng `blog-management-table-scroll` để chỉ cuộn ngang bên trong bảng. Ẩn thanh cuộn khi cột ở kích thước mặc định. Khi người dùng kéo rộng cột quá khung, thanh cuộn xuất hiện.
- Dùng [BlogManagementTable.tsx](../src/components/blog/management/BlogManagementTable.tsx) cho nút làm mới, menu thao tác, bộ lọc khoảng ngày, nội dung khi bảng rỗng hoặc lỗi và phân trang. Luôn giữ hàng tiêu đề và cột STT. Phân trang dùng tổng bản ghi từ API.
- Chip lọc dùng độ đậm thường khi chưa chọn. Chip **Bản nháp** có màu xám trung tính, chuyển sang màu chính với chữ đậm khi chọn. Dùng `BlogStatusBadge` cho trạng thái trên từng dòng.
- [OrganizerPostsPage.tsx](../src/features/organizer/blog/OrganizerPostsPage.tsx) phục vụ cả hai trang của BTC. Truyền `scopedEventId` để giới hạn danh sách và đường dẫn soạn bài theo sự kiện. Bộ lọc sự kiện xuất hiện ở **Bài viết của tôi**. Quyền hiển thị thao tác lấy từ `getOrganizerPostActions`.

### Kéo chỉnh độ rộng cột

| Token | Giá trị và cách dùng |
|---|---|
| `--blog-resize-header-padding` | `1rem` bên phải tiêu đề có vạch kéo |
| `--blog-resize-hit-width`, `--blog-resize-edge-offset` | Vùng kéo rộng `12px`, đặt lệch `-1px` ở mép phải |
| `--blog-resize-line-width`, `--blog-resize-line-height`, `--blog-resize-line-tint` | Vạch luôn hiển thị, dày `1px`, cao `64%` của ô tiêu đề, pha `82%` màu `--text-muted` |
| `--blog-resize-active-line-width`, `--blog-resize-active-line-height` | Khi hover, focus bằng bàn phím hoặc đang kéo, vạch dày `3px`, cao `75%` và dùng `--color-brand-primary` |

1. Gắn `tableRef`, `tableStyle` và `tableClassName` từ [useResizableColumns.ts](../src/components/blog/management/useResizableColumns.ts) vào bảng. Đặt `BlogColGroup` ngay trước `thead` và truyền `widths`. Bảng dùng bố cục tự động ban đầu và chuyển sang độ rộng cố định theo từng cột khi chỉnh.
2. Đặt `BlogResizeHandle` sau nội dung ô `th` và truyền `resizeHandleProps(index, label)`. Tiêu đề giữ trên một dòng. Giới hạn co là giá trị lớn hơn giữa chiều rộng tối thiểu của cột và chiều rộng nội dung tiêu đề đo được, gồm biểu tượng sắp xếp và khoảng đệm.
3. Khi kéo, dùng vị trí con trỏ và độ rộng các cột lúc bắt đầu. Cột bên phải co tới giới hạn, sau đó bảng mở rộng trong vùng `blog-management-table-scroll`. Kéo mép phải của cột cuối chỉnh riêng cột đó.
4. Tab tới vạch kéo và dùng phím mũi tên trái hoặc phải để chỉnh `16px` mỗi lần. Nhấn đúp vào vạch kéo để trả bảng về bố cục tự động.

### Thanh lọc danh sách quản trị

Lấy [Quản lý bài viết](../src/features/admin/blog/AdminBlogPostsPage.tsx) làm mẫu cho các danh sách Blog và Tương tác của Admin và Ban tổ chức, kể cả các trang giới hạn theo một sự kiện.

1. Dùng `BlogFilterPanel` với `BlogFilterSearch` bên trái, `BlogFilterSelect` có nhãn trong ô, và nhóm nút **Bộ lọc / Đặt lại** bên phải. Điều khiển tự xuống hàng khi vùng nội dung hẹp.
2. Truyền `dateLabel` theo mốc ngày của bảng. Nút **Bộ lọc** mở hoặc đóng vùng **Từ ngày / Đến ngày**, mặc định thu gọn. Người dùng bấm **Áp dụng** để lọc theo khoảng ngày vừa nhập. Tìm kiếm, đổi danh sách chọn hoặc đổi chip vẫn dùng khoảng ngày đã áp dụng.
3. Danh sách chọn áp dụng ngay. Ô tìm kiếm áp dụng sau khi ngừng nhập hoặc nhấn Enter. **Đặt lại** xóa điều kiện và thu gọn vùng ngày. Khi lọc hoặc đặt lại, đưa danh sách về trang đầu và giữ phạm vi sự kiện cố định.
4. Đặt `FilterChipGroup` dưới đường phân cách. Chip áp dụng ngay và dùng số đếm từ API nếu có. Chip **Có báo cáo** có thể kết hợp với trạng thái đang chọn.
5. Dùng token trong [blog-management.tokens.css](blog-management.tokens.css) cho nền, viền, khoảng cách và chiều rộng nút chính. [blogManagement.css](../src/components/blog/management/blogManagement.css) áp dụng các token này ở cả light và dark.
6. Dùng `data-blog-page-tab` trên liên kết điều hướng Admin. `aria-current="page"` điều khiển màu chữ và gạch chân của tab đang mở.

Chọn trường lọc theo dữ liệu và phạm vi của từng bảng.

| Danh sách | Điều kiện lọc chính | Khoảng ngày |
|---|---|---|
| Bài viết Admin | Từ khóa, nguồn, danh mục, trạng thái xuất bản | Ngày cập nhật |
| Chờ kiểm duyệt | Từ khóa, danh mục, loại yêu cầu | Ngày gửi duyệt |
| Danh mục Admin | Tên danh mục, trạng thái bật/tắt | Ngày cập nhật |
| Thẻ Admin | Tên thẻ | Ngày cập nhật |
| Đánh giá Admin | Nội dung, số sao, trạng thái hậu kiểm, có báo cáo | Ngày gửi đánh giá |
| Bình luận và hỏi đáp Admin | Nội dung, nguồn Blog hoặc sự kiện, trạng thái hậu kiểm, có báo cáo | Ngày gửi bình luận hoặc câu hỏi |
| Báo cáo vi phạm | Nội dung hoặc người báo cáo, loại nội dung, trạng thái xử lý | Ngày gửi báo cáo |
| Bài viết của tôi (BTC) | Tiêu đề, danh mục, sự kiện liên kết, trạng thái xuất bản | Ngày cập nhật |
| Bài viết trong sự kiện của BTC | Tiêu đề, danh mục, trạng thái xuất bản | Ngày cập nhật |
| Đánh giá & phản hồi (BTC) | Nội dung, BTC, sự kiện, số sao, trạng thái phản hồi | Ngày gửi đánh giá |
| Đánh giá trong sự kiện của BTC | Nội dung, số sao, trạng thái phản hồi | Ngày gửi đánh giá |
| Hỏi đáp trong sự kiện của BTC | Nội dung câu hỏi, trạng thái trả lời chính thức của BTC | Ngày gửi câu hỏi |

Trong trang đã cố định theo sự kiện, phạm vi sự kiện lấy từ đường dẫn. **Đặt lại** giữ phạm vi này.

### Bộ lọc nhanh Semantic Dot

Áp dụng `FilterChipGroup` cho **Quản lý bài viết**, **Tương tác** của Admin, **Bài viết của tôi** và **Bài viết sự kiện** của BTC. Hai trang BTC dùng chung `OrganizerPostsPage.tsx` và xác định phạm vi sự kiện bằng `scopedEventId`.

Token và CSS nằm tại [filterChip.css](../src/components/common/filterChip.css), được nạp cùng [FilterChip.tsx](../src/components/common/FilterChip.tsx). Token dùng theme HaloTicket hiện có và có giá trị riêng cho `.dark`:

| Token | Vai trò |
|---|---|
| `--filter-chip-border`, `--filter-chip-text`, `--filter-chip-bg` | Viền, chữ và nền mặc định |
| `--filter-chip-hover-bg`, `--filter-chip-hover-border` | Nền và viền khi hover |
| `--filter-chip-selected-bg`, `--filter-chip-selected-hover-bg`, `--filter-chip-active-text` | Lựa chọn hiện tại và hover trên lựa chọn |
| `--filter-chip-count-bg`, `--filter-chip-count-text` | Nền và chữ của số đếm |

- Mặc định: nền theo `--bg-card`, viền Slate 200, chữ Slate 600, chữ thường `500`. Hover pha primary nhẹ vào nền và viền; chip giữ nguyên kích thước.
- Được chọn: nền primary tint, viền và chữ primary, chữ đậm `600`; icon Check thay chấm trạng thái. Hover trên chip đang chọn tăng tint nhẹ.
- Chấm trạng thái giữ màu ý nghĩa: success Emerald 500, pending Amber 500, review Orange 500, processing Blue 500, failure Red 500, draft Slate 400, inactive Slate 500. Chấm mặc định biến mất khi chip được chọn.
- Kích thước chuẩn: cao `2rem`, padding ngang `0.75rem`, gap nhóm `0.5rem`, chữ `0.8125rem`, dot `0.4375rem`, khung icon `0.875rem`, count tối thiểu `1.125rem`. Trong thanh lọc Blog trên desktop, `blogManagement.css` thu gọn chiều cao chip còn `1.9rem`.
- Chuyển trạng thái trong `150ms`; hỗ trợ `:focus-visible` và `prefers-reduced-motion`. Không thêm shadow, scale hoặc dịch chuyển cho chip.

Dùng component theo kiểu controlled: truyền `value`, `options` và `onChange`; mỗi option có `value`, `label`, `count` cùng `semanticColor` khi phù hợp. `FilterChipGroup` chỉ hiển thị trạng thái và phát lựa chọn; logic lọc, đếm và tải lại dữ liệu vẫn thuộc trang/API. Dùng `reserveCount` nếu count xuất hiện sau khi tải để chừa sẵn chỗ; đặt `selectOnArrow` khi cần điều hướng nhóm bằng phím mũi tên. Giữ `role="group"`, nhãn truy cập được và `aria-pressed` do component cung cấp.

## Charcoal Dark

Customer Website, Admin Center và Organizer Center dùng cùng bảng màu khi `ThemeProvider` đặt `dark` trên `html`. Các modal, dropdown và portal kế thừa token từ đó.

- Nền trang `--bg-page` là `#27272A`, card và thân bảng dùng `--bg-card` (`#202024`), tiêu đề bảng dùng `--bg-table-header` (`#2C2C30`). Dùng `--bg-elevated` (`#303034`) cho menu và hộp thoại, `--bg-input` cho ô nhập và `--bg-card-hover` cho hover.
- [charcoalDark.css](../src/layouts/charcoalDark.css) dùng `data-dashboard-shell` để áp dụng quy tắc bảng và form quản trị. Các thành phần dùng chung đánh dấu bề mặt qua `data-dashboard-surface`. Sidebar BTC giữ ảnh thương hiệu. Ánh xanh mờ được đặt trong hero sự kiện của Customer.
- Dùng `--text-main` cho nội dung chính, `--text-secondary` cho nhãn và tiêu đề cột, `--text-muted` cho metadata và placeholder. Viền nhập liệu dùng `--border-input-visible`, đường phân cách dùng `--border-divider`.
- Dùng `--color-brand-text` cho chữ, icon tương tác và gạch chân tab. Dùng `--color-brand-button` cho nền nút chính. Các badge dùng cặp `--status-*-bg` / `--status-*-text`. Chip **Đã gỡ** dùng chấm đỏ theo `semanticColor="failure"` khi chưa chọn.
- Dùng `:focus-visible` với `--focus-ring-color` để thể hiện vị trí focus. Tab dùng gạch chân theo `aria-current="page"`, dành vòng focus cho điều hướng bàn phím.

## Component Rules

### Buttons

Use `src/components/common/Button.tsx` first.

- Primary: booking, checkout, save, publish.
- Secondary: alternate action.
- Outline: filters, admin toolbars, secondary navigation.
- Ghost: header actions, table actions, icon actions.
- Gradient: public discovery moments only.
- Destructive: cancel, delete, fail-state confirmation.

### Event Cards

Event cards must include:

- Stable image ratio.
- Title clamped to 2 lines.
- Date and location metadata.
- Price or starting price.
- Badges for hot, resale, or category when relevant.

Hover can lift and zoom image slightly, but card size must not change.

### Forms

Forms should use:

- Clear labels.
- Tokenized focus ring.
- Visible invalid state.
- Helpful error copy.
- Disabled state that is visually distinct.

Do not hide required payment, voucher, or ticket constraints in placeholder text.

### Badges

Use status colors consistently:

- Success: paid, active, published, completed.
- Warning: pending, low stock, review needed.
- Danger: failed, cancelled, expired.
- Info: draft, processing, note.
- Rose: hot or resale emphasis.

### Tables

Admin tables should have:

- Compact 14px body text.
- Sticky headers for long lists where useful.
- Row hover state.
- Status badges.
- Short actions or icon buttons with accessible names.

## Folder Rules

Use the existing structure:

```txt
src/components/common       shared primitives
src/features/<feature>      route-level feature screens
src/features/<feature>/components
src/layouts                 public and future admin shells
src/routes                  route definitions and path helpers
src/services                API clients and service utilities
src/types                   shared TypeScript types
src/utils                   formatting and pure helpers
```

Future admin example:

```txt
src/features/admin/events/EventManagement.tsx
src/features/admin/events/components/EventTable.tsx
src/features/admin/orders/OrderManagement.tsx
src/layouts/AdminLayout.tsx
```

Do not use:

```txt
haloticket-web/client
haloticket-web/admin
```

## Responsive Rules

- Mobile touch targets should be at least `44px`.
- Avoid hover-only information.
- Filters become drawers/modals on mobile.
- Tables may scroll horizontally on mobile.
- Cards should not resize when content loads or badges appear.
- Long Vietnamese event names must wrap or clamp cleanly.

## Quick Checklist

Before finishing UI work:

- Read `design-system/DESIGN.md`.
- Use tokens from `design-system/tokens.css`.
- Follow the current `src` folder structure.
- Reuse `src/components/common` before creating new primitives.
- Check light and dark mode.
- Check mobile and desktop layouts.
- Run `npm run build` for UI changes that affect the app.
