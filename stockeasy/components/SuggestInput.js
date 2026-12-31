import { useState, useRef, useEffect, useMemo } from 'react';
import { matchScore } from '../lib/searchMatch';

/**
 * Text box with a type-ahead dropdown, in the same style as the product
 * search. Unlike the pickers, the box always holds plain text: choosing a
 * suggestion just fills it in, and anything you type is kept as-is — so a
 * brand-new customer needs no special handling.
 *
 * options: [{ label, sub?, tag? }]   suggestions, e.g. past customers
 */
export default function SuggestInput({ value, onChange, options, placeholder, tagLabel }) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const keyNav = useRef(false);

  useEffect(() => {
    function onDoc(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const q = String(value || '').trim();

  const shown = useMemo(() => {
    const list = !q
      ? options.map((o, idx) => ({ o, idx, s: 0 }))
      : options
          .map((o, idx) => ({ o, idx, s: matchScore(q, o.label) }))
          .filter(x => x.s !== null);
    return list
      .sort((a, b) => a.s - b.s || a.idx - b.idx)
      .map(x => x.o)
      .slice(0, 50);
  }, [options, q]);

  // Hide the list once the box holds exactly one suggestion's full name.
  const exact = shown.length === 1 && shown[0].label.toLowerCase() === q.toLowerCase();

  useEffect(() => { setHighlight(0); }, [q]);

  // Arrow-key navigation only; hover must not auto-scroll (it fights the mouse).
  useEffect(() => {
    if (!open || !listRef.current || !keyNav.current) return;
    keyNav.current = false;
    const list = listRef.current;
    const el = list.children[highlight];
    if (!el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
    }
  }, [highlight, open]);

  function choose(o) {
    onChange(o.label);
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      keyNav.current = true;
      setHighlight(h => Math.min(h + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      keyNav.current = true;
      setHighlight(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && open && shown[highlight] && !exact) {
      e.preventDefault();
      choose(shown[highlight]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="pp-wrap" ref={wrapRef}>
      <div className="pp-control">
        <input
          className="pp-input"
          value={value}
          placeholder={placeholder}
          onChange={e => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
        />
        {value && (
          <button
            type="button"
            className="pp-clear"
            title="Clear"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { onChange(''); setOpen(true); }}
          >×</button>
        )}
        <span className="pp-caret">⌄</span>
      </div>

      {open && shown.length > 0 && !exact && (
        <div className="pp-menu" ref={listRef} role="listbox">
          {shown.map((o, i) => (
            <div
              key={`${o.tag || ''}:${o.label}`}
              role="option"
              aria-selected={i === highlight}
              className={`pp-option${i === highlight ? ' is-active' : ''}`}
              onMouseEnter={() => setHighlight(i)}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }}
            >
              <div className="pp-option-main">
                <div className="pp-option-name">{o.label}</div>
                {o.sub && <div className="pp-option-sub">{o.sub}</div>}
              </div>
              {o.tag && <div className="pp-stock">{tagLabel ? tagLabel(o.tag) : o.tag}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
