import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  const Icon =
    toast.type === "error"
      ? AlertTriangle
      : toast.type === "success"
        ? CheckCircle2
        : Info;
  return (
    <div className={`toast toast-${toast.type || "info"}`} role="status">
      <Icon size={16} />
      <span>{toast.message}</span>
      <button className="icon-btn" onClick={onDismiss} aria-label="Dismiss">
        <X size={14} />
      </button>
    </div>
  );
}
