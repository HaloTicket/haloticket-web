import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EventSettlement, PayoutResponse } from "@/types";
import { payoutSlices } from "./financeChartData";

const colors = ["#005cff", "#00b585", "#ffab24", "#fa4668"];
/** Định dạng số tiền theo kiểu Việt Nam kèm ký hiệu ₫. */
const formatMoney = (value: unknown) => `${Number(value).toLocaleString("vi-VN")} ₫`;

/** Biểu đồ tài chính: cột theo từng mục (một hoặc hai chuỗi) và biểu đồ tròn tỷ lệ trạng thái yêu cầu rút tiền. */
export function FinanceCharts({ bars, slices, title, subtitle, series, embedded = false }: {
  bars: { label: string; first: number; second?: number }[];
  slices: { name: string; value: number }[];
  title: string;
  subtitle: string;
  series: [string, string?];
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const total = slices.reduce((sum, item) => sum + item.value, 0);
  const palette = embedded
    ? ["var(--color-brand-primary)", "var(--color-success)", "var(--color-orange-500)", "var(--color-danger)"]
    : colors;
  const panelStyle = embedded ? "min-w-0 p-3" : "finance-panel min-w-0 p-5";
  const gridStyle = embedded ? "overflow-x-clip divide-y divide-(--border-color) lg:grid-cols-[3fr_2fr] lg:divide-x lg:divide-y-0" : "gap-4 lg:grid-cols-[1.55fr_1fr]";
  const chartHeight = embedded ? "mt-3 h-44" : "mt-4 h-52";
  const tooltipStyle = embedded ? { background: "var(--bg-card)", color: "var(--text-main)", border: "1px solid var(--border-color)", borderRadius: "var(--blog-control-radius)", fontSize: 12 }
    : { border: "1px solid #e2ebf7", borderRadius: 10, fontSize: 12 };
  const tickColor = embedded ? "var(--text-muted)" : "#62769c";
  return <section className={`finance-insights grid ${gridStyle}`} aria-label={t("Biểu đồ tài chính")}>
    <div className={panelStyle}>
      <h2 className="text-sm font-bold">{title}</h2><p className="mt-1 text-xs app-text-muted">{subtitle}</p>
      <div className="mt-4 flex flex-wrap gap-5 text-xs app-text-muted">{series.filter(Boolean).map((name, index) => <span key={name} className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full" style={{ background: palette[index] }} />{name}</span>)}</div>
      {bars.length ? <div className={`${chartHeight} w-full`}><ResponsiveContainer width="100%" height="100%"><BarChart data={bars} barGap={5} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}><CartesianGrid vertical={false} stroke={embedded ? "var(--border-color)" : "#edf2fa"} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: tickColor, fontSize: 10 }} tickFormatter={(label: string) => label.length > 15 ? `${label.slice(0, 14)}…` : label} /><YAxis axisLine={false} tickLine={false} width={45} tick={{ fill: tickColor, fontSize: 10 }} tickFormatter={(value: number) => value >= 1e6 ? `${value / 1e6}tr` : value >= 1e3 ? `${value / 1e3}k` : String(value)} /><Tooltip formatter={formatMoney} contentStyle={tooltipStyle} itemStyle={embedded ? { color: "var(--text-main)" } : undefined} /><Bar dataKey="first" name={series[0]} fill={palette[0]} radius={[3, 3, 0, 0]} maxBarSize={24} />{series[1] && <Bar dataKey="second" name={series[1]} fill={palette[1]} radius={[3, 3, 0, 0]} maxBarSize={24} />}</BarChart></ResponsiveContainer></div> : <div className="flex h-60 items-center justify-center text-sm app-text-muted">{t("Chưa có dữ liệu để hiển thị biểu đồ.")}</div>}
    </div>
    <div className={panelStyle}><h2 className="text-sm font-bold">{t("Trạng thái yêu cầu rút tiền")}</h2><p className="mt-1 text-xs app-text-muted">{t("Phân bổ theo số yêu cầu đã ghi nhận")}</p>
      <div className={`mt-3 flex flex-wrap items-center justify-center gap-4 ${embedded ? "min-h-44" : "min-h-56"}`}>
        <div className="relative h-44 w-44 shrink-0">{total > 0 ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={slices} dataKey="value" nameKey="name" innerRadius={58} outerRadius={78} paddingAngle={2} stroke="none">{slices.map((slice, index) => <Cell key={slice.name} fill={palette[index]} />)}</Pie><Tooltip contentStyle={embedded ? tooltipStyle : undefined} itemStyle={embedded ? { color: "var(--text-main)" } : undefined} /></PieChart></ResponsiveContainer> : <div className="absolute inset-3 rounded-full border-[18px] border-blue-50 dark:border-(--border-color)" />}<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="text-2xl">{total}</strong><span className="text-[11px] app-text-muted">{t("Tổng yêu cầu")}</span></div></div>
        <ul className="min-w-32 flex-1 space-y-4 text-xs">{slices.map((slice, index) => <li key={slice.name} className="flex items-center justify-between gap-3"><span className="inline-flex items-center gap-2 app-text-muted"><i className="h-2 w-2 rounded-full" style={{ background: palette[index] }} />{slice.name}</span><strong>{slice.value}</strong></li>)}</ul>
      </div>
    </div>
  </section>;
}

/** Biểu đồ tài chính của tổ chức: doanh thu gộp và đã chi trả của tối đa 8 sự kiện, cùng cơ cấu trạng thái các yêu cầu rút tiền. */
export function FinanceInsights({ events, payouts }: { events: EventSettlement[]; payouts: PayoutResponse[] }) {
  return <FinanceCharts bars={events.slice(0, 8).map(event => ({ label: event.eventName, first: Number(event.grossAmount), second: Number(event.paidAmount) }))} slices={payoutSlices(payouts)} title="Doanh thu & Chi trả theo sự kiện" subtitle="Tối đa 8 sự kiện trong danh sách hiện tại" series={["Doanh thu đã thu", "Đã chi trả"]} />;
}
