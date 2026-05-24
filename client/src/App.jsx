import { useState, useEffect, useLayoutEffect, useMemo, useRef, useId } from "react";
import homeBottomImage from "./assets/opulent-temple-crowd-fire.jpg";
import { AppAuthBar, useAuth } from "./auth.jsx";

const VIEW = {
  HOME: "HOME",
  EVENTS: "EVENTS",
  MANAGE_ARTISTS: "MANAGE_ARTISTS",
  MANAGE_VENUES: "MANAGE_VENUES",
  YEARLY_SUMMARY: "YEARLY_SUMMARY",
};

/** Display dates as mm-dd-yyyy using the local calendar date. */
function formatDateMmDdYyyy(value) {
  if (value == null || value === "") return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = String(d.getFullYear());
  return `${mm}-${dd}-${yyyy}`;
}

/** yyyy-mm-dd for `<input type="date">` from API / DB date strings. */
function toDateInputValue(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (m) return m[1];
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** Multi-select combobox styled and behaved similarly to react-select (chips, search, clear, animated menu). */
function VenueMultiSelectWidget({
  venues,
  selectedIds,
  onSelectedIdsChange,
  controlId,
  nounPlural = "venues",
}) {
  const reactId = useId();
  const listboxId = `${reactId}-venue-listbox`;
  const searchId = `${reactId}-venue-search`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const options = useMemo(
    () =>
      venues.map((v) => ({
        value: String(v.id),
        label: String(v?.name ?? "").trim(),
      })),
    [venues],
  );

  const filtered = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (!t) return options;
    return options.filter((o) => o.label.toLowerCase().includes(t));
  }, [options, query]);

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);

  const selectedOptions = useMemo(
    () => options.filter((o) => selectedSet.has(o.value)),
    [options, selectedSet],
  );

  useEffect(() => {
    if (!open) return;
    const onDocPointer = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocPointer);
    document.addEventListener("touchstart", onDocPointer, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDocPointer);
      document.removeEventListener("touchstart", onDocPointer);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlightedIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let rafId = 0;
    const t = window.setTimeout(() => {
      if (cancelled) return;
      rafId = requestAnimationFrame(() => {
        if (!cancelled) searchRef.current?.focus({ preventScroll: true });
      });
    }, 16);
    return () => {
      cancelled = true;
      clearTimeout(t);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  useEffect(() => {
    setHighlightedIndex((i) =>
      filtered.length === 0 ? 0 : Math.min(i, Math.max(0, filtered.length - 1)),
    );
  }, [filtered]);

  const toggleValue = (value) => {
    const v = String(value);
    if (selectedSet.has(v)) {
      onSelectedIdsChange(selectedIds.filter((x) => String(x) !== v));
    } else {
      onSelectedIdsChange([...selectedIds.map(String), v]);
    }
  };

  const clearAll = () => onSelectedIdsChange([]);

  const controlMouseDown = (e) => {
    if (e.target.closest(".venue-multiselect__chip-remove, .venue-multiselect__clear")) return;
    if (e.target.closest(".venue-multiselect__chip")) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setOpen((o) => !o);
  };

  return (
    <div
      ref={rootRef}
      className={`venue-multiselect${open ? " venue-multiselect--open" : ""}`}
    >
      <div
        id={controlId}
        className="venue-multiselect__control"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        tabIndex={open ? -1 : 0}
        onMouseDown={controlMouseDown}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            return;
          }
          if (!open) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(true);
            }
            return;
          }
          // Menu open: focus is often still here (mousedown default prevented). Route keys to the filter.
          if (e.key === "Tab") return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightedIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightedIndex((i) => Math.max(i - 1, 0));
            return;
          }
          if (e.key === "Enter") {
            if (filtered[highlightedIndex]) {
              e.preventDefault();
              toggleValue(filtered[highlightedIndex].value);
            }
            return;
          }
          if (e.key === "Backspace" || e.key === "Delete") {
            e.preventDefault();
            setQuery((q) => q.slice(0, -1));
            queueMicrotask(() => searchRef.current?.focus({ preventScroll: true }));
            return;
          }
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setQuery((q) => q + e.key);
            queueMicrotask(() => searchRef.current?.focus({ preventScroll: true }));
          }
        }}
      >
        <div className="venue-multiselect__value-wrap">
          {selectedOptions.length === 0 ? (
            <span className="venue-multiselect__placeholder">All {nounPlural}</span>
          ) : (
            selectedOptions.map((o) => (
              <span key={o.value} className="venue-multiselect__chip">
                <span className="venue-multiselect__chip-label">{o.label}</span>
                <button
                  type="button"
                  className="venue-multiselect__chip-remove"
                  aria-label={`Remove ${o.label}`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleValue(o.value);
                  }}
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>
        <div className="venue-multiselect__indicators">
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="venue-multiselect__clear"
              aria-label={`Clear all ${nounPlural}`}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                clearAll();
              }}
            >
              ×
            </button>
          )}
          <span className="venue-multiselect__chevron" aria-hidden>
            ▼
          </span>
        </div>
      </div>

      <div
        className={`venue-multiselect__menu${open ? " venue-multiselect__menu--open" : ""}`}
        role="presentation"
      >
        <label htmlFor={searchId} className="visually-hidden">
          Search {nounPlural}
        </label>
        <input
          id={searchId}
          ref={searchRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          role="searchbox"
          aria-autocomplete="list"
          className="venue-multiselect__search"
          placeholder={`Search ${nounPlural}…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightedIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightedIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && filtered[highlightedIndex]) {
              e.preventDefault();
              toggleValue(filtered[highlightedIndex].value);
            } else if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        />
        <ul
          id={listboxId}
          role="listbox"
          aria-multiselectable="true"
          className="venue-multiselect__list"
        >
          {filtered.length === 0 ? (
            <li className="venue-multiselect__empty" role="presentation">
              {venues.length === 0 ? `No ${nounPlural} yet` : "No matches"}
            </li>
          ) : (
            filtered.map((o, i) => {
              const sel = selectedSet.has(o.value);
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={sel}
                  className={`venue-multiselect__option${sel ? " venue-multiselect__option--selected" : ""}${i === highlightedIndex ? " venue-multiselect__option--focused" : ""}`}
                  onMouseEnter={() => setHighlightedIndex(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleValue(o.value)}
                >
                  <span className="venue-multiselect__check" aria-hidden>
                    {sel ? "✓" : ""}
                  </span>
                  {o.label}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

/** Single-select combobox: same styling and search/menu behavior as VenueMultiSelectWidget. */
function VenueSingleSelectWidget({
  venues,
  value,
  onChange,
  controlId,
  placeholder = "Select…",
  searchNounPlural = "items",
}) {
  const reactId = useId();
  const listboxId = `${reactId}-single-listbox`;
  const searchId = `${reactId}-single-search`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const options = useMemo(
    () =>
      venues.map((v) => ({
        value: String(v.id),
        label: String(v?.name ?? "").trim(),
      })),
    [venues],
  );

  const filtered = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (!t) return options;
    return options.filter((o) => o.label.toLowerCase().includes(t));
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === String(value)) ?? null,
    [options, value],
  );

  useEffect(() => {
    if (!open) return;
    const onDocPointer = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocPointer);
    document.addEventListener("touchstart", onDocPointer, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDocPointer);
      document.removeEventListener("touchstart", onDocPointer);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlightedIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let rafId = 0;
    const t = window.setTimeout(() => {
      if (cancelled) return;
      rafId = requestAnimationFrame(() => {
        if (!cancelled) searchRef.current?.focus({ preventScroll: true });
      });
    }, 16);
    return () => {
      cancelled = true;
      clearTimeout(t);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  useEffect(() => {
    setHighlightedIndex((i) =>
      filtered.length === 0 ? 0 : Math.min(i, Math.max(0, filtered.length - 1)),
    );
  }, [filtered]);

  const pick = (v) => {
    onChange(String(v));
    setOpen(false);
  };

  const clearSelection = () => onChange("");

  const controlMouseDown = (e) => {
    if (e.target.closest(".venue-multiselect__chip-remove, .venue-multiselect__clear")) return;
    if (e.target.closest(".venue-multiselect__chip")) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setOpen((o) => !o);
  };

  return (
    <div
      ref={rootRef}
      className={`venue-multiselect${open ? " venue-multiselect--open" : ""}`}
    >
      <div
        id={controlId}
        className="venue-multiselect__control"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        tabIndex={open ? -1 : 0}
        onMouseDown={controlMouseDown}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            return;
          }
          if (!open) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(true);
            }
            return;
          }
          if (e.key === "Tab") return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightedIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightedIndex((i) => Math.max(i - 1, 0));
            return;
          }
          if (e.key === "Enter") {
            if (filtered[highlightedIndex]) {
              e.preventDefault();
              pick(filtered[highlightedIndex].value);
            }
            return;
          }
          if (e.key === "Backspace" || e.key === "Delete") {
            e.preventDefault();
            setQuery((q) => q.slice(0, -1));
            queueMicrotask(() => searchRef.current?.focus({ preventScroll: true }));
            return;
          }
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setQuery((q) => q + e.key);
            queueMicrotask(() => searchRef.current?.focus({ preventScroll: true }));
          }
        }}
      >
        <div className="venue-multiselect__value-wrap">
          {!selectedOption ? (
            <span className="venue-multiselect__placeholder">{placeholder}</span>
          ) : (
            <span className="venue-multiselect__chip">
              <span className="venue-multiselect__chip-label">{selectedOption.label}</span>
              <button
                type="button"
                className="venue-multiselect__chip-remove"
                aria-label={`Remove ${selectedOption.label}`}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  clearSelection();
                }}
              >
                ×
              </button>
            </span>
          )}
        </div>
        <div className="venue-multiselect__indicators">
          {selectedOption && (
            <button
              type="button"
              className="venue-multiselect__clear"
              aria-label="Clear selection"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                clearSelection();
              }}
            >
              ×
            </button>
          )}
          <span className="venue-multiselect__chevron" aria-hidden>
            ▼
          </span>
        </div>
      </div>

      <div
        className={`venue-multiselect__menu${open ? " venue-multiselect__menu--open" : ""}`}
        role="presentation"
      >
        <label htmlFor={searchId} className="visually-hidden">
          Search {searchNounPlural}
        </label>
        <input
          id={searchId}
          ref={searchRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          role="searchbox"
          aria-autocomplete="list"
          className="venue-multiselect__search"
          placeholder={`Search ${searchNounPlural}…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightedIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightedIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && filtered[highlightedIndex]) {
              e.preventDefault();
              pick(filtered[highlightedIndex].value);
            } else if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        />
        <ul
          id={listboxId}
          role="listbox"
          aria-multiselectable="false"
          className="venue-multiselect__list"
        >
          {filtered.length === 0 ? (
            <li className="venue-multiselect__empty" role="presentation">
              {venues.length === 0 ? `No ${searchNounPlural} yet` : "No matches"}
            </li>
          ) : (
            filtered.map((o, i) => {
              const sel = String(value) === o.value;
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={sel}
                  className={`venue-multiselect__option${sel ? " venue-multiselect__option--selected" : ""}${i === highlightedIndex ? " venue-multiselect__option--focused" : ""}`}
                  onMouseEnter={() => setHighlightedIndex(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o.value)}
                >
                  <span className="venue-multiselect__check" aria-hidden>
                    {sel ? "✓" : ""}
                  </span>
                  {o.label}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

function newArtistSlotRow() {
  return { rowKey: crypto.randomUUID(), artistId: "" };
}

export default function App() {
  const [view, setView] = useState(VIEW.HOME);

  return (
    <main className="app-main">
      <header className="app-header">
        <div className="app-header-brand">
          <img
            className="app-header-logo"
            src="/opulent-temple-shiva.svg"
            alt=""
            width="52"
            height="60"
            decoding="async"
          />
          <h1>Event Management</h1>
        </div>
        <div className="app-header-toolbar">
          <nav className="app-nav">
            <button onClick={() => setView(VIEW.HOME)}>Home</button>
            <button onClick={() => setView(VIEW.EVENTS)}>Manage Events</button>
            <button onClick={() => setView(VIEW.MANAGE_ARTISTS)}>Manage Artists</button>
            <button onClick={() => setView(VIEW.MANAGE_VENUES)}>Manage Venues</button>
            <button onClick={() => setView(VIEW.YEARLY_SUMMARY)}>Yearly Summary</button>
          </nav>
          <AppAuthBar />
        </div>
      </header>

      {view === VIEW.HOME && <Home onNavigate={setView} />}
      {view === VIEW.EVENTS && <EventsList />}
      {view === VIEW.MANAGE_ARTISTS && <ManageArtists />}
      {view === VIEW.MANAGE_VENUES && <ManageVenues />}
      {view === VIEW.YEARLY_SUMMARY && <YearlySummary />}
    </main>
  );
}

function Home({ onNavigate }) {
  const tasks = [
    {
      id: VIEW.EVENTS,
      title: "Manage Events",
      description:
        "Browse and filter events, add new ones with Add Event, and open a row for full details.",
    },
    {
      id: VIEW.MANAGE_ARTISTS,
      title: "Manage Artists",
      description: "Add and browse artists for your events.",
    },
    {
      id: VIEW.MANAGE_VENUES,
      title: "Manage Venues",
      description: "Add and browse venues for your events.",
    },
    {
      id: VIEW.YEARLY_SUMMARY,
      title: "Yearly Summary",
      description: "Events, venues, and artists aggregated by calendar year.",
    },
  ];

  return (
    <section className="landing">
      <div className="landing-hero">
        <h2>Event Management</h2>
        <p>Organize events, venues, and artists in one place.</p>
      </div>
      <div className="landing-menu">
        <h3>What would you like to do?</h3>
        <div className="task-cards">
          {tasks.map((task) => (
            <button
              key={task.id}
              className="task-card"
              onClick={() => onNavigate(task.id)}
            >
              <span className="task-card-title">{task.title}</span>
              <span className="task-card-desc">{task.description}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="landing-bottom-image-wrap" aria-hidden>
        <img className="landing-bottom-image" src={homeBottomImage} alt="" loading="lazy" />
      </div>
    </section>
  );
}

function YearlySummary() {
  const [rows, setRows] = useState([]);
  const [venueTableCount, setVenueTableCount] = useState(0);
  const [artistTableCount, setArtistTableCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const columnTotals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          eventCount: acc.eventCount + (Number(r.eventCount) || 0),
          artistEntries: acc.artistEntries + (Number(r.artistEntries) || 0),
        }),
        { eventCount: 0, artistEntries: 0 },
      ),
    [rows],
  );

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch("/api/summary/yearly")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then((data) => {
        if (Array.isArray(data)) {
          setRows(data);
          setVenueTableCount(0);
          setArtistTableCount(0);
        } else {
          setRows(Array.isArray(data.rows) ? data.rows : []);
          setVenueTableCount(Number(data.venueTableCount) || 0);
          setArtistTableCount(Number(data.artistTableCount) || 0);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section>
      <h2>Yearly Summary</h2>
      <p className="yearly-summary-intro">
        Per-year counts from dated events. Events and DJ Slots are summed across the year rows; the
        totals for venues and artists are the number of rows in the venue and artist tables.
      </p>
      {loading && <p>Loading…</p>}
      {error && (
        <p className="ot-msg--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && (
        <div className="ot-table-scroll">
          <table className="ot-table ot-table--yearly-summary">
            <thead>
              <tr>
                <th className="ot-table__th">Year</th>
                <th className="ot-table__th">Events</th>
                <th className="ot-table__th">Venues</th>
                <th className="ot-table__th">DJ Slots</th>
                <th className="ot-table__th">Artists</th>
              </tr>
            </thead>
            <tbody>
              <tr className="ot-table__totals-row">
                <th scope="row" className="ot-table__td">
                  All years totals
                </th>
                <td className="ot-table__td">{columnTotals.eventCount}</td>
                <td className="ot-table__td">{venueTableCount}</td>
                <td className="ot-table__td">{columnTotals.artistEntries}</td>
                <td className="ot-table__td">{artistTableCount}</td>
              </tr>
              {rows.map((r) => (
                <tr key={r.year}>
                  <th scope="row" className="ot-table__td">
                    {r.year}
                  </th>
                  <td className="ot-table__td">{r.eventCount}</td>
                  <td className="ot-table__td">{r.uniqueVenues}</td>
                  <td className="ot-table__td">{r.artistEntries}</td>
                  <td className="ot-table__td">{r.uniqueArtists}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && !error && rows.length === 0 && (
        <p className="ot-events-empty-note">No events with dates found—totals are zero.</p>
      )}
    </section>
  );
}

function EventsList() {
  const { canMutate, authFetch } = useAuth();
  const [allEvents, setAllEvents] = useState([]);
  const [events, setEvents] = useState([]);
  const [venues, setVenues] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedVenueIds, setSelectedVenueIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchError, setSearchError] = useState(null);
  const [detailEventId, setDetailEventId] = useState(null);
  const [detailEvent, setDetailEvent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [detailDeleteError, setDetailDeleteError] = useState(null);
  const [eventDeleting, setEventDeleting] = useState(false);
  const detailDialogRef = useRef(null);
  const [addEventModalOpen, setAddEventModalOpen] = useState(false);
  const addEventDialogRef = useRef(null);
  const [editEventId, setEditEventId] = useState(null);
  const editEventDialogRef = useRef(null);
  const addEventFormId = "add-event-form";
  const editEventFormId = editEventId ? `edit-event-form-${String(editEventId)}` : "edit-event-form";

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/events").then((res) => {
        if (!res.ok) throw new Error("Failed to fetch events");
        return res.json();
      }),
      fetch("/api/venues").then((res) => {
        if (!res.ok) throw new Error("Failed to fetch venues");
        return res.json();
      }),
    ])
      .then(([eventsData, venuesData]) => {
        setAllEvents(eventsData);
        setEvents(eventsData);
        setVenues(venuesData);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const runSearch = () => {
    setSearchError(null);
    const params = new URLSearchParams();
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    if (selectedVenueIds.length > 0) {
      params.set("venue_ids", selectedVenueIds.map(String).join(","));
    }
    const qs = params.toString();
    const url = qs ? `/api/events?${qs}` : "/api/events";

    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then((data) => {
        setEvents(data);
        if (!qs) setAllEvents(data);
      })
      .catch((err) => {
        const message =
          err instanceof TypeError && String(err.message).includes("fetch")
            ? "Could not reach the API. Run the backend on port 3001 and open the app with Vite."
            : err instanceof Error
              ? err.message
              : "Search failed.";
        setSearchError(message);
      });
  };

  useEffect(() => {
    if (!detailEventId) return;
    const openDialog = () => {
      const d = detailDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [detailEventId]);

  useEffect(() => {
    if (!detailEventId) return;
    setDetailLoading(true);
    setDetailError(null);
    setDetailDeleteError(null);
    setDetailEvent(null);
    const url = `/api/events/${encodeURIComponent(String(detailEventId))}`;
    fetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then(setDetailEvent)
      .catch((err) => {
        const message =
          err instanceof TypeError && String(err.message).includes("fetch")
            ? "Could not reach the API. Run the backend on port 3001 and open the app with Vite (e.g. npm run dev from the repo root, or vite preview with the server running)."
            : err instanceof Error
              ? err.message
              : "Something went wrong loading this event.";
        setDetailError(message);
      })
      .finally(() => setDetailLoading(false));
  }, [detailEventId]);

  useEffect(() => {
    if (!addEventModalOpen) return;
    const openDialog = () => {
      const d = addEventDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [addEventModalOpen]);

  useEffect(() => {
    if (!editEventId) return;
    const openDialog = () => {
      const d = editEventDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [editEventId]);

  const closeEventDetailModal = () => {
    const d = detailDialogRef.current;
    if (d?.open) d.close();
    setDetailEventId(null);
    setDetailEvent(null);
    setDetailError(null);
    setDetailDeleteError(null);
    setEventDeleting(false);
    setDetailLoading(false);
  };

  const deleteEventFromModal = () => {
    if (!detailEventId || !detailEvent) return;
    const confirmName = detailEvent.title ?? "this event";
    if (!window.confirm(`Delete “${confirmName}”? This cannot be undone.`)) return;
    setEventDeleting(true);
    setDetailDeleteError(null);
    authFetch(`/api/events/${encodeURIComponent(String(detailEventId))}`, { method: "DELETE" })
      .then(async (res) => {
        if (res.status === 204) {
          closeEventDetailModal();
          runSearch();
          return;
        }
        const data = await res.json().catch(() => ({}));
        const base =
          typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
        const detail = typeof data.detail === "string" ? data.detail : "";
        throw new Error(detail ? `${base} (${detail})` : base);
      })
      .catch((err) => setDetailDeleteError(err.message))
      .finally(() => setEventDeleting(false));
  };

  const closeAddEventModal = () => {
    const d = addEventDialogRef.current;
    if (d?.open) d.close();
    setAddEventModalOpen(false);
  };

  const openAddEventModal = () => {
    setAddEventModalOpen(true);
  };

  const closeEditEventModal = () => {
    const d = editEventDialogRef.current;
    if (d?.open) d.close();
    setEditEventId(null);
  };

  const openEditEventModal = (eventId) => {
    closeEventDetailModal();
    setEditEventId(eventId);
  };

  if (loading) return <p>Loading events...</p>;
  if (error)
    return (
      <p className="ot-msg--error" role="alert">
        Error: {error}
      </p>
    );

  return (
    <section>
      <h2>Manage Events</h2>
      <div className="ot-filter-grid">
        <label>
          Start date
          <br />
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
          />
        </label>
        <label>
          End date
          <br />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
          />
        </label>
        <div className="venue-filter-select">
          <label htmlFor="events-venue-filter" className="venue-filter-select__label">
            Venues
          </label>
          <VenueMultiSelectWidget
            controlId="events-venue-filter"
            venues={venues}
            selectedIds={selectedVenueIds}
            onSelectedIdsChange={setSelectedVenueIds}
          />
        </div>
      </div>
      <div className="events-list-filter-actions">
        {canMutate ? (
          <button type="button" className="ot-btn" onClick={openAddEventModal}>
            Add Event
          </button>
        ) : null}
        <button
          type="button"
          className="ot-btn events-list-filter-actions__search"
          onClick={runSearch}
        >
          Search
        </button>
      </div>
      {searchError ? (
        <p className="ot-msg--error" role="alert">
          {searchError}
        </p>
      ) : null}
      <p className="ot-events-count" aria-live="polite">
        Showing {events.length} {events.length === 1 ? "row" : "rows"}
      </p>
      {events.length === 0 ? (
        <p className="ot-events-empty-note">
          {allEvents.length === 0 ? "No events yet." : "No events match your filters."}
        </p>
      ) : (
        <div className="ot-table-scroll">
          <table className="ot-table">
            <thead>
              <tr>
                <th className="ot-table__th ot-table__th--date">Date</th>
                <th className="ot-table__th">Event</th>
                <th className="ot-table__th">Venue</th>
                <th className="ot-table__th">Graphic</th>
                {canMutate ? (
                  <th className="ot-table__th ot-table__th--edit" scope="col">
                    Edit
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr
                  key={e.id}
                  className="ot-table__row"
                  onClick={() => setDetailEventId(e.id)}
                >
                  <td className="ot-table__td ot-table__td--date">{formatDateMmDdYyyy(e.event_date)}</td>
                  <td className="ot-table__td">
                    {e.facebook_url ? (
                      <a href={e.facebook_url} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>
                        {e.title}
                      </a>
                    ) : (
                      e.title
                    )}
                  </td>
                  <td className="ot-table__td">{e.venue_name || ""}</td>
                  <td className="ot-table__td">
                    {e.graphic_url ? (
                      <img
                        className="ot-table__graphic"
                        src={e.graphic_url}
                        alt={`${e.title} graphic`}
                        loading="lazy"
                        onError={(ev) => {
                          ev.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      ""
                    )}
                  </td>
                  {canMutate ? (
                    <td className="ot-table__td ot-table__td--edit" onClick={(ev) => ev.stopPropagation()}>
                      <button
                        type="button"
                        className="ot-btn ot-btn--kebab"
                        aria-label={`Edit event: ${e.title ?? "event"}`}
                        onMouseDown={(ev) => {
                          ev.preventDefault();
                          ev.stopPropagation();
                        }}
                        onClick={(ev) => {
                          ev.preventDefault();
                          ev.stopPropagation();
                          openEditEventModal(e.id);
                        }}
                      >
                        ⋯
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        ref={detailDialogRef}
        className="event-detail-dialog"
        aria-labelledby="event-detail-dialog-title"
        onClose={() => {
          setDetailEventId(null);
          setDetailEvent(null);
          setDetailError(null);
          setDetailDeleteError(null);
          setEventDeleting(false);
          setDetailLoading(false);
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeEventDetailModal();
        }}
      >
        <div
          className="event-detail-dialog-panel"
          onClick={(ev) => ev.stopPropagation()}
        >
          <h3 id="event-detail-dialog-title" className="event-detail-dialog-heading">
            {detailLoading || !detailEvent
              ? events.find((x) => String(x.id) === String(detailEventId))?.title ?? "Event details"
              : detailEvent.title}
          </h3>

          {detailLoading && <p className="event-detail-dialog-muted">Loading…</p>}
          {detailError && (
            <p className="ot-msg--error" role="alert">
              {detailError}
            </p>
          )}
          {detailDeleteError && (
            <p className="ot-msg--error" role="alert">
              {detailDeleteError}
            </p>
          )}

          {!detailLoading && !detailError && detailEvent && (
            <>
              <div className="event-detail-dialog-invite-row">
                <div className="event-detail-dialog-invite-info">
                  <dl className="event-detail-dialog-meta">
                    <div>
                      <dt>Date</dt>
                      <dd>{formatDateMmDdYyyy(detailEvent.event_date)}</dd>
                    </div>
                    {detailEvent.venue && (
                      <div>
                        <dt>Venue</dt>
                        <dd>{detailEvent.venue.name}</dd>
                      </div>
                    )}
                    {detailEvent.facebook_url && (
                      <div>
                        <dt>Link</dt>
                        <dd>
                          <a href={detailEvent.facebook_url} target="_blank" rel="noreferrer">
                            Facebook / event page
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
                {detailEvent.graphic_url ? (
                  <div className="event-detail-dialog-flyer">
                    <img
                      src={detailEvent.graphic_url}
                      alt=""
                      onError={(ev) => {
                        ev.currentTarget.style.display = "none";
                      }}
                    />
                  </div>
                ) : null}
              </div>

              <h4 className="event-detail-dialog-subheading">Artists</h4>
              {detailEvent.artists && detailEvent.artists.length > 0 ? (
                <div className="ot-table-scroll event-detail-dialog-table-wrap">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th ot-table__th--narrow">#</th>
                        <th className="ot-table__th">Artist</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailEvent.artists.map((a, idx) => (
                        <tr key={`${idx}-${a.id}`}>
                          <td className="ot-table__td ot-table__td--narrow">{idx + 1}</td>
                          <td className="ot-table__td">{a.name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="event-detail-dialog-muted">No artists linked to this event.</p>
              )}
            </>
          )}

          <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
            <div className="event-detail-dialog-footer-left">
              {canMutate && !detailLoading && !detailError && detailEvent && (
                <button
                  type="button"
                  className="ot-btn ot-btn--danger"
                  disabled={eventDeleting}
                  onClick={deleteEventFromModal}
                >
                  {eventDeleting ? "Deleting…" : "Delete event"}
                </button>
              )}
            </div>
            <div className="event-detail-dialog-footer-right">
              <button type="button" className="ot-btn" onClick={closeEventDetailModal}>
                Close
              </button>
            </div>
          </div>
        </div>
      </dialog>

      <dialog
        ref={addEventDialogRef}
        className="event-detail-dialog"
        aria-labelledby="add-event-modal-title"
        onClose={() => {
          setAddEventModalOpen(false);
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeAddEventModal();
        }}
      >
        <div
          className="event-detail-dialog-panel event-detail-dialog-panel--add-event"
          onClick={(ev) => ev.stopPropagation()}
        >
          {addEventModalOpen ? (
            <>
              <h3 id="add-event-modal-title" className="event-detail-dialog-heading">
                Add Event
              </h3>
              <AddEventForm
                formId={addEventFormId}
                onAfterSuccessfulSave={() => {
                  closeAddEventModal();
                  runSearch();
                }}
              />
              <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
                <div className="event-detail-dialog-footer-left">
                  <button type="submit" form={addEventFormId} className="ot-btn">
                    Save
                  </button>
                </div>
                <div className="event-detail-dialog-footer-right">
                  <button type="button" className="ot-btn" onClick={closeAddEventModal}>
                    Close
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </dialog>

      <dialog
        ref={editEventDialogRef}
        className="event-detail-dialog"
        aria-labelledby="edit-event-modal-title"
        onClose={() => {
          setEditEventId(null);
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeEditEventModal();
        }}
      >
        <div
          className="event-detail-dialog-panel event-detail-dialog-panel--add-event"
          onClick={(ev) => ev.stopPropagation()}
        >
          {editEventId ? (
            <>
              <h3 id="edit-event-modal-title" className="event-detail-dialog-heading">
                Edit Event
              </h3>
              <AddEventForm
                key={String(editEventId)}
                formId={editEventFormId}
                existingEventId={editEventId}
                onAfterSuccessfulSave={() => {
                  closeEditEventModal();
                  runSearch();
                }}
              />
              <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
                <div className="event-detail-dialog-footer-left">
                  <button type="submit" form={editEventFormId} className="ot-btn">
                    Save
                  </button>
                </div>
                <div className="event-detail-dialog-footer-right">
                  <button type="button" className="ot-btn" onClick={closeEditEventModal}>
                    Close
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </dialog>
    </section>
  );
}

function AddEventForm({ onAfterSuccessfulSave, existingEventId = null, formId = "add-event-form" }) {
  const { authFetch } = useAuth();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [venueId, setVenueId] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [flyerUrl, setFlyerUrl] = useState("");
  const [artistSlots, setArtistSlots] = useState(() => [newArtistSlotRow()]);
  const [venues, setVenues] = useState([]);
  const [artists, setArtists] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [initialLoading, setInitialLoading] = useState(() => Boolean(existingEventId));
  const [initialError, setInitialError] = useState(null);

  const venueControlId = existingEventId
    ? `edit-event-venue-${String(existingEventId)}`
    : "add-event-venue";
  const artistControlPrefix = existingEventId
    ? `edit-event-artist-${String(existingEventId)}`
    : "add-event-artist-slot";

  useEffect(() => {
    fetch("/api/venues")
      .then((res) => res.json())
      .then(setVenues)
      .catch(() => {});
    fetch("/api/artists")
      .then((res) => res.json())
      .then(setArtists)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!existingEventId) {
      setInitialLoading(false);
      setInitialError(null);
      return undefined;
    }

    let cancelled = false;
    setInitialLoading(true);
    setInitialError(null);

    fetch(`/api/events/${encodeURIComponent(String(existingEventId))}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then((ev) => {
        if (cancelled) return;
        setTitle(ev.title ?? "");
        setDate(toDateInputValue(ev.event_date));
        setVenueId(ev.venue?.id != null ? String(ev.venue.id) : "");
        setFacebookUrl(ev.facebook_url ?? "");
        setFlyerUrl(ev.graphic_url ?? "");
        const lineup = Array.isArray(ev.artists) ? ev.artists : [];
        const slots =
          lineup.length > 0
            ? lineup.map((a) => ({
                rowKey: crypto.randomUUID(),
                artistId: a?.id != null ? String(a.id) : "",
              }))
            : [newArtistSlotRow()];
        setArtistSlots(slots);
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof TypeError && String(err.message).includes("fetch")
            ? "Could not reach the API."
            : err instanceof Error
              ? err.message
              : "Failed to load event.";
        setInitialError(message);
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [existingEventId]);

  const setSlotArtistId = (index, artistId) => {
    setArtistSlots((prev) =>
      prev.map((row, i) => (i === index ? { ...row, artistId } : row)),
    );
  };

  const addArtistSlotRow = () => {
    setArtistSlots((prev) => [...prev, newArtistSlotRow()]);
  };

  const removeArtistSlotRow = (index) => {
    setArtistSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!title.trim() || !date || !venueId) {
      setError("Please enter a title, event date, and venue before saving.");
      return;
    }

    setSubmitting(true);

    const artist_ids = artistSlots
      .map((row) => (row.artistId ? String(row.artistId) : ""))
      .filter(Boolean);

    const isEdit = Boolean(existingEventId);
    const url = isEdit
      ? `/api/events/${encodeURIComponent(String(existingEventId))}`
      : "/api/events";

    authFetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        event_date: date,
        venue_id: venueId || null,
        facebook_url: facebookUrl.trim() || null,
        flyer_url: flyerUrl.trim() || null,
        artist_ids,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          let message = isEdit ? "Failed to update event" : "Failed to create event";
          try {
            const body = await res.json();
            if (typeof body?.error === "string" && body.error.trim()) message = body.error.trim();
            else if (typeof body?.detail === "string" && body.detail.trim()) message = body.detail.trim();
          } catch {
            /* ignore */
          }
          throw new Error(message);
        }
        return res.json();
      })
      .then(() => {
        setError(null);
        setSubmitting(false);
        if (isEdit) {
          if (typeof onAfterSuccessfulSave === "function") onAfterSuccessfulSave();
          return;
        }
        setTitle("");
        setDate("");
        setVenueId("");
        setFacebookUrl("");
        setFlyerUrl("");
        setArtistSlots([newArtistSlotRow()]);
        if (typeof onAfterSuccessfulSave === "function") {
          onAfterSuccessfulSave();
        } else {
          setSuccess("The event was saved successfully. The form has been cleared so you can add another.");
        }
      })
      .catch((err) => {
        setSuccess(null);
        setError(err.message || "Something went wrong while saving.");
        setSubmitting(false);
      });
  };

  const showForm = !existingEventId || (!initialLoading && !initialError);

  return (
    <>
      {existingEventId && initialLoading ? (
        <p className="event-detail-dialog-muted add-event-feedback">Loading event…</p>
      ) : null}
      {existingEventId && initialError ? (
        <p className="ot-msg--error add-event-feedback" role="alert">
          {initialError}
        </p>
      ) : null}
      {success && (
        <p className="ot-msg--success add-event-feedback" role="status" aria-live="polite">
          {success}
        </p>
      )}
      {error && (
        <p className="ot-msg--error add-event-feedback" role="alert">
          {error}
        </p>
      )}
      {showForm ? (
      <form id={formId} noValidate onSubmit={handleSubmit} className="add-event-form-layout">
        <div className="add-event-form-main ot-form-grid">
          <label>
            Title
            <br />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-required="true"
            />
          </label>
          <label>
            Event date
            <br />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-required="true"
            />
          </label>
          <div className="venue-filter-select">
            <label htmlFor={venueControlId} className="venue-filter-select__label">
              Venue
            </label>
            <VenueSingleSelectWidget
              controlId={venueControlId}
              venues={venues}
              value={venueId}
              onChange={setVenueId}
              placeholder="Select a venue…"
              searchNounPlural="venues"
            />
          </div>
          <label>
            Facebook URL
            <br />
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://…"
              autoComplete="off"
            />
          </label>
          <label>
            Flyer URL
            <br />
            <input
              type="url"
              value={flyerUrl}
              onChange={(e) => setFlyerUrl(e.target.value)}
              placeholder="https://…"
              autoComplete="off"
            />
          </label>
        </div>
        <div className="add-event-artists-panel">
          <fieldset>
            <legend>Performing artists</legend>
            {artists.length === 0 ? (
              <p>No artists yet. Add some in “Manage Artists”.</p>
            ) : (
              <>
                <p className="add-event-artists-hint">
                  Add a row for each performance slot. Order is saved with the event; the same
                  artist can appear in more than one slot if needed.
                </p>
                <div className="ot-table-scroll add-event-artists-table-wrap">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th ot-table__th--narrow" scope="col">
                          #
                        </th>
                        <th className="ot-table__th" scope="col">
                          Artist
                        </th>
                        <th className="ot-table__th ot-table__th--narrow" scope="col">
                          <span className="visually-hidden">Remove slot</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {artistSlots.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="ot-table__td">
                            No slots yet. Use “Add row” to assign artists.
                          </td>
                        </tr>
                      ) : (
                        artistSlots.map((slot, index) => (
                          <tr key={slot.rowKey} className="ot-table__row">
                            <td className="ot-table__td ot-table__td--narrow">{index + 1}</td>
                            <td className="ot-table__td add-event-artist-select-cell">
                              <VenueSingleSelectWidget
                                controlId={`${artistControlPrefix}-${slot.rowKey}`}
                                venues={artists}
                                value={slot.artistId}
                                onChange={(id) => setSlotArtistId(index, id)}
                                placeholder="Select artist…"
                                searchNounPlural="artists"
                              />
                            </td>
                            <td className="ot-table__td ot-table__td--narrow">
                              <button
                                type="button"
                                className="ot-btn"
                                onClick={() => removeArtistSlotRow(index)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <button
                  type="button"
                  className="ot-btn add-event-artists-add-row"
                  onClick={addArtistSlotRow}
                >
                  Add row
                </button>
              </>
            )}
          </fieldset>
        </div>
      </form>
      ) : null}
    </>
  );
}

function ManageArtists() {
  const { canMutate, authFetch } = useAuth();
  const [allArtists, setAllArtists] = useState([]);
  const [displayedArtists, setDisplayedArtists] = useState([]);
  const [filterArtistIds, setFilterArtistIds] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedArtistId, setSelectedArtistId] = useState(null);
  const [artistEventsPayload, setArtistEventsPayload] = useState(null);
  const [artistEventsLoading, setArtistEventsLoading] = useState(false);
  const [artistEventsError, setArtistEventsError] = useState(null);
  const [artistDeleting, setArtistDeleting] = useState(false);
  const artistEventsDialogRef = useRef(null);

  const load = () => {
    setLoading(true);
    fetch("/api/artists")
      .then((res) => res.json())
      .then((data) => {
        setAllArtists(data);
        setDisplayedArtists(data);
        setFilterArtistIds([]);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const runArtistFilter = () => {
    const filtered = allArtists.filter((a) => {
      if (filterArtistIds.length === 0) return true;
      const wanted = new Set(filterArtistIds.map(String));
      return wanted.has(String(a.id));
    });
    setDisplayedArtists(filtered);
  };

  useEffect(() => {
    if (!selectedArtistId) return;
    const openDialog = () => {
      const d = artistEventsDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [selectedArtistId]);

  useEffect(() => {
    if (!selectedArtistId) return;
    setArtistEventsLoading(true);
    setArtistEventsError(null);
    setArtistEventsPayload(null);
    const url = `/api/artists/${encodeURIComponent(String(selectedArtistId))}/events`;
    fetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then(setArtistEventsPayload)
      .catch((err) => setArtistEventsError(err.message))
      .finally(() => setArtistEventsLoading(false));
  }, [selectedArtistId]);

  const closeArtistEventsModal = () => {
    const d = artistEventsDialogRef.current;
    if (d?.open) d.close();
    setSelectedArtistId(null);
    setArtistEventsPayload(null);
    setArtistEventsError(null);
    setArtistEventsLoading(false);
    setArtistDeleting(false);
  };

  const deleteArtistFromModal = () => {
    if (!selectedArtistId || !artistEventsPayload || artistEventsPayload.events.length > 0) {
      return;
    }
    const confirmName =
      artistEventsPayload?.artist?.name ??
      allArtists.find((a) => String(a.id) === String(selectedArtistId))?.name ??
      "this artist";
    if (!window.confirm(`Delete “${confirmName}”? This cannot be undone.`)) return;
    setArtistDeleting(true);
    setArtistEventsError(null);
    authFetch(`/api/artists/${encodeURIComponent(String(selectedArtistId))}`, {
      method: "DELETE",
    })
      .then(async (res) => {
        if (res.status === 204) {
          closeArtistEventsModal();
          load();
          return;
        }
        const data = await res.json().catch(() => ({}));
        const base =
          typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
        const detail = typeof data.detail === "string" ? data.detail : "";
        throw new Error(detail ? `${base} (${detail})` : base);
      })
      .catch((err) => setArtistEventsError(err.message))
      .finally(() => setArtistDeleting(false));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    authFetch("/api/artists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to create artist");
        return res.json();
      })
      .then(() => {
        setName("");
        load();
      })
      .catch((err) => setError(err.message));
  };

  const modalTitleName =
    artistEventsPayload?.artist?.name ??
    allArtists.find((a) => String(a.id) === String(selectedArtistId))?.name ??
    "Artist";

  return (
    <section>
      <h2>Manage Artists</h2>
      <div className="manage-artists-layout">
        <div className="manage-artists-left">
          <div className="ot-filter-grid">
            <div className="venue-filter-select">
              <label htmlFor="manage-artists-filter" className="venue-filter-select__label">
                Artists
              </label>
              <VenueMultiSelectWidget
                controlId="manage-artists-filter"
                venues={allArtists}
                selectedIds={filterArtistIds}
                onSelectedIdsChange={setFilterArtistIds}
                nounPlural="artists"
              />
            </div>
            <button type="button" className="ot-btn" onClick={runArtistFilter}>
              Search
            </button>
          </div>
          {loading ? (
            <p>Loading artists...</p>
          ) : allArtists.length === 0 ? (
            <p className="ot-events-empty-note">No artists yet. Add one on the right.</p>
          ) : (
            <>
              <p className="ot-events-count" aria-live="polite">
                Showing {displayedArtists.length}{" "}
                {displayedArtists.length === 1 ? "row" : "rows"}
              </p>
              {displayedArtists.length === 0 ? (
                <p className="ot-events-empty-note">No artists match your filters.</p>
              ) : (
                <div className="ot-table-scroll">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th">Artist</th>
                        <th className="ot-table__th ot-table__th--narrow">Events</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedArtists.map((a) => (
                        <tr
                          key={a.id}
                          className="ot-table__row"
                          onClick={() => setSelectedArtistId(a.id)}
                        >
                          <td className="ot-table__td">{a.name}</td>
                          <td className="ot-table__td ot-table__td--narrow">
                            {Number(a.event_count) || 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
        <div className="manage-artists-right">
          {canMutate ? (
            <form className="manage-artists-add-form" onSubmit={handleSubmit}>
              <label>
                New artist name
                <br />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="ot-btn">
                Add Artist
              </button>
            </form>
          ) : (
            <p className="app-auth__hint">Sign in to add artists.</p>
          )}
        </div>
      </div>
      {error && (
        <p className="ot-msg--error" role="alert">
          Error: {error}
        </p>
      )}

      <dialog
        ref={artistEventsDialogRef}
        className="event-detail-dialog"
        aria-labelledby="artist-events-dialog-title"
        onClose={() => {
          setSelectedArtistId(null);
          setArtistEventsPayload(null);
          setArtistEventsError(null);
          setArtistEventsLoading(false);
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeArtistEventsModal();
        }}
      >
        <div
          className="event-detail-dialog-panel"
          onClick={(ev) => ev.stopPropagation()}
        >
          <h3 id="artist-events-dialog-title" className="event-detail-dialog-heading">
            {modalTitleName}
          </h3>

          {artistEventsLoading && <p className="event-detail-dialog-muted">Loading…</p>}
          {artistEventsError && (
            <p className="ot-msg--error" role="alert">
              {artistEventsError}
            </p>
          )}

          {!artistEventsLoading && !artistEventsError && artistEventsPayload && (
            <>
              <p className="ot-events-count" aria-live="polite">
                Performed at{" "}
                <strong>{artistEventsPayload.eventCount}</strong>{" "}
                {artistEventsPayload.eventCount === 1 ? "event" : "events"}
              </p>
              {artistEventsPayload.events.length === 0 ? (
                <p className="event-detail-dialog-muted">No events linked to this artist yet.</p>
              ) : (
                <div className="ot-table-scroll event-detail-dialog-table-wrap">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th ot-table__th--date">Date</th>
                        <th className="ot-table__th">Event</th>
                        <th className="ot-table__th">Venue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {artistEventsPayload.events.map((evRow) => (
                        <tr key={evRow.id}>
                          <td className="ot-table__td ot-table__td--date">
                            {formatDateMmDdYyyy(evRow.event_date)}
                          </td>
                          <td className="ot-table__td">{evRow.title}</td>
                          <td className="ot-table__td">{evRow.venue_name || ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
            <div className="event-detail-dialog-footer-left">
              {canMutate &&
                !artistEventsLoading &&
                !artistEventsError &&
                artistEventsPayload &&
                artistEventsPayload.events.length === 0 && (
                  <button
                    type="button"
                    className="ot-btn ot-btn--danger"
                    disabled={artistDeleting}
                    onClick={deleteArtistFromModal}
                  >
                    {artistDeleting ? "Deleting…" : "Delete artist"}
                  </button>
                )}
            </div>
            <div className="event-detail-dialog-footer-right">
              <button type="button" className="ot-btn" onClick={closeArtistEventsModal}>
                Close
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </section>
  );
}

function ManageVenues() {
  const { canMutate, authFetch } = useAuth();
  const [allVenues, setAllVenues] = useState([]);
  const [displayedVenues, setDisplayedVenues] = useState([]);
  const [filterVenueIds, setFilterVenueIds] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedVenueId, setSelectedVenueId] = useState(null);
  const [venueEventsPayload, setVenueEventsPayload] = useState(null);
  const [venueEventsLoading, setVenueEventsLoading] = useState(false);
  const [venueEventsError, setVenueEventsError] = useState(null);
  const [venueDeleting, setVenueDeleting] = useState(false);
  const venueEventsDialogRef = useRef(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetch("/api/venues")
      .then(async (res) => {
        const text = await res.text();
        let parsed = null;
        if (text.trim() !== "") {
          try {
            parsed = JSON.parse(text);
          } catch {
            throw new Error("Invalid response from server (could not parse JSON).");
          }
        }
        if (!res.ok) {
          const msg =
            parsed && typeof parsed.error === "string"
              ? parsed.error
              : `Request failed (${res.status})`;
          throw new Error(msg);
        }
        if (parsed !== null && !Array.isArray(parsed)) {
          throw new Error("Invalid response from server (expected a JSON array).");
        }
        return parsed ?? [];
      })
      .then((data) => {
        setAllVenues(data);
        setDisplayedVenues(data);
        setFilterVenueIds([]);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const runVenueFilter = () => {
    setError(null);
    const filtered = allVenues.filter((v) => {
      if (filterVenueIds.length === 0) return true;
      const wanted = new Set(filterVenueIds.map(String));
      return wanted.has(String(v.id));
    });
    setDisplayedVenues(filtered);
  };

  useEffect(() => {
    if (!selectedVenueId) return;
    const openDialog = () => {
      const d = venueEventsDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [selectedVenueId]);

  useEffect(() => {
    if (!selectedVenueId) return;
    setVenueEventsLoading(true);
    setVenueEventsError(null);
    setVenueEventsPayload(null);
    const url = `/api/venues/${encodeURIComponent(String(selectedVenueId))}/events`;
    fetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const base =
            typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
          const detail = typeof data.detail === "string" ? data.detail : "";
          throw new Error(detail ? `${base} (${detail})` : base);
        }
        return data;
      })
      .then(setVenueEventsPayload)
      .catch((err) => setVenueEventsError(err.message))
      .finally(() => setVenueEventsLoading(false));
  }, [selectedVenueId]);

  const closeVenueEventsModal = () => {
    const d = venueEventsDialogRef.current;
    if (d?.open) d.close();
    setSelectedVenueId(null);
    setVenueEventsPayload(null);
    setVenueEventsError(null);
    setVenueEventsLoading(false);
    setVenueDeleting(false);
  };

  const deleteVenueFromModal = () => {
    if (!selectedVenueId || !venueEventsPayload || venueEventsPayload.events.length > 0) {
      return;
    }
    const confirmName =
      venueEventsPayload?.venue?.name ??
      allVenues.find((v) => String(v.id) === String(selectedVenueId))?.name ??
      "this venue";
    if (!window.confirm(`Delete “${confirmName}”? This cannot be undone.`)) return;
    setVenueDeleting(true);
    setVenueEventsError(null);
    authFetch(`/api/venues/${encodeURIComponent(String(selectedVenueId))}`, {
      method: "DELETE",
    })
      .then(async (res) => {
        if (res.status === 204) {
          closeVenueEventsModal();
          load();
          return;
        }
        const data = await res.json().catch(() => ({}));
        const base =
          typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
        const detail = typeof data.detail === "string" ? data.detail : "";
        throw new Error(detail ? `${base} (${detail})` : base);
      })
      .catch((err) => setVenueEventsError(err.message))
      .finally(() => setVenueDeleting(false));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    authFetch("/api/venues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const msg =
            data && typeof data.error === "string" ? data.error : "Failed to create venue";
          throw new Error(msg);
        }
      })
      .then(() => {
        setName("");
        load();
      })
      .catch((err) => setError(err.message));
  };

  const modalTitleName =
    venueEventsPayload?.venue?.name ??
    allVenues.find((v) => String(v.id) === String(selectedVenueId))?.name ??
    "Venue";

  return (
    <section>
      <h2>Manage Venues</h2>
      <div className="manage-artists-layout">
        <div className="manage-artists-left">
          <div className="ot-filter-grid">
            <div className="venue-filter-select">
              <label htmlFor="manage-venues-filter" className="venue-filter-select__label">
                Venues
              </label>
              <VenueMultiSelectWidget
                controlId="manage-venues-filter"
                venues={allVenues}
                selectedIds={filterVenueIds}
                onSelectedIdsChange={setFilterVenueIds}
                nounPlural="venues"
              />
            </div>
            <button type="button" className="ot-btn" onClick={runVenueFilter}>
              Search
            </button>
          </div>
          {loading ? (
            <p>Loading venues...</p>
          ) : allVenues.length === 0 ? (
            <p className="ot-events-empty-note">No venues yet. Add one on the right.</p>
          ) : (
            <>
              <p className="ot-events-count" aria-live="polite">
                Showing {displayedVenues.length}{" "}
                {displayedVenues.length === 1 ? "row" : "rows"}
              </p>
              {displayedVenues.length === 0 ? (
                <p className="ot-events-empty-note">No venues match your filters.</p>
              ) : (
                <div className="ot-table-scroll">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th">Venue</th>
                        <th className="ot-table__th ot-table__th--narrow">Events</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedVenues.map((v) => (
                        <tr
                          key={v.id}
                          className="ot-table__row"
                          onClick={() => setSelectedVenueId(v.id)}
                        >
                          <td className="ot-table__td">{v.name}</td>
                          <td className="ot-table__td ot-table__td--narrow">
                            {Number(v.event_count) || 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
        <div className="manage-artists-right">
          {canMutate ? (
            <form className="manage-artists-add-form" onSubmit={handleSubmit}>
              <label>
                New venue name
                <br />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="ot-btn">
                Add Venue
              </button>
            </form>
          ) : (
            <p className="app-auth__hint">Sign in to add venues.</p>
          )}
        </div>
      </div>
      {error && (
        <p className="ot-msg--error" role="alert">
          Error: {error}
        </p>
      )}

      <dialog
        ref={venueEventsDialogRef}
        className="event-detail-dialog"
        aria-labelledby="venue-events-dialog-title"
        onClose={() => {
          setSelectedVenueId(null);
          setVenueEventsPayload(null);
          setVenueEventsError(null);
          setVenueEventsLoading(false);
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeVenueEventsModal();
        }}
      >
        <div
          className="event-detail-dialog-panel"
          onClick={(ev) => ev.stopPropagation()}
        >
          <h3 id="venue-events-dialog-title" className="event-detail-dialog-heading">
            {modalTitleName}
          </h3>

          {venueEventsLoading && <p className="event-detail-dialog-muted">Loading…</p>}
          {venueEventsError && (
            <p className="ot-msg--error" role="alert">
              {venueEventsError}
            </p>
          )}

          {!venueEventsLoading && !venueEventsError && venueEventsPayload && (
            <>
              <p className="ot-events-count" aria-live="polite">
                Hosted{" "}
                <strong>{venueEventsPayload.eventCount}</strong>{" "}
                {venueEventsPayload.eventCount === 1 ? "event" : "events"}
              </p>
              {venueEventsPayload.events.length === 0 ? (
                <p className="event-detail-dialog-muted">No events at this venue yet.</p>
              ) : (
                <div className="ot-table-scroll event-detail-dialog-table-wrap">
                  <table className="ot-table">
                    <thead>
                      <tr>
                        <th className="ot-table__th ot-table__th--date">Date</th>
                        <th className="ot-table__th">Event</th>
                      </tr>
                    </thead>
                    <tbody>
                      {venueEventsPayload.events.map((evRow) => (
                        <tr key={evRow.id}>
                          <td className="ot-table__td ot-table__td--date">
                            {formatDateMmDdYyyy(evRow.event_date)}
                          </td>
                          <td className="ot-table__td">{evRow.title}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
            <div className="event-detail-dialog-footer-left">
              {canMutate &&
                !venueEventsLoading &&
                !venueEventsError &&
                venueEventsPayload &&
                venueEventsPayload.events.length === 0 && (
                  <button
                    type="button"
                    className="ot-btn ot-btn--danger"
                    disabled={venueDeleting}
                    onClick={deleteVenueFromModal}
                  >
                    {venueDeleting ? "Deleting…" : "Delete venue"}
                  </button>
                )}
            </div>
            <div className="event-detail-dialog-footer-right">
              <button type="button" className="ot-btn" onClick={closeVenueEventsModal}>
                Close
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </section>
  );
}
