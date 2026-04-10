import { useState } from 'react';

type CodeInputProps = {
  isOpen: boolean;
  onClose: () => void;
  onSendCode: (code: string, language: string) => void;
};

export function CodeInput({ isOpen, onClose, onSendCode }: CodeInputProps) {
  const [language, setLanguage] = useState('typescript');
  const [code, setCode] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl rounded-xl bg-slate-900 p-4 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <input
            className="w-44 rounded bg-slate-800 px-3 py-2 text-sm"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Language"
          />
          <button className="rounded bg-slate-700 px-3 py-1 text-xs" onClick={onClose}>Close</button>
        </div>
        <textarea
          className="h-64 w-full rounded bg-slate-950 p-3 text-xs"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Paste code here..."
        />
        <div className="mt-3 flex justify-end">
          <button
            className="rounded bg-emerald-600 px-4 py-2 text-sm font-semibold"
            onClick={() => {
              onSendCode(code, language);
              setCode('');
              onClose();
            }}
          >
            Send Code
          </button>
        </div>
      </div>
    </div>
  );
}
