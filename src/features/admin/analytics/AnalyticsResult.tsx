import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Bookmark, CalendarDays, Check, Code2, Copy, Download, Grid2X2, Info, Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { BlogColGroup, BlogPagination, BlogResizeHandle, BlogSortHeader } from '@/components/blog/management/BlogManagementTable';
import { useResizableColumns } from '@/components/blog/management/useResizableColumns';
import type { AnalyticsChart, AnalyticsLanguage, AnalyticsResult as Result } from '@/services/adminAnalyticsApi';
import { allColumns, chartModel, columnLabel, exportRows, formatCell, numeric, secondary, timeLabel, type Rows, type Translate } from './analyticsPresentation';

export type ResultTab = 'analysis' | 'data' | 'chart' | 'sql';
const noRows: Rows = [];

function ResultTable({ rows, columnOrder, lang, t }: { rows: Rows; columnOrder?: string[]; lang: AnalyticsLanguage; t: Translate }) {
  const columns = useMemo(() => allColumns(rows, columnOrder), [rows, columnOrder]);
  const minWidths = useMemo(() => [48, ...columns.map(() => 82)], [columns]);
  const { tableRef, tableClassName, tableStyle, widths, resizeHandleProps } = useResizableColumns(columns.length + 1, minWidths);
  const [sort, setSort] = useState<{ column: string; direction: 'asc' | 'desc' }>();
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);
  const ordered = useMemo(() => {
    if (!sort) return rows;
    const sign = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[sort.column];
      const bv = b[sort.column];
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      const x = numeric(av);
      const y = numeric(bv);
      return sign * (x !== undefined && y !== undefined ? x - y : String(av).localeCompare(String(bv), lang, { numeric: true }));
    });
  }, [rows, sort, lang]);
  if (!rows.length) return <p className="analytics-empty">{t('Truy vấn không trả về bản ghi.', 'The query returned no records.')}</p>;
  return <>
    <div className="blog-management-table-scroll analytics-table-scroll" role="region" tabIndex={0} aria-label={t('Bảng dữ liệu phân tích', 'Analytics data table')}>
      <table className={'blog-management-table analytics-table ' + tableClassName} style={tableStyle} ref={tableRef}>
        <BlogColGroup widths={widths} />
        <thead><tr>
          <th className="analytics-index" scope="col">{t('STT', 'No.')}</th>
          {columns.map((column, index) => {
            const label = columnLabel(column, t);
            return <BlogSortHeader key={column} direction={sort?.column === column ? sort.direction : undefined}
              onSort={() => { setSort({ column, direction: sort?.column === column && sort.direction === 'asc' ? 'desc' : 'asc' }); setPage(0); }}
              resizeHandle={<BlogResizeHandle {...resizeHandleProps(index + 1, label)} />}>{label}</BlogSortHeader>;
          })}
        </tr></thead>
        <tbody>{ordered.slice(page * size, (page + 1) * size).map((row, index) => (
          <tr key={index}>
            <td className="analytics-index">{page * size + index + 1}</td>
            {columns.map(column => {
              const value = formatCell(row[column], column, lang);
              return <td key={column} data-numeric={numeric(row[column]) !== undefined || undefined}><span title={value}>{value}</span></td>;
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
    <BlogPagination page={page} size={size} total={rows.length} compact itemsLabel={t('bản ghi', 'records')}
      onPage={setPage} onSize={value => { setSize(value); setPage(0); }} />
  </>;
}

const palette = ['var(--color-brand-primary)', '#15a276', '#db9329', '#8b5cf6', '#0891b2', '#db548c', '#536a9c'];

function ResultChart({ rows, columnOrder, measure, setMeasure, summary, chart, setChart, lang, t }: {
  rows: Rows; columnOrder?: string[]; measure?: string; setMeasure: (value: string) => void;
  summary?: string; chart?: AnalyticsChart; setChart: (chart: AnalyticsChart) => void; lang: AnalyticsLanguage; t: Translate;
}) {
  const model = useMemo(() => chartModel(rows, columnOrder, measure), [rows, columnOrder, measure]);
  if (!model) return <p className="analytics-empty">{t('Kết quả này chưa có nhóm và chỉ số phù hợp để vẽ biểu đồ.', 'This result has no compatible categories and measures to chart.')}</p>;
  const active = chart && model.compatible.includes(chart) ? chart : model.preferred;
  const ordered = active === 'horizontal' ? [...model.points].sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity)) : model.points;
  const points = active === 'horizontal' || active === 'bar' ? ordered.slice(0, 24) : ordered;
  const axisColor = 'var(--text-muted)';
  const name = columnLabel(model.measure, t);
  const valueLabel = (value: unknown) => formatCell(value, model.measure, lang);
  const fullLabel = (value: string) => formatCell(value, model.label, lang);
  const shortLabel = (value: string) => {
    const text = fullLabel(value);
    return text.length > 22 ? text.slice(0, 20) + '…' : text;
  };
  const tooltip = <Tooltip contentStyle={{ background: 'var(--bg-card)', borderColor: 'var(--border-color)', borderRadius: 8, color: 'var(--text-main)' }}
    itemStyle={{ color: 'var(--text-main)' }} formatter={valueLabel} labelFormatter={label => fullLabel(String(label))} />;
  const types = { bar: t('Biểu đồ cột', 'Column chart'), horizontal: t('Biểu đồ thanh ngang', 'Horizontal bars'),
    line: t('Biểu đồ đường', 'Line chart'), pie: t('Biểu đồ donut', 'Donut chart') };
  return <div className="analytics-flow">
    <div className="analytics-heading">
      <h3>{name} · {columnLabel(model.label, t)}</h3>
      <div className="analytics-actions">
        {model.measures.length > 1 && <select aria-label={t('Chỉ số biểu đồ', 'Chart metric')} className="blog-management-control analytics-select"
          value={model.measure} onChange={event => setMeasure(event.target.value)}>
          {model.measures.map(key => <option key={key} value={key}>{columnLabel(key, t)}</option>)}
        </select>}
        <select aria-label={t('Loại biểu đồ', 'Chart type')} className="blog-management-control analytics-select" value={active}
          onChange={event => setChart(event.target.value as AnalyticsChart)}>
          {model.compatible.map(type => <option key={type} value={type}>{types[type]}</option>)}
        </select>
      </div>
    </div>
    <div className="analytics-chart" data-horizontal={active === 'horizontal'} role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {active === 'pie' ? (
          <PieChart><Pie data={points} dataKey="value" nameKey="label" innerRadius="46%" outerRadius="75%" isAnimationActive={false}>
            {points.map((point, index) => <Cell key={point.label} fill={palette[index % palette.length]} />)}
          </Pie><Legend />{tooltip}</PieChart>
        ) : active === 'line' ? (
          <LineChart data={points} margin={{ right: 12, top: 10 }}><CartesianGrid stroke="var(--border-color)" vertical={false} />
            <XAxis dataKey="label" stroke={axisColor} tickFormatter={shortLabel} tick={{ fontSize: 11 }} minTickGap={22} />
            <YAxis stroke={axisColor} tick={{ fontSize: 11 }} tickFormatter={valueLabel} width={90} />
            {tooltip}<Legend /><Line name={name} dataKey="value" stroke={palette[0]} strokeWidth={2.5} dot={points.length <= 32} isAnimationActive={false} />
          </LineChart>
        ) : (
          <BarChart data={points} layout={active === 'horizontal' ? 'vertical' : 'horizontal'} margin={{ right: 12, top: 10 }}>
            <CartesianGrid stroke="var(--border-color)" vertical={active === 'horizontal'} horizontal={active !== 'horizontal'} />
            {active === 'horizontal' ? <>
              <XAxis type="number" stroke={axisColor} tick={{ fontSize: 11 }} tickFormatter={valueLabel} />
              <YAxis type="category" dataKey="label" stroke={axisColor} tickFormatter={shortLabel} tick={{ fontSize: 11 }} width={110} />
            </> : <>
              <XAxis dataKey="label" stroke={axisColor} tickFormatter={shortLabel} tick={{ fontSize: 11 }} minTickGap={18} />
              <YAxis stroke={axisColor} tick={{ fontSize: 11 }} tickFormatter={valueLabel} width={90} />
            </>}
            {tooltip}<Legend /><Bar name={name} dataKey="value" fill={palette[0]} radius={4} isAnimationActive={false} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
    {points.length < ordered.length && <p className="analytics-muted">
      {t('Đang hiển thị', 'Showing')} {points.length}/{ordered.length} {t('nhóm. Xem toàn bộ trong tab Dữ liệu.', 'groups. Open Data to see all records.')}
    </p>}
    {summary && <div className="analytics-note"><h3>{t('Tóm tắt biểu đồ', 'Chart summary')}</h3><p>{summary}</p></div>}
  </div>;
}

const sqlTokens = /('(?:''|[^'])*'|"(?:[^"]|"")*"|\b(?:SELECT|FROM|JOIN|AS|ON|WITH|WHERE|GROUP BY|ORDER BY|LEFT|RIGHT|INNER|LIMIT|DESC|ASC|CASE|WHEN|THEN|ELSE|END|AND|OR|NOT|NULL|IS|DISTINCT|COUNT|SUM|AVG|MIN|MAX|DATE_TRUNC|HAVING|OVER|PARTITION BY|COALESCE|BETWEEN|IN|CAST|OFFSET)\b|\b\d+(?:\.\d+)?\b)/gi;

function SqlPanel({ result, t }: { result: Result; t: Translate }) {
  const sql = result.generated_sql;
  const execution = result.execution;
  if (!sql) return <p className="analytics-empty">{t('Không có câu lệnh SQL cho kết quả này.', 'SQL is unavailable for this result.')}</p>;
  return <div className="analytics-flow">
    <div className="analytics-heading">
      <h3>{t('Câu lệnh SQL được tạo', 'Generated SQL')}</h3>
      <button type="button" className={secondary} onClick={async () => {
        try { await navigator.clipboard.writeText(sql); toast.success(t('Đã sao chép SQL', 'SQL copied')); }
        catch { toast.error(t('Không thể sao chép SQL', 'Could not copy SQL')); }
      }}><Copy size={15} />{t('Sao chép SQL', 'Copy SQL')}</button>
    </div>
    <pre className="analytics-code" tabIndex={0}><code>{sql.split('\n').map((line, index) => (
      <span className="analytics-code-line" key={index}>
        <span aria-hidden="true" className="analytics-line-number">{index + 1}</span>
        {line.split(sqlTokens).map((token, part) => <span className={part % 2 ? (/^['"]/.test(token) ? 'analytics-sql-literal' : 'analytics-sql-keyword') : undefined} key={part}>{token}</span>)}
        {'\n'}
      </span>
    ))}</code></pre>
    {execution && <div className="analytics-note">
      <h3>{t('Thông tin thực thi', 'Execution details')}</h3>
      <dl className="analytics-metadata">
        <div><dt>{t('Thời gian', 'Duration')}</dt><dd>{execution.duration_ms} ms</dd></div>
        <div><dt>{t('Bản ghi trả về', 'Returned records')}</dt><dd>{execution.row_count}</dd></div>
        {execution.validated && <div><dt>{t('Kiểm tra SQL', 'SQL validation')}</dt><dd>{t('Hợp lệ', 'Passed')}</dd></div>}
        <div><dt>{t('Trạng thái thực thi', 'Execution status')}</dt><dd>{t('Thành công', 'Succeeded')}</dd></div>
        {execution.read_only && <div><dt>{t('Phạm vi', 'Access')}</dt><dd>{t('Chỉ đọc', 'Read-only')}</dd></div>}
      </dl>
    </div>}
  </div>;
}

function InsightsPanel({ result, rows, lang, t, legacy }: { result: Result; rows: Rows; lang: AnalyticsLanguage; t: Translate; legacy?: boolean }) {
  if (!rows.length) return <p className="analytics-empty">{t('Truy vấn không có dữ liệu phù hợp nên chưa thể đưa ra nhận định hoặc đề xuất.', 'There are no matching records to support insights or recommendations.')}</p>;
  const insight = result.insights;
  const metrics = rows.length === 1 ? Object.entries(rows[0]).filter(([key, value]) =>
    /^(?:(?:total_)?(?:revenue|tickets_sold|total_tickets|orders|users|events)|(?:ticket|event|order|user|booking)_count|(?:payment_success|success)_pct|count)$/i.test(key)
    && numeric(value) !== undefined) : [];
  return <div className="analytics-flow">
    <div className="analytics-note">
      <h3><Sparkles size={17} />{t('Tóm tắt kết quả', 'Result summary')}</h3>
      <p>{insight?.summary || result.reply || (legacy
        ? t('Bản lưu này có dữ liệu và SQL. Chọn Phân tích lại để cập nhật phần nhận định.', 'This snapshot contains data and SQL. Reanalyze to generate insights.')
        : t('Đã tải dữ liệu. Phần nhận định AI hiện chưa khả dụng.', 'The data is available. AI insights are currently unavailable.'))}</p>
    </div>
    {metrics.length > 0 && <section>
      <h3 className="analytics-subtitle">{t('Chỉ số nổi bật', 'Key metrics')}</h3>
      <dl className="analytics-kpis">{metrics.map(([column, value]) => <div key={column}>
        <dt>{columnLabel(column, t)}</dt><dd>{formatCell(value, column, lang)}</dd>
      </div>)}</dl>
    </section>}
    {insight && <div className="analytics-insights">
      {insight.findings.length > 0 && <section><h3><BarChart3 size={17} />{t('Nhận định từ dữ liệu', 'Data findings')}</h3>
        <ul>{insight.findings.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
      {insight.recommendations.length > 0 && <section><h3><Lightbulb size={17} />{t('Đề xuất', 'Recommendations')}</h3>
        <ul>{insight.recommendations.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
    </div>}
    {insight && <p className="analytics-advisory"><Info size={15} />{t('Đối chiếu đề xuất của AI với dữ liệu trước khi ra quyết định.', 'Verify AI suggestions against the data before making a decision.')}</p>}
  </div>;
}

export function AnalyticsResult({ question, title, date, result, legacy, pinId, busy, canPin, tab, setTab, chart, setChart, onRerun, onPin, lang, t }: {
  question: string; title?: string; date: string; result: Result; legacy?: boolean; pinId?: string; busy: boolean; canPin: boolean;
  tab: ResultTab; setTab: (value: ResultTab) => void; chart?: AnalyticsChart; setChart: (value: AnalyticsChart) => void;
  onRerun: () => void; onPin: () => void; lang: AnalyticsLanguage; t: Translate;
}) {
  const raw = result.data;
  const [measure, setMeasure] = useState<string>();
  const rows = raw?.length === 1 && Object.keys(raw[0]).length === 1 && 'thong_bao' in raw[0] ? noRows : raw ?? noRows;
  const execution = result.execution;
  const tabs = [
    { id: 'analysis', label: t('Phân tích AI', 'AI analysis'), Icon: Sparkles },
    { id: 'data', label: t('Dữ liệu', 'Data'), Icon: Grid2X2 },
    { id: 'chart', label: t('Biểu đồ', 'Chart'), Icon: BarChart3 },
    { id: 'sql', label: 'SQL', Icon: Code2 },
  ] as const;
  return <>
    <div className="analytics-heading analytics-result-heading">
      <h2>{t('Kết quả phân tích', 'Analysis result')}</h2>
      <div className="analytics-actions">
        <button type="button" className={secondary} disabled={busy} onClick={onRerun}><RefreshCw size={15} />{t('Phân tích lại', 'Reanalyze')}</button>
        <button type="button" className={secondary} aria-pressed={!!pinId} disabled={busy || !canPin} onClick={onPin}>
          {pinId ? <Check size={15} /> : <Bookmark size={15} />}{pinId ? t('Đã ghim · Bỏ ghim', 'Pinned · Unpin') : t('Ghim Dashboard', 'Pin to dashboard')}
        </button>
        <button type="button" className={secondary} disabled={!rows.length || legacy} title={legacy ? t('Phân tích lại để xuất dữ liệu đã xác thực.', 'Reanalyze to export verified data.') : undefined} onClick={() => exportRows(rows, result.columns)}>
          <Download size={15} />{t('Xuất CSV', 'Export CSV')}
        </button>
      </div>
    </div>
    <h3 className="analytics-question">{title ?? question}</h3>
    {title && title !== question && <p className="text-sm app-text-muted">{question}</p>}
    <div className="analytics-result-meta">
      <span><CalendarDays size={14} />{timeLabel(date, lang)}</span>
      <span className="analytics-success"><Check size={13} />{legacy ? t('Bản đã lưu', 'Saved snapshot') : t('Truy vấn hoàn tất', 'Query complete')}</span>
      {execution && <span>{t('Thời gian', 'Duration')} {execution.duration_ms} ms</span>}
      <span>{rows.length.toLocaleString(lang)} {t('bản ghi', 'records')}</span>
    </div>
    <div className="analytics-tabs" role="tablist" aria-label={t('Kết quả phân tích', 'Analysis result')}>
      {tabs.map(({ id, label, Icon }, index) => <button key={id} type="button" id={'analytics-tab-' + id} role="tab" aria-selected={tab === id}
        aria-controls={'analytics-panel-' + id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
        onKeyDown={event => {
          const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length :
            event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : undefined;
          if (next === undefined) return;
          event.preventDefault(); setTab(tabs[next].id); document.getElementById('analytics-tab-' + tabs[next].id)?.focus();
        }}><Icon size={16} aria-hidden="true" />{label}</button>)}
    </div>
    {tabs.map(({ id }) => <div className="analytics-tabpanel" key={id} id={'analytics-panel-' + id} role="tabpanel" aria-labelledby={'analytics-tab-' + id} hidden={tab !== id}>
      {id === 'analysis' && <InsightsPanel result={result} rows={rows} lang={lang} t={t} legacy={legacy} />}
      {id === 'data' && <ResultTable rows={rows} columnOrder={result.columns} lang={lang} t={t} />}
      {id === 'chart' && tab === 'chart' && <ResultChart rows={rows} columnOrder={result.columns} measure={measure} setMeasure={setMeasure}
        summary={measure ? undefined : result.insights?.chart_summary} chart={chart} setChart={setChart} lang={lang} t={t} />}
      {id === 'sql' && <SqlPanel result={result} t={t} />}
    </div>)}
  </>;
}
