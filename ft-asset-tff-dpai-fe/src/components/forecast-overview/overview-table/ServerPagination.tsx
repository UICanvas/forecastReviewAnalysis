import { useEffect, useRef, useState } from "react";
import { CaretLeft, CaretRight } from "@carbon/icons-react";
import "./ServerPagination.scss";
import { formatNumber } from "../../../Utilities/formatNumbers";

interface ServerPaginationProps {
  page: number;
  pageSize: number;
  pageSizes: number[];
  totalItems: number;
  onChange: (page: number, pageSize: number) => void;
}

// Max suggestions shown in the dropdown at once
const MAX_SUGGESTIONS = 8;

/**
 * Returns up to MAX_SUGGESTIONS page numbers that contain `query` as a substring.
 * Empty query → returns pages around current page as a quick starting list.
 */
function getSuggestions(
  query: string,
  totalPages: number,
  currentPage: number,
): number[] {
  if (!query.trim()) {
    // No query — show a window around the current page
    const lo = Math.max(1, currentPage - Math.floor(MAX_SUGGESTIONS / 2));
    const hi = Math.min(totalPages, lo + MAX_SUGGESTIONS - 1);
    const results: number[] = [];
    for (let p = lo; p <= hi; p++) results.push(p);
    return results;
  }

  const q = query.trim();
  const results: number[] = [];

  // Exact prefix match first (e.g. "50" → 50, 500, 501 … before 150, 250 …)
  for (let p = 1; p <= totalPages && results.length < MAX_SUGGESTIONS; p++) {
    if (String(p).startsWith(q)) results.push(p);
  }

  // Then fill with contains-match if not yet at MAX_SUGGESTIONS
  for (let p = 1; p <= totalPages && results.length < MAX_SUGGESTIONS; p++) {
    if (!String(p).startsWith(q) && String(p).includes(q)) results.push(p);
  }

  return results;
}

// ----- PageCombobox — the autocomplete page selector -----

interface PageComboboxProps {
  page: number;
  totalPages: number;
  pageSize: number;
  onChange: (page: number, pageSize: number) => void;
}

const PageCombobox = ({ page, totalPages, pageSize, onChange }: PageComboboxProps) => {
  const [inputVal, setInputVal] = useState(String(page));
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const suggestions = getSuggestions(inputVal, totalPages, page);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Keep input display in sync when page prop changes from outside
  useEffect(() => {
    setInputVal(String(page));
  }, [page]);

  // Close on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setInputVal(String(page)); // reset if user abandoned input
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [page]);

  // Scroll active item into view
  useEffect(() => {
    if (open && listRef.current) {
      const active = listRef.current.querySelector<HTMLLIElement>("[aria-selected='true']");
      active?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIdx, open]);

  const commit = (p: number) => {
    setOpen(false);
    setInputVal(String(p));
    onChange(p, pageSize);
    inputRef.current?.blur();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const numeric = e.target.value.replace(/\D/g, "");
    setInputVal(numeric);
    setActiveIdx(0);
    setOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
      if (!open) setOpen(true);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && suggestions[activeIdx] !== undefined) {
        commit(suggestions[activeIdx]);
      } else {
        // Commit raw typed number
        const parsed = parseInt(inputVal, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
          commit(parsed);
        } else {
          setInputVal(String(page));
          setOpen(false);
          inputRef.current?.blur();
        }
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setInputVal(String(page));
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const listboxId = "sp-page-listbox";

  return (
    <div
      ref={containerRef}
      className="sp-combobox"
      role="combobox"
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-owns={listboxId}
    >
      <input
        ref={inputRef}
        id="sp-page-input"
        className="sp-combobox__input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={inputVal}
        placeholder={String(page)}
        aria-label={`Page, of ${formatNumber(totalPages)} pages`}
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-activedescendant={
          open && suggestions[activeIdx] !== undefined
            ? `sp-page-opt-${suggestions[activeIdx]}`
            : undefined
        }
        onChange={handleInputChange}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />

      {open && suggestions.length > 0 && (
        <ul
          ref={listRef}
          id={listboxId}
          className="sp-combobox__list"
          role="listbox"
          aria-label="Page suggestions"
        >
          {suggestions.map((p, i) => (
            <li
              key={p}
              id={`sp-page-opt-${p}`}
              role="option"
              aria-selected={i === activeIdx}
              className={`sp-combobox__option${i === activeIdx ? " sp-combobox__option--active" : ""}`}
              onMouseDown={(e) => {
                // mousedown fires before input blur — prevent blur resetting value
                e.preventDefault();
                commit(p);
              }}
              onMouseEnter={() => setActiveIdx(i)}
            >
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// ----- ServerPagination -----

const ServerPagination = ({
  page,
  pageSize,
  pageSizes,
  totalItems,
  onChange,
}: ServerPaginationProps) => {
  const totalPages = Math.max(Math.ceil(totalItems / pageSize), 1);
  const rangeStart = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalItems);

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(1, Number(e.target.value));
  };

  return (
    <div className="server-pagination-scroll">
    <div className="server-pagination">
      {/* Left — items per page + range */}
      <div className="server-pagination__left">
        <label className="server-pagination__label" htmlFor="sp-page-size">
          Items per page:
        </label>
        <select
          id="sp-page-size"
          className="server-pagination__select"
          value={pageSize}
          onChange={handlePageSizeChange}
        >
          {pageSizes.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span className="server-pagination__range">
          {totalItems === 0
            ? "0 items"
            : `${formatNumber(rangeStart)}–${formatNumber(rangeEnd)} of ${formatNumber(totalItems)} items`}
        </span>
      </div>

      {/* Right — page combobox + label + arrows */}
      <div className="server-pagination__right">
        <PageCombobox
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onChange={onChange}
        />
        <span className="server-pagination__label">
          of {formatNumber(totalPages)} pages
        </span>

        <button
          className="server-pagination__btn"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onChange(page - 1, pageSize)}
        >
          <CaretLeft size={16} />
        </button>

        <button
          className="server-pagination__btn"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1, pageSize)}
        >
          <CaretRight size={16} />
        </button>
      </div>
    </div>
    </div>
  );
};

export default ServerPagination;
