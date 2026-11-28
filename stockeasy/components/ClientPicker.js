import { useState, useRef, useEffect, useMemo } from 'react';
import { matchScore, splitPrefix } from '../lib/searchMatch';

/**
 * Type-to-search client picker.
 *
 * Replaces the long native dropdown: you type, and the list narrows to
 * matching clients as you go (name, GST, phone, address, contact).
 * Saved clients come first; past customers from sales history follow.
 *
 * Props:
 *   clients       saved client records
 *   history       [{ name }] customers from outflow history
 *   selectedId    header.client_id
 *   selectedName  header.client_name (shown when the history entry is used)
 *   onPick(id)    id | '' | 'history:<name>' — same contract as the old <select>
 */
export default function ClientPicker({ clients, history, selectedId, selectedName, onPick }) {
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    function onDoc(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) { setOpen(false); setTyping(false); }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const q = query.trim().toLowerCase();

  const options = useMemo(() => {
    const saved = clients.map(c => ({
      id: String(c.id),
      name: c.name || '',
      sub: [c.gst_number && `GST ${c.gst_number}`, c.phone, (c.billing_address || '').split('\n')[0]]
        .filter(Boolean).join(' · '),
      // Extra details are searchable too, but only match at word starts and
      // rank below name matches (see lib/searchMatch.js).
      details: [c.contact_person, c.phone, c.email, c.gst_number].join(' '),
      group: 'Saved clients',
    }));
    const savedNames = new Set(saved.map(s => s.name.trim().toLowerCase()));
    const past = (history || [])
      .filter(p => p.name && !savedNames.has(p.name.trim().toLowerCase()))
      .map(p => ({
        id: `history:${p.name}`,
        name: p.name,
        sub: 'From sales history — name only',
        details: '',
        group: 'Past customers',
      }));
    const all = [...saved, ...past];
    if (!q) return all.slice(0, 60);

    // Keep matches only, best first; ties keep the saved-before-history
    // order and then alphabetical.
    return all
      .map((o, idx) => ({ o, idx, s: matchScore(q, o.name, o.details) }))
      .filter(x => x.s !== null)
      .sort((a, b) =>
        a.s - b.s ||
        (a.o.group === b.o.group ? 0 : a.o.group === 'Saved clients' ? -1 : 1) ||
        a.o.name.localeCompare(b.o.name) ||
        a.idx - b.idx)
      .map(x => x.o)
      .slice(0, 60);
  }, [clients, history, q]);

  useEffect(() => { setHighlight(0); }, [q]);
  const keyNav = useRef(false); // auto-scroll for arrow keys only, not hover
  useEffect(() => {
    if (!open || !listRef.current || !keyNav.current) return;
    keyNav.current = false;
    const el = listRef.current.querySelectorAll('[role=option]')[highlight];
    if (!el) return;
    // Scroll the list only — scrollIntoView() would also move the page.
    const list = listRef.current;
    const top = el.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + el.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + el.offsetHeight - list.clientHeight;
    }
  }, [highlight, open]);

  function choose(o) {
    onPick(o.id);
    setQuery('');
    setTyping(false);
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      keyNav.current = true;
      setHighlight(h => Math.min(h + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      keyNav.current = true;
      setHighlight(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (options[highlight]) choose(options[highlight]);
    } else if (e.key === 'Escape') {
      setOpen(false); setTyping(false);
    }
  }

  // Show what was picked until the user starts typing again.
  const shown = typing ? query : (selectedName || '');
  const hasSelection = !!(selectedId || selectedName);

  return (
    <div className="pp-wrap" ref={wrapRef}>
      <div className="pp-control">
        <input
          className="pp-input"
          placeholder="Type to search saved clients…"
          value={shown}
          onChange={e => { setQuery(e.target.value); setTyping(true); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
        />
        {hasSelection && !typing && (
          <button
            type="button"
            className="pp-clear"
            title="Clear — new / one-off client"
            onClick={() => { onPick(''); setQuery(''); setTyping(false); }}
          >×</button>
        )}
        <span className="pp-caret">⌕</span>
      </div>

      {open && (
        <div className="pp-menu" ref={listRef} role="listbox">
          {options.length === 0 ? (
            <div className="pp-empty">
              No client matches “{query}”. Type the name in “Client / Company Name” to use a new one.
            </div>
          ) : (
            options.map((o, i) => (
              <div key={o.id}>
                {(i === 0 || options[i - 1].group !== o.group) && (
                  <div className="pp-group">{o.group}</div>
                )}
                <div
                  role="option"
                  aria-selected={i === highlight}
                  className={`pp-option${i === highlight ? ' is-active' : ''}`}
                  onMouseEnter={() => setHighlight(i)}
                  onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                >
                  <div className="pp-option-main">
                    <div className="pp-option-name">
                      {(() => {
                        // Typed part in regular weight, the rest bold —
                        // like Google's suggestions.
                        const [typed, rest] = splitPrefix(o.name, query);
                        return typed
                          ? <><span style={{ fontWeight: 400 }}>{typed}</span>{rest}</>
                          : o.name;
                      })()}
                    </div>
                    {o.sub && <div className="pp-option-sub">{o.sub}</div>}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
