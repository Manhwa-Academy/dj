import { useCallback, useEffect, useRef, useState } from 'react';
import { djEngine } from './audio/djAudioEngine';
import type { DeckId, DeckState, StemEngineMode, Track } from './types/dj';
import { TopBar } from './components/TopBar';
import { DualWaveform } from './components/DualWaveform';
import { DeckPanel } from './components/DeckPanel';
import { MixerPanel } from './components/MixerPanel';
import { FxRack } from './components/FxRack';
import { SamplerPanel } from './components/SamplerPanel';
import { LibraryPanel } from './components/LibraryPanel';
import { ShortcutsModal } from './components/ShortcutsModal';
import { StemsModal } from './components/StemsModal';

export function App() {
  const [, setTick] = useState(0);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isDecoding, setIsDecoding] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [stemsModalOpen, setStemsModalOpen] = useState(false);
  const [stemEngineMode, setStemEngineMode] = useState<StemEngineMode>('SPECTRAL_HPSS');
  const [demucsUrl, setDemucsUrl] = useState('http://localhost:8000');
  const [demucsModel, setDemucsModel] = useState('htdemucs');
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [lastRecordingName, setLastRecordingName] = useState('ddj-pro-mix.wav');
  const [activeBottomTab, setActiveBottomTab] = useState<'ALL' | 'FX' | 'SAMPLER'>('ALL');
  const autoDjLockRef = useRef(false);

  // Subscribe to engine state updates
  useEffect(() => {
    const unsub = djEngine.subscribe(() => {
      setTick((t) => (t + 1) % 1000000);
    });
    return unsub;
  }, []);

  // Initialize built-in demo tracks & load Deck A + Deck B immediately
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const demos = await djEngine.initDemoTracks();
        if (!mounted) return;
        setTracks(demos);
        if (demos[0]) await djEngine.loadTrackToDeck('A', demos[0]);
        if (demos[1]) await djEngine.loadTrackToDeck('B', demos[1]);
        setQueue(demos.slice(2));
      } catch (err) {
        console.error('Failed to initialize demo tracks:', err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const snap = djEngine.state;

  // Auto-DJ continuous transition watcher
  useEffect(() => {
    if (!snap.autoDj || autoDjLockRef.current) return;

    const xf = snap.mixer.crossfader;
    const activeId: DeckId = xf <= 0 ? 'A' : 'B';
    const idleId: DeckId = activeId === 'A' ? 'B' : 'A';
    const activeDeck = snap.decks[activeId];

    if (
      activeDeck.isPlaying &&
      activeDeck.duration > 10 &&
      activeDeck.currentTime >= activeDeck.duration - 6
    ) {
      autoDjLockRef.current = true;
      const runTransition = async () => {
        if (!snap.decks[idleId].track && queue.length > 0) {
          const [next, ...rest] = queue;
          setQueue(rest);
          await djEngine.loadTrackToDeck(idleId, next);
        }
        djEngine.triggerAutoTransition((newActiveDeck) => {
          const oldDeck: DeckId = newActiveDeck === 'A' ? 'B' : 'A';
          setQueue((prev) => {
            if (prev.length === 0) return prev;
            const [nextTrack, ...rest] = prev;
            void djEngine.loadTrackToDeck(oldDeck, nextTrack);
            return rest;
          });
          setTimeout(() => {
            autoDjLockRef.current = false;
          }, 1500);
        });
      };
      void runTransition();
    }
  }, [snap.autoDj, snap.decks, snap.mixer.crossfader, queue]);

  // Import local audio files
  const handleUploadFiles = useCallback(async (files: FileList) => {
    setIsDecoding(true);
    try {
      const decoded: Track[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name)) {
          continue;
        }
        const track = await djEngine.decodeAudioFile(file);
        decoded.push(track);
      }
      if (decoded.length > 0) {
        setTracks((prev) => [...decoded, ...prev]);
      }
    } finally {
      setIsDecoding(false);
    }
  }, []);

  const handleDropToDeck = useCallback(async (deckId: DeckId, file: File) => {
    setIsDecoding(true);
    try {
      const track = await djEngine.decodeAudioFile(file);
      setTracks((prev) => [track, ...prev]);
      await djEngine.loadTrackToDeck(deckId, track);
    } finally {
      setIsDecoding(false);
    }
  }, []);

  const handleToggleRecord = useCallback(async () => {
    const blob = await djEngine.toggleRecording();
    if (blob) {
      if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl);
      const url = URL.createObjectURL(blob);
      setLastRecordingUrl(url);
      setLastRecordingName(`ddj-pro-mix-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.wav`);
    }
  }, [lastRecordingUrl]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const key = e.key.toLowerCase();

      // F1-F8 Sampler Pads
      if (/^f[1-8]$/.test(key)) {
        e.preventDefault();
        const idx = parseInt(key.slice(1), 10) - 1;
        void djEngine.triggerSamplerPad(idx);
        return;
      }

      if (e.repeat) return;

      switch (key) {
        // Deck A
        case 'q':
          void djEngine.togglePlay('A');
          break;
        case 'w':
          void djEngine.pressCue('A');
          break;
        case 'e':
          djEngine.syncDeck('A');
          break;
        case 'a':
          djEngine.beatJump('A', -4);
          break;
        case 's':
          djEngine.beatJump('A', 4);
          break;
        case '1':
        case '2':
        case '3':
        case '4':
          void djEngine.triggerHotCue('A', parseInt(key, 10) - 1);
          break;

        // Deck B
        case 'p':
          void djEngine.togglePlay('B');
          break;
        case 'o':
          void djEngine.pressCue('B');
          break;
        case 'i':
          djEngine.syncDeck('B');
          break;
        case 'k':
          djEngine.beatJump('B', -4);
          break;
        case 'l':
          djEngine.beatJump('B', 4);
          break;
        case '5':
        case '6':
        case '7':
        case '8':
          void djEngine.triggerHotCue('B', parseInt(key, 10) - 5);
          break;

        // Crossfader & AutoMix
        case 'arrowleft':
          e.preventDefault();
          djEngine.updateMixer({
            crossfader: Math.max(-1, djEngine.state.mixer.crossfader - 0.12),
          });
          break;
        case 'arrowright':
          e.preventDefault();
          djEngine.updateMixer({
            crossfader: Math.min(1, djEngine.state.mixer.crossfader + 0.12),
          });
          break;
        case 'c':
          djEngine.updateMixer({ crossfader: 0 });
          break;
        case ' ':
          e.preventDefault();
          djEngine.triggerAutoTransition();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'w') djEngine.releaseCue('A');
      if (key === 'o') djEngine.releaseCue('B');
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const cyclePitchRange = (deck: DeckState) => {
    const next = deck.pitchRange === 8 ? 16 : deck.pitchRange === 16 ? 50 : 8;
    djEngine.setPitchRange(deck.id, next);
  };

  const makeDeckHandlers = (id: DeckId) => {
    const deck = snap.decks[id];
    return {
      onTogglePlay: () => void djEngine.togglePlay(id),
      onPressCue: () => void djEngine.pressCue(id),
      onReleaseCue: () => djEngine.releaseCue(id),
      onSync: () => djEngine.syncDeck(id),
      onSeek: (t: number) => djEngine.seekDeck(id, t),
      onPitchChange: (p: number) => djEngine.setPitch(id, p),
      onPitchRangeCycle: () => cyclePitchRange(deck),
      onNudge: (offset: number) => djEngine.setNudge(id, offset),
      onScratchStart: () => void djEngine.startScratch(id),
      onScratchMove: (d: number) => djEngine.moveScratch(id, d),
      onScratchEnd: () => djEngine.endScratch(id),
      onTriggerHotCue: (idx: number) => void djEngine.triggerHotCue(id, idx),
      onDeleteHotCue: (idx: number) => djEngine.deleteHotCue(id, idx),
      onAutoLoop: (beats: number) => djEngine.setAutoLoop(id, beats),
      onLoopIn: () => djEngine.setLoopIn(id),
      onLoopOut: () => djEngine.setLoopOut(id),
      onLoopExit: () => djEngine.exitLoop(id),
      onLoopScale: (f: 0.5 | 2) => djEngine.halveOrDoubleLoop(id, f),
      onBeatJump: (b: number) => djEngine.beatJump(id, b),
      onTriggerPadFx: (idx: number) => djEngine.triggerPadFx(id, idx),
      onReleasePadFx: () => djEngine.releasePadFx(id),
      onSetPadMode: (m: DeckState['padMode']) => djEngine.setDeckOption(id, 'padMode', m),
      onToggleOption: (key: 'vinylMode' | 'slipMode' | 'quantize' | 'keyLock') =>
        djEngine.setDeckOption(id, key, !deck[key]),
      onDropFile: (file: File) => void handleDropToDeck(id, file),
      onToggleStemMute: (stemId: 'vocals' | 'drums' | 'bass' | 'other') =>
        djEngine.setStemControl(id, stemId, {
          muted: !deck.stems.channels[stemId].muted,
        }),
      onOpenStemsModal: () => setStemsModalOpen(true),
    };
  };

  const stemsActiveCount =
    (snap.decks.A.stems.ready ? 1 : 0) + (snap.decks.B.stems.ready ? 1 : 0);

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 p-2 sm:p-3 flex flex-col gap-2.5 max-w-[1680px] mx-auto">
      {/* Top Studio Header */}
      <TopBar
        isRecording={snap.isRecording}
        recordingDuration={snap.recordingDuration}
        lastRecordingUrl={lastRecordingUrl}
        lastRecordingName={lastRecordingName}
        autoDj={snap.autoDj}
        stemsActiveCount={stemsActiveCount}
        onToggleRecord={() => void handleToggleRecord()}
        onToggleAutoDj={() => djEngine.setAutoDj(!snap.autoDj)}
        onOpenStems={() => setStemsModalOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {/* Parallel Beat-Aligned Dual Waveforms */}
      <DualWaveform
        deckA={snap.decks.A}
        deckB={snap.decks.B}
        onSeek={(id, t) => djEngine.seekDeck(id, t)}
      />

      {/* Main 2-Deck + Central Mixer Hardware Console */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch">
        <div className="xl:col-span-4">
          <DeckPanel deck={snap.decks.A} {...makeDeckHandlers('A')} />
        </div>

        <div className="xl:col-span-4">
          <MixerPanel
            mixer={snap.mixer}
            cueMonitorActive={snap.cueMonitorActive}
            onUpdateChannel={(id, patch) => djEngine.updateChannelMixer(id, patch)}
            onUpdateMixer={(patch) => djEngine.updateMixer(patch)}
            onToggleCueMonitor={() => djEngine.toggleCueMonitor()}
            onAutoTransition={() => djEngine.triggerAutoTransition()}
          />
        </div>

        <div className="xl:col-span-4">
          <DeckPanel deck={snap.decks.B} {...makeDeckHandlers('B')} />
        </div>
      </div>

      {/* View Filter Tabs for FX + Sampler */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          {(['ALL', 'FX', 'SAMPLER'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveBottomTab(tab)}
              className={`px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wider border cursor-pointer transition-all ${
                activeBottomTab === tab
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300'
                  : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab === 'ALL' ? 'FX + SAMPLER' : tab === 'FX' ? 'FX RACK ONLY' : 'SAMPLER ONLY'}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-slate-500 hidden sm:inline">
          Tip: Press <strong className="text-slate-300">Q / P</strong> to Play Decks •{' '}
          <strong className="text-slate-300">Space</strong> for Auto-Mix •{' '}
          <strong className="text-slate-300">Drag Inner Platter</strong> to Scratch
        </span>
      </div>

      {/* DSP FX Rack + 8-Pad Sampler */}
      {(activeBottomTab === 'ALL' || activeBottomTab === 'FX') && (
        <FxRack
          fx1={snap.fx[1]}
          fx2={snap.fx[2]}
          onUpdateFx={(id, patch) => djEngine.updateFxUnit(id, patch)}
        />
      )}

      {(activeBottomTab === 'ALL' || activeBottomTab === 'SAMPLER') && (
        <SamplerPanel
          pads={snap.sampler}
          masterVolume={snap.samplerMasterVolume}
          onTriggerPad={(padId) => void djEngine.triggerSamplerPad(padId)}
          onToggleLoop={(padId) => {
            const p = snap.sampler[padId];
            if (p) djEngine.setSamplerPadOption(padId, { loop: !p.loop });
          }}
          onUploadSample={(padId, file) => void djEngine.loadCustomSample(padId, file)}
          onMasterVolumeChange={(vol) => djEngine.setSamplerMasterVolume(vol)}
        />
      )}

      {/* Track Crate & Automix Queue */}
      <LibraryPanel
        tracks={tracks}
        queue={queue}
        deckATrackId={snap.decks.A.track?.id ?? null}
        deckBTrackId={snap.decks.B.track?.id ?? null}
        isDecoding={isDecoding}
        onLoadToDeck={(deckId, track) => void djEngine.loadTrackToDeck(deckId, track)}
        onUploadFiles={(files) => void handleUploadFiles(files)}
        onAddToQueue={(track) => setQueue((prev) => [...prev, track])}
        onRemoveFromQueue={(idx) =>
          setQueue((prev) => prev.filter((_, i) => i !== idx))
        }
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <StemsModal
        open={stemsModalOpen}
        deckA={snap.decks.A}
        deckB={snap.decks.B}
        engineMode={stemEngineMode}
        demucsUrl={demucsUrl}
        demucsModel={demucsModel}
        onClose={() => setStemsModalOpen(false)}
        onChangeEngineMode={setStemEngineMode}
        onChangeDemucsUrl={setDemucsUrl}
        onChangeDemucsModel={setDemucsModel}
        onSeparateDeck={(id) =>
          void djEngine.separateDeckStems(id, stemEngineMode, demucsUrl, demucsModel)
        }
        onSetStemControl={(id, stemId, patch) =>
          djEngine.setStemControl(id, stemId, patch)
        }
        onApplyPreset={(id, preset) => djEngine.applyStemPreset(id, preset)}
      />
    </div>
  );
}

export default App;
