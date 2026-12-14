// A green spinner with a short message, used while a page waits for the backend.
function Loader({ label = "Loading...", fullPage = true }) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-4 ${fullPage ? "min-h-[50vh]" : "py-10"}`}
    >
      <span className="size-11 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export default Loader;
