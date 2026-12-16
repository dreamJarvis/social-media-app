import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Check, Info, X } from 'lucide-react';

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (message, { type = 'info', duration = 4000 } = {}) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { id, message, type }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const api = useMemo(() => {
    const fn = (message, opts) => toast(message, opts);
    fn.success = (message) => toast(message, { type: 'success' });
    fn.error = (message) => toast(message, { type: 'error', duration: 6000 });
    return fn;
  }, [toast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <span className="toast-icon">{t.type === 'success' ? <Check size={16} /> : t.type === 'error' ? <X size={16} /> : <Info size={16} />}</span>
            <span className="toast-text">{t.message}</span>
            <button className="icon-btn sm" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
