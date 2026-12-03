import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowUpRight, FiSearch, FiX } from "react-icons/fi";
import { adminSearchPages, type AdminLabel } from "./adminNavigation";
import { matchesAdminSearch, searchAdminRecords, type AdminSearchResult, type SearchGroup } from "./adminSearch";

const groups: Record<SearchGroup, [string, string]> = {
  pages: ["Trang quản trị", "Admin pages"], events: ["Sự kiện", "Events"], users: ["Người dùng", "Users"],
  organizers: ["Ban tổ chức", "Organizers"], orders: ["Đơn hàng (90 ngày gần nhất)", "Orders (last 90 days)"],
  venues: ["Địa điểm", "Venues"], posts: ["Bài viết", "Posts"],
};

export function AdminGlobalSearch({ label }: { label: AdminLabel }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<{ query: string; results: AdminSearchResult[]; incomplete: boolean }>({ query: "", results: [], incomplete: false });
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useId();
  const titleId = useId();
  const navigate = useNavigate();
  const placeholder = label("Tìm kiếm sự kiện, người dùng, đơn hàng...", "Search events, users, orders...");
  const query = input.trim();
  const searchingRecords = query.length >= 2;
  const pending = searchingRecords && remote.query !== query;

  function show() {
    if (!dialog.current?.open) dialog.current?.showModal();
    setOpen(true);
  }

  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (!dialog.current?.open) dialog.current?.showModal();
      setOpen(true);
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!open || !searchingRecords) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchAdminRecords(query, controller.signal).then((response) => {
        if (!controller.signal.aborted) setRemote({ query, ...response });
      });
    }, 320);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, query, searchingRecords]);

  const pages: AdminSearchResult[] = adminSearchPages
    .filter(({ group, item }) => matchesAdminSearch(query, item.label, item.english, group.label, group.english))
    .map(({ group, item }) => ({ group: "pages", title: label(item.label, item.english), path: item.path, detail: label(group.label, group.english) }));
  const results = [...pages.slice(0, query ? 7 : 8), ...(searchingRecords && !pending ? remote.results : [])];
  const selected = Math.min(active, results.length - 1);

  function close() {
    dialog.current?.close();
    setOpen(false);
    setInput("");
    setActive(0);
    setRemote({ query: "", results: [], incomplete: false });
    trigger.current?.focus();
  }

  function select(result: AdminSearchResult) {
    close();
    navigate(result.path);
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      select(results[selected]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const index = (selected + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      setActive(index);
      document.getElementById(`${list}-${index}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }

  return <>
    <button ref={trigger} type="button" className="admin-shell-search-trigger" aria-haspopup="dialog" aria-label={placeholder} onClick={show}>
      <FiSearch aria-hidden="true" /><span>{placeholder}</span><kbd>Ctrl</kbd><kbd>K</kbd>
    </button>
    <dialog ref={dialog} className="admin-shell-search app-bg-card" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <h2 id={titleId} className="sr-only">{label("Tìm kiếm toàn hệ thống", "Global search")}</h2>
      <div className="admin-shell-search-input">
        <FiSearch aria-hidden="true" />
        <input role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={list}
          aria-activedescendant={selected >= 0 ? `${list}-${selected}` : undefined}
          type="text" value={input} maxLength={120} placeholder={placeholder} aria-label={placeholder}
          onChange={(event) => { setInput(event.target.value); setActive(0); }} onKeyDown={keyboard} />
        <button type="button" className="admin-shell-control" aria-label={label("Đóng tìm kiếm", "Close search")} onClick={close}><FiX /></button>
      </div>
      <div className="admin-shell-search-body">
        <div id={list} role="listbox" aria-label={label("Kết quả tìm kiếm", "Search results")}>
          {(Object.keys(groups) as SearchGroup[]).map((group) => {
            const items = results.filter((result) => result.group === group);
            return items.length > 0 && <div key={group} role="group" aria-label={label(...groups[group])}>
              <p aria-hidden="true">{label(...groups[group])}</p>
              {items.map((result) => {
                const index = results.indexOf(result);
                return <button key={result.path} id={`${list}-${index}`} type="button" role="option" tabIndex={-1}
                  aria-selected={index === selected} onClick={() => select(result)}>
                  <span><strong>{result.title}</strong>{result.detail && <small>{result.detail}</small>}</span><FiArrowUpRight aria-hidden="true" />
                </button>;
              })}
            </div>;
          })}
        </div>
        <p className="admin-shell-search-status" role="status">
          {pending ? label("Đang tìm kiếm…", "Searching…") : !results.length
            ? (remote.incomplete ? label("Một số nguồn tìm kiếm đang gặp lỗi.", "Some search sources are unavailable.")
              : label("Không tìm thấy kết quả.", "No results found."))
            : !searchingRecords ? label("Nhập ít nhất hai ký tự để tìm dữ liệu nghiệp vụ.", "Enter at least two characters to search records.")
              : remote.incomplete ? label("Một số nguồn tìm kiếm đang gặp lỗi.", "Some search sources are unavailable.") : ""}
        </p>
      </div>
    </dialog>
  </>;
}
