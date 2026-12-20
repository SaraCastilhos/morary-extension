import { useState } from 'react';
import { Anchor, Wind } from 'lucide-react';
import { BreathingView } from './BreathingView';
import { GroundingView } from './GroundingView';
import type { CompanionState } from '@/lib/types';

type PauseMode = 'breathing' | 'grounding';

interface PauseViewProps {
  companionState: CompanionState;
  onGoToMood: () => void;
}

export function PauseView({ companionState, onGoToMood }: PauseViewProps) {
  const [mode, setMode] = useState<PauseMode>('breathing');

  return (
    <div className="flex flex-col gap-3.5">
      <div
        className="grid grid-cols-2 gap-1 rounded-full border p-1"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <button
          type="button"
          onClick={() => setMode('breathing')}
          className="inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all"
          style={{
            backgroundColor:
              mode === 'breathing' ? 'var(--background)' : 'transparent',
            color:
              mode === 'breathing'
                ? 'var(--primary)'
                : 'var(--muted-foreground)',
          }}
        >
          <Wind className="h-3.5 w-3.5" />
          <span>Respiração</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('grounding')}
          className="inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all"
          style={{
            backgroundColor:
              mode === 'grounding' ? 'var(--background)' : 'transparent',
            color:
              mode === 'grounding'
                ? 'var(--primary)'
                : 'var(--muted-foreground)',
          }}
        >
          <Anchor className="h-3.5 w-3.5" />
          <span>5-4-3-2-1</span>
        </button>
      </div>

      {mode === 'breathing' ? (
        <BreathingView companionState={companionState} onGoToMood={onGoToMood} />
      ) : (
        <GroundingView companionState={companionState} onGoToMood={onGoToMood} />
      )}
    </div>
  );
}
