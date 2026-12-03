import { useState, useRef, useEffect, useMemo } from 'react';
import { matchScore } from '../lib/searchMatch';

/**
 * Type-to-search product selector.
 *
 * A plain <select> is unusable past a few dozen products — you can't scan
 * a 368-item list, and the native type-ahead only matches from the start
 * of the name. This matches anywhere in the name or SKU, shows stock and
 * price inline, and supports keyboard navigation.
 */
export default function ProductPicker({
  products,
  value,
  productName,
  onPick,
  onCustom,
  placeholder = 'Search products…',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // False until the user edits. Until then the box shows the current name as
  // real text (so you can fix one letter instead of retyping it all) while
  // the list still offers every product.
  const [typing, setTyping] = useState(false);
  const commitOnLeave = useRef(null); // always points at the latest render's logic
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const selected = products.find(p => String(p.id) === String(value));

  // The quotation lines sit inside a horizontally scrolling table, which
  // clips anything that hangs below it — so only one result was visible
  // and the rest needed scrolling. Positioning the menu against the
  // window ('fixed') lets it escape that clipping, and it flips upward
  // when there isn't room underneath.
  const [menuStyle, setMenuStyle] = useState(null);

  useEffect(() => {
    if (!open) { setMenuStyle(null); return; }
    function place(e) {
      // Scrolling the result list itself must not re-position it — that
      // fed back into hover/scroll and made the whole row jitter.
      if (e && e.target && listRef.current && listRef.current.contains(e.target)) return;
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Always opens downward, like the client search.
      const below = window.innerHeight - r.bottom - 12;
      const next = {
        position: 'fixed',
        left: Math.round(r.left),
        width: Math.round(Math.max(r.width, 300)),
        right: 'auto',
        top: Math.round(r.bottom + 4),
        maxHeight: Math.round(Math.max(160, Math.min(340, below))),
      };
      // Same numbers → keep the old object, so no re-render happens.
      setMenuStyle(prev =>
        prev && prev.left === next.left && prev.top === next.top &&
        prev.width === next.width && prev.maxHeight === next.maxHeight ? prev : next);
    }
    place();
    window.addEventListener('resize', place);
    // Capture scrolls from any ancestor, not just the window.
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // Near the bottom of the screen there isn't room to open downward, so
  // bring the box up the page — ONCE, when it opens. (Doing this on every
  // keystroke made the page jump around while typing.)
  useEffect(() => {
    if (!open) return;
    const el = wrapRef.current;
    if (el && window.innerHeight - el.getBoundingClientRect().bottom < 300) {
      el.scrollIntoView({ block: 'center' });
    }
  }, [open]);

  // Close when clicking away, so the dropdown doesn't linger over the form.
  useEffect(() => {
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        if (commitOnLeave.current) commitOnLeave.current();
        setOpen(false);
        setQuery(''); setTyping(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Google-style word-start matching, best matches first.
    const list = !q
      ? products
      : products
          .map((p, idx) => ({ p, idx, s: matchScore(q, p.name, `${p.sku || ''} ${p.hsn_code || ''}`) }))
          .filter(x => x.s !== null)
          .sort((a, b) => a.s - b.s || String(a.p.name).localeCompare(String(b.p.name)) || a.idx - b.idx)
          .map(x => x.p);
    // Cap the rendered list — 368 DOM rows per line item, across several
    // lines, makes typing feel sluggish. Narrowing the query reveals the rest.
    return list.slice(0, 50);
  }, [products, query]);

  useEffect(() => { setHighlight(0); }, [query]);

  // Keep the highlighted row scrolled into view during keyboard nav.
  // Only for ARROW KEYS. Hovering also changes the highlight, and
  // auto-scrolling then fought the mouse wheel — the jitter you saw.
  const keyNav = useRef(false);
  useEffect(() => {
    if (!open || !listRef.current || !keyNav.current) return;
    keyNav.current = false;
    // Scroll only the list itself. scrollIntoView() also scrolls the page.
    const list = listRef.current;
    const el = list.children[highlight];
    if (!el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
    }
  }, [highlight, open]);

  const trimmed = query.trim();

  // Offer a free-text product whenever the typed name isn't already an
  // exact catalogue match — you often quote items you buy in to order,
  // which have no inventory record and shouldn't need one.
  const showCustom = trimmed.length > 0 &&
    !products.some(p => (p.name || '').toLowerCase() === trimmed.toLowerCase());

  // The custom entry sits at the end of the list for keyboard purposes.
  const optionCount = matches.length + (showCustom ? 1 : 0);
  const customIndex = matches.length;

  function choose(p) {
    onPick(p ? p.id : '');
    setOpen(false);
    setQuery(''); setTyping(false);
  }

  function chooseCustom() {
    if (!trimmed || !onCustom) return;
    onCustom(trimmed);
    setOpen(false);
    setQuery(''); setTyping(false);
  }

  // Clicking elsewhere with edited text keeps what was typed — an exact
  // catalogue name picks that product, anything else becomes a one-off
  // item. Previously this threw the edit away, so the name vanished.
  commitOnLeave.current = () => {
    if (!typing || !trimmed) return;
    const exact = products.find(p => (p.name || '').toLowerCase() === trimmed.toLowerCase());
    if (exact) onPick(exact.id);
    else if (onCustom) onCustom(trimmed);
  };

  function commitHighlight() {
    if (showCustom && highlight === customIndex) chooseCustom();
    else if (matches[highlight]) choose(matches[highlight]);
  }

  function onKeyDown(e) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      keyNav.current = true;
      setHighlight(h => Math.min(h + 1, optionCount - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      keyNav.current = true;
      setHighlight(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitHighlight();
    } else if (e.key === 'Tab') {
      // Tabbing away with text typed and nothing matched keeps what you
      // wrote, rather than silently discarding it.
      if (showCustom && matches.length === 0) chooseCustom();
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(''); setTyping(false);
    }
  }

  // Shown when closed: the chosen product, or the free-typed name if the
  // line was filled in without picking from inventory.
  const display = selected ? selected.name : (productName || '');

  return (
    <div className="pp-wrap" ref={wrapRef}>
      <div className="pp-control" onClick={() => { setOpen(true); inputRef.current?.focus(); }}>
        <input
          ref={inputRef}
          className="pp-input"
          value={typing ? query : display}
          placeholder={placeholder}
          onChange={e => { setQuery(e.target.value); setTyping(true); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
        />
        {(typing ? query : display) && (
          <button
            type="button"
            className="pp-clear"
            title="Clear"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              if (typing) { setQuery(''); inputRef.current?.focus(); }  // empty the box, keep it open
              else choose(null);                                       // clear the chosen item
            }}
          >×</button>
        )}
        <span className="pp-caret">⌄</span>
      </div>

      {open && (
        <div className="pp-menu" ref={listRef} role="listbox" style={menuStyle || undefined}>
          {matches.length === 0 && !showCustom ? (
            <div className="pp-empty">Type to search your inventory</div>
          ) : (
            matches.map((p, i) => {
              const stock = Number(p.qty);
              return (
                <div
                  key={p.id}
                  role="option"
                  aria-selected={i === highlight}
                  className={`pp-option${i === highlight ? ' is-active' : ''}`}
                  onMouseEnter={() => setHighlight(i)}
                  onMouseDown={(e) => { e.preventDefault(); choose(p); }}
                >
                  <div className="pp-option-main">
                    <div className="pp-option-name">{p.name}</div>
                    <div className="pp-option-sub">
                      {p.sku ? `${p.sku} · ` : ''}₹{Number(p.price).toFixed(2)} / {p.unit}
                    </div>
                  </div>
                  <div className={`pp-stock${stock === 0 ? ' is-out' : stock <= Number(p.threshold) ? ' is-low' : ''}`}>
                    {stock} {p.unit}
                  </div>
                </div>
              );
            })
          )}
          {showCustom && (
            <div
              role="option"
              aria-selected={highlight === customIndex}
              className={`pp-option pp-custom${highlight === customIndex ? ' is-active' : ''}`}
              onMouseEnter={() => setHighlight(customIndex)}
              onMouseDown={(e) => { e.preventDefault(); chooseCustom(); }}
            >
              <div className="pp-option-main">
                <div className="pp-option-name">
                  <span className="pp-custom-plus">+</span> Use “{trimmed}”
                </div>
                <div className="pp-option-sub">
                  One-off item — not added to inventory
                </div>
              </div>
            </div>
          )}

          {matches.length === 50 && (
            <div className="pp-more">Showing first 50 — keep typing to narrow</div>
          )}
        </div>
      )}
    </div>
  );
}
