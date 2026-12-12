import { useEffect, useState } from 'react';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function ManifestoSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);
  const manifesto = useDayPulseStore((s) => s.manifesto);
  const saveManifesto = useDayPulseStore((s) => s.saveManifesto);

  const open = sheet.type === 'manifesto';
  const [text, setText] = useState(manifesto);

  useEffect(() => {
    if (open) setText(manifesto);
  }, [open, manifesto]);

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      title="Personal Standard"
      subtitle="Keep it honest, grounded, and practical."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveManifesto(text);
        }}
        className="space-y-3"
      >
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl bg-[#09090b] border border-[#222228] text-[16px] sm:text-xs text-white leading-relaxed"
        />
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
        >
          Save Standard
        </button>
      </form>
    </BottomSheet>
  );
}
