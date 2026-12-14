import { useEffect } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

// A small message that slides up at the bottom of the screen and hides itself
// after 2.5 seconds. The page owns the message; onClose clears it.
function Toast({ message, variant = "success", onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 2500);
    // Cleanup: if a new message arrives first, cancel the old timer.
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  const isSuccess = variant === "success";
  const Icon = isSuccess ? CircleCheck : CircleAlert;

  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] animate-toast-in">
      <div className="glass flex items-center gap-3 rounded-2xl py-2.5 pl-3 pr-2 text-sm font-medium">
        <span
          className={`flex size-8 items-center justify-center rounded-xl text-white ${
            isSuccess
              ? "bg-linear-to-b from-[#1f9d63] to-success shadow-[0_2px_0_#0e5535]"
              : "bg-linear-to-b from-[#d23f5a] to-[#b42a44] shadow-[0_2px_0_#8e1f35]"
          }`}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
        {message}
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-white/80 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

export default Toast;
