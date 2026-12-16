import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { LoaderCircle, X } from 'lucide-react';

import { mediaUrl } from '../lib/api.js';
import { useDismiss } from '../hooks.js';

const AVATAR_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#4f46e5', '#c026d3'];

function colorFor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ user, size = 40, link = true, ring = false }) {
  const src = mediaUrl(user?.avatarUrl);
  const initial = (user?.name || user?.username || '?').trim().charAt(0).toUpperCase();
  const el = (
    <span
      className={`avatar${ring ? ' avatar-ring' : ''}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: src ? undefined : colorFor(user?.username) }}
    >
      {src ? <img src={src} alt="" loading="lazy" /> : initial}
    </span>
  );
  if (!link || !user) return el;
  return (
    <Link to={`/u/${user.username}`} className="avatar-link" aria-label={`${user.name}'s profile`}>
      {el}
    </Link>
  );
}

export function Spinner({ size = 24, label = 'Loading' }) {
  return (
    <span className="spinner" role="status" aria-label={label}>
      <LoaderCircle size={size} />
    </span>
  );
}

export function PageSpinner() {
  return (
    <div className="page-spinner">
      <Spinner size={32} />
    </div>
  );
}

/** Modal built on the native <dialog> element (focus trap, Escape, top layer for free). */
export function Modal({ title, onClose, children, footer, width = 500, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.open && dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      style={{ width: `min(${width}px, calc(100vw - 24px))` }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn filled" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </dialog>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose, busy }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      width={460}
      footer={
        <div className="row-end">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy} autoFocus>
            {busy ? <Spinner size={18} /> : confirmLabel}
          </button>
        </div>
      }
    >
      <p className="muted">{message}</p>
    </Modal>
  );
}

/** Small popover menu: <Menu trigger={(props) => <button {...props}/>} items={[...]}/> */
export function Menu({ trigger, items, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <div className="menu-wrap" ref={ref}>
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && (
        <div className={`menu menu-${align}`} role="menu">
          {visible.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu-item${item.danger ? ' danger' : ''}`}
              onClick={() => {
                close();
                item.onClick();
              }}
            >
              {item.icon && <span className="menu-icon">{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;

/** Plain text with clickable links; React escapes everything else. */
export function RichText({ text }) {
  if (!text) return null;
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow">
        {part}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export function EmptyState({ icon, title, children }) {
  return (
    <div className="card empty-state">
      {icon && <div className="empty-icon">{icon}</div>}
      <h3>{title}</h3>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

export function ErrorCard({ message, onRetry }) {
  return (
    <div className="card empty-state">
      <h3>Couldn&apos;t load this</h3>
      <p className="muted">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={() => onRetry()}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PostSkeleton() {
  return (
    <div className="card post skeleton" aria-hidden="true">
      <div className="post-head">
        <span className="sk sk-circle" />
        <div className="grow">
          <span className="sk sk-line" style={{ width: '40%' }} />
          <span className="sk sk-line" style={{ width: '20%' }} />
        </div>
      </div>
      <div className="post-text">
        <span className="sk sk-line" />
        <span className="sk sk-line" style={{ width: '75%' }} />
      </div>
    </div>
  );
}
