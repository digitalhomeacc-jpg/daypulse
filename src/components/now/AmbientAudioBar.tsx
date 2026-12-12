import { Volume2 } from 'lucide-react';
import { setAmbientVolume } from '../../lib/audio';
import { useDayPulseStore } from '../../store/useDayPulseStore';
import type { AmbientMode } from '../../types';

const SOUNDSCAPES: Array<{ id: AmbientMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'rain', label: 'Soft Rain' },
  { id: 'drone', label: 'Warm Hum' },
];

export function AmbientAudioBar() {
  const ambientMode = useDayPulseStore((s) => s.ambientMode);
  const ambientVolume = useDayPulseStore((s) => s.ambientVolume);
  const setAmbient = useDayPulseStore((s) => s.setAmbient);
  const setAmbientVol = useDayPulseStore((s) => s.setAmbientVol);

  return (
    <section className="panel rounded-2xl p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-white">Offline Soundscape</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">Web Audio Synth</span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {SOUNDSCAPES.map((s) => {
          const active = ambientMode === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setAmbient(s.id)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold spring-transition active:scale-95 cursor-pointer ${
                active && s.id !== 'off'
                  ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                  : active
                    ? 'bg-zinc-100 border-white text-zinc-950'
                    : 'bg-[#09090b] border-[#222228] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              {s.label}
            </button>
          );
        })}

        <div className="flex items-center gap-2 ml-auto">
          <input
            type="range"
            min="0.02"
            max="0.4"
            step="0.02"
            value={ambientVolume}
            aria-label="Ambient audio volume"
            onChange={(e) => {
              const v = Number(e.target.value);
              setAmbientVol(v);
              setAmbientVolume(v);
            }}
            className="w-20 accent-emerald-400 cursor-pointer"
          />
        </div>
      </div>
    </section>
  );
}
