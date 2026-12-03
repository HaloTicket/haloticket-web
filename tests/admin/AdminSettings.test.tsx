// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import '@/i18n';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLanguage } from '@/i18n';
import { ThemeProvider } from '@/context/ThemeContext';
import AdminSettings from '@/features/admin/settings/AdminSettings';
import { AdminAccessBoundary } from '@/features/admin/settings/AdminAccessBoundary';

const api = vi.hoisted(() => ({
  access: vi.fn(), notifications: vi.fn(), saveNotifications: vi.fn(),
  identity: vi.fn(), security: vi.fn(), revokeSessions: vi.fn(),
  getProfile: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn(), uploadImage: vi.fn(),
}));
vi.mock('@/services/adminSettingsApi', () => ({
  adminSettingsApi: api, notificationTopics: ['MODERATION', 'FINANCE', 'TRANSFERS', 'COMPLAINTS', 'ACCOUNTS'],
}));
vi.mock('@/services/userApi', async (original) => ({
  ...(await original<typeof import('@/services/userApi')>()), userApi: api,
}));
vi.mock('@/services/mediaApi', () => ({ mediaApi: api }));
vi.mock('@/services/adminReportsApi', () => ({ getCheckinReport: () => Promise.resolve({
  summary: { eligibleTickets: 12, checkedInTickets: 4, notCheckedInTickets: 8, checkinRate: 33.3 },
  byEvent: [], timeline: [],
}) }));

const profile = {
  id: 'admin-1', fullName: 'Nguyễn Văn An', email: 'admin@example.test', phoneNumber: '0901234567',
  status: 'ACTIVE', gender: 'MALE', roles: ['ADMIN'],
};

function Location() { return <output data-testid="location">{useLocation().pathname}</output>; }

function renderSettings(section: string) {
  render(<ThemeProvider><MemoryRouter initialEntries={['/admin/settings/' + section]}>
    <Routes><Route path="/admin/settings/:section" element={<><AdminSettings /><Location /></>} /></Routes>
  </MemoryRouter></ThemeProvider>);
}

beforeEach(async () => {
  localStorage.clear();
  await setLanguage('vi');
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  api.notifications.mockResolvedValue({ showToasts: true, mutedTopics: [] });
  api.identity.mockResolvedValue({ status: 'NOT_STARTED' });
  api.security.mockResolvedValue({ otpConfigured: false, currentSessionKnown: false, sessions: [] });
  api.getProfile.mockResolvedValue(profile);
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('redirects the previous privacy tab and preserves four tabs with routing', async () => {
  renderSettings('privacy');
  expect(await screen.findByRole('link', { name: 'Tài khoản & bảo mật', current: 'page' })).toBeVisible();
  expect(screen.getByTestId('location')).toHaveTextContent('/account-security');
  const navigation = screen.getByRole('navigation', { name: 'Mục cài đặt' });
  expect(navigation.querySelectorAll('a[data-blog-page-tab]')).toHaveLength(4);
  await userEvent.click(screen.getByRole('link', { name: 'Giao diện' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/appearance');
  expect(within(navigation).getAllByRole('link', { current: 'page' })).toHaveLength(1);
  await act(() => setLanguage('en'));
  expect(await screen.findByRole('link', { name: 'Appearance', current: 'page' })).toBeVisible();
});

it('previews theme, accent and density before saving and restores the original options', async () => {
  const user = userEvent.setup();
  renderSettings('appearance');
  await screen.findByText('33,3%');
  const mode = screen.getByRole('group', { name: 'Chế độ hiển thị' });
  await user.click(within(mode).getByRole('button', { name: 'Tối' }));
  await user.click(screen.getByRole('button', { name: 'Tím' }));
  await user.click(screen.getByRole('button', { name: 'Gọn gàng' }));
  const preview = screen.getByLabelText('Xem trước báo cáo check-in');
  expect(preview).toHaveAttribute('data-preview-dark', 'true');
  expect(preview).toHaveAttribute('data-preview-density', 'compact');
  expect(document.documentElement).not.toHaveClass('dark');
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(JSON.parse(localStorage.getItem('haloticket_admin_appearance')!)).toEqual({ accent: '#7319ef', density: 'compact' });
  await user.click(screen.getByRole('button', { name: 'Khôi phục mặc định' }));
  expect(preview).toHaveAttribute('data-preview-dark', 'false');
  expect(document.documentElement).toHaveClass('dark');
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(document.documentElement).not.toHaveClass('dark');
});

it('loads and persists toast preferences while keeping mandatory alerts available', async () => {
  api.saveNotifications.mockImplementation(value => Promise.resolve(value));
  renderSettings('messages');
  await userEvent.click(await screen.findByRole('switch', { name: 'Tài chính & giao dịch' }));
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(api.saveNotifications).toHaveBeenCalledWith({ showToasts: true, mutedTopics: ['FINANCE'] });
  expect(screen.getAllByText('Bắt buộc')).toHaveLength(2);
});

it('blocks Admin features when the backend requires identity verification', async () => {
  api.access.mockResolvedValue({ state: 'VERIFICATION_REQUIRED' });
  render(<MemoryRouter initialEntries={['/admin']}><AdminAccessBoundary>
    <p>Admin dashboard</p>
  </AdminAccessBoundary></MemoryRouter>);
  expect(await screen.findByRole('link', { name: 'Mở thiết lập bảo mật' })).toHaveAttribute('href', '/admin/settings/account-security');
  expect(screen.queryByText('Admin dashboard')).not.toBeInTheDocument();
});

it('guides an unverified admin through security setup and explains a previous identity conflict', async () => {
  api.access.mockResolvedValue({ state: 'VERIFICATION_REQUIRED' });
  api.identity.mockResolvedValue({ status: 'REJECTED', reasonCode: 'DUPLICATE_IDENTITY' });
  render(<MemoryRouter initialEntries={['/admin/dashboard']}><AdminAccessBoundary>
    <p>Admin dashboard</p>
  </AdminAccessBoundary></MemoryRouter>);

  await userEvent.click(await screen.findByRole('link', { name: 'Mở thiết lập bảo mật' }));
  expect(await screen.findByRole('heading', { name: 'Tài khoản & bảo mật' })).toBeVisible();
  expect(await screen.findByRole('alert')).toHaveTextContent('CCCD đã được liên kết với tài khoản khác');
  expect(screen.getByRole('link', { name: 'Xác minh danh tính' })).toHaveAttribute(
    'href', '/admin/identity-verification?returnUrl=%2Fadmin%2Fsettings%2Faccount-security',
  );
  expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
  expect(screen.queryByText('Admin dashboard')).not.toBeInTheDocument();
});

it('updates an editable profile and avatar without modifying sign-in identifiers', async () => {
  api.uploadImage.mockResolvedValue({ imageUrl: 'https://example.test/avatar.png' });
  api.updateProfile.mockImplementation(payload => Promise.resolve({ ...profile, ...payload }));
  const user = userEvent.setup();
  renderSettings('profile');
  const name = await screen.findByRole('textbox', { name: 'Tên' });
  expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('readonly');
  expect(screen.getByRole('textbox', { name: 'Số điện thoại' })).toHaveAttribute('readonly');
  expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  expect(name).toHaveAttribute('readonly');
  await user.click(screen.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }));
  await user.clear(name);
  await user.type(name, 'Minh');
  await user.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, new File(['avatar'], 'avatar.png', { type: 'image/png' }));
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(api.updateProfile).toHaveBeenCalledWith({
    fullName: 'Nguyễn Văn Minh', phoneNumber: profile.phoneNumber, gender: 'MALE', avatarUrl: 'https://example.test/avatar.png',
  });
});

it('submits the password form only after confirming the new password', async () => {
  api.changePassword.mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderSettings('account-security');
  const current = screen.getByLabelText(/^Mật khẩu hiện tại/, { selector: 'input' });
  await user.type(current, 'Current-password1');
  await user.type(screen.getByLabelText(/^Mật khẩu mới/, { selector: 'input' }), 'New-password2');
  const submit = screen.getByRole('button', { name: 'Cập nhật mật khẩu' });
  expect(submit).toBeDisabled();
  await user.type(screen.getByLabelText(/^Xác nhận mật khẩu mới/, { selector: 'input' }), 'New-password2');
  await user.click(submit);
  expect(api.changePassword).toHaveBeenCalledWith({ currentPassword: 'Current-password1', newPassword: 'New-password2' });
  await waitFor(() => expect(current).toHaveValue(''));
});

it('requires the authenticator code when 2FA is enabled for the password change', async () => {
  api.changePassword.mockResolvedValue(undefined);
  api.security.mockResolvedValue({ otpConfigured: true, currentSessionKnown: true, sessions: [] });
  const user = userEvent.setup();
  renderSettings('account-security');
  await screen.findByText('Đang bật');
  await user.type(screen.getByLabelText(/^Mật khẩu hiện tại/, { selector: 'input' }), 'Current-password1');
  await user.type(screen.getByLabelText(/^Mật khẩu mới/, { selector: 'input' }), 'New-password2');
  await user.type(screen.getByLabelText(/^Xác nhận mật khẩu mới/, { selector: 'input' }), 'New-password2');
  await user.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Xác thực đổi mật khẩu' });
  expect(api.changePassword).not.toHaveBeenCalled();
  await user.type(within(dialog).getByLabelText('Mã xác thực'), '654321');
  await user.click(within(dialog).getByRole('button', { name: 'Cập nhật mật khẩu' }));
  expect(api.changePassword).toHaveBeenCalledWith({ currentPassword: 'Current-password1', newPassword: 'New-password2', otp: '654321' });
});

it('asks for confirmation before revoking another Keycloak session', async () => {
  api.security.mockResolvedValue({
    otpConfigured: true, currentSessionKnown: true,
    sessions: [{ id: 'current', current: true, clients: ['haloticket-web'] }, { id: 'other', current: false, clients: ['account'] }],
  });
  api.revokeSessions.mockResolvedValue(undefined);
  renderSettings('account-security');
  await userEvent.click(await screen.findByRole('button', { name: 'Thao tác phiên' }));
  await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất phiên', hidden: true }));
  expect(api.revokeSessions).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('alertdialog', { name: 'Thu hồi phiên đăng nhập?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Đăng xuất' }));
  expect(api.revokeSessions).toHaveBeenCalledWith('other');
});

it('sorts the full list before paging, supports changing page size and exposes column resize handles', async () => {
  api.security.mockResolvedValue({
    otpConfigured: false, currentSessionKnown: true,
    sessions: Array.from({ length: 9 }, (_, index) => ({
      id: String(index + 1), current: index === 8, clients: ['Client ' + (index + 1)], browser: 'Chrome 120',
      startedAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    })),
  });
  const user = userEvent.setup();
  renderSettings('account-security');
  const table = await screen.findByRole('table', { name: 'Quản lý phiên đăng nhập' });
  await within(table).findByText('Client 9');
  expect(within(table).queryByText('Client 1')).not.toBeInTheDocument();
  expect(within(table).getAllByRole('separator')).toHaveLength(6);
  expect(table.querySelector('img[src="/assets/browsers/chrome.svg"]')).toBeInTheDocument();
  await user.click(within(table).getByRole('button', { name: 'Thiết bị' }));
  expect(within(table).getByRole('columnheader', { name: 'Thiết bị' })).toHaveAttribute('aria-sort', 'ascending');
  expect(within(table).getByText('Client 1')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(within(table).getByText('Client 9')).toBeVisible();
  expect(within(table).queryByText('Client 1')).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Số bản ghi/trang'), '10');
  expect(within(table).getByText('Client 1')).toBeVisible();
  expect(within(table).getByText('Client 9')).toBeVisible();
});
