import { useDayPulseStore } from '../../store/useDayPulseStore';
import { BottomSheet } from '../ui/BottomSheet';

export function ConfirmSheet() {
  const sheet = useDayPulseStore((s) => s.sheet);
  const closeSheet = useDayPulseStore((s) => s.closeSheet);

  const open = sheet.type === 'confirm';
  if (!open) return null;

  return (
    <BottomSheet open={open} onClose={closeSheet} title={sheet.title} maxWidthClass="sm:max-w-sm">
      <div className="space-y-4">
        <p className="text-xs text-zinc-300 leading-relaxed">{sheet.message}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={closeSheet}
            className="flex-1 py-2.5 rounded-xl bg-[#09090b] hover:bg-[#18181d] border border-[#222228] text-xs font-semibold text-zinc-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = sheet.onConfirm;
              closeSheet();
              fn();
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
              sheet.tone === 'primary'
                ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                : 'bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            {sheet.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
