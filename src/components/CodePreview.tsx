type CodePreviewProps = {
  code: string | null;
  onClose: () => void;
};

export function CodePreview({ code, onClose }: CodePreviewProps) {
  if (!code) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl rounded-xl bg-slate-900 p-4 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Code Preview</h3>
          <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={onClose}>Close</button>
        </div>
        <pre className="max-h-[60vh] overflow-auto rounded bg-slate-950 p-4 text-xs">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
