import React, { useEffect, useState } from 'react';
import {
  CHARACTER_PRESETS,
  DIFFICULTIES,
  FIXED_MAX_DAYS,
  type DifficultyId,
  type EnemyConfig,
  type GameSettings,
  type MatchSnapshot,
} from './shared/types.ts';
import { getRememberedSession } from './lib/accounts.ts';
import { audioEngine } from './lib/audio.ts';
import { loadSettings, saveSettings } from './lib/settings.ts';
import type { WSClient } from './lib/wsClient.ts';
import { CinematicIntro } from './components/CinematicIntro.tsx';
import { GameViewport } from './components/GameViewport.tsx';
import { MultiplayerLobby } from './components/MultiplayerLobby.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';

type ScreenState =
  | 'intro'
  | 'main_menu'
  | 'mode_select'
  | 'solo_setup'
  | 'multiplayer_lobby'
  | 'about'
  | 'playing_solo'
  | 'playing_mp';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('intro');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  // Local Account Session (optional for Solo, required for Multiplayer)
  const [account, setAccount] = useState<{ username: string; characterId: string } | null>(() => {
    const sess = getRememberedSession();
    return sess ? { username: sess.username, characterId: sess.characterId } : null;
  });

  // Solo Config
  const [soloDiff, setSoloDiff] = useState<DifficultyId>('normal');
  const [soloEnemies, setSoloEnemies] = useState<EnemyConfig>({
    granny: true,
    grandpa: true,
    slendrina: true,
  });

  // Active Multiplayer Session
  const [mpMatch, setMpMatch] = useState<{
    wsClient: WSClient;
    snapshot: MatchSnapshot;
    localPlayerId: string;
    difficulty: DifficultyId;
    enemies: EnemyConfig;
    characterId: string;
    username: string;
  } | null>(null);

  useEffect(() => {
    audioEngine.setVolumes(settings.soundVolume, settings.musicVolume);
    saveSettings(settings);
  }, [settings]);

  const handleExitGame = () => {
    if (mpMatch) {
      mpMatch.wsClient.send('leave_room');
      mpMatch.wsClient.disconnect();
      setMpMatch(null);
    }
    setScreen('main_menu');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#06070a] text-[#e7e5e4]">
      {/* 1. TERRIFYING CINEMATIC INTRO */}
      {screen === 'intro' && (
        <CinematicIntro
          onComplete={() => {
            setScreen('main_menu');
          }}
        />
      )}

      {/* 2. MAIN MENU — STRICTLY ONLY PLAY, MULTIPLAYER PLAY, ABOUT, SETTINGS */}
      {screen === 'main_menu' && (
        <div className="relative w-full h-full overflow-hidden">
          <img
            src="/src/assets/images/menu_manor_backdrop_1797441454791.jpg"
            alt="Hollow Manor"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-75 horror-flicker"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/70 to-black/30" />

          <div className="relative z-10 h-full flex flex-col justify-between p-8 md:p-16 max-w-2xl">
            <div className="pt-4">
              <div className="text-xs tracking-[0.35em] text-red-500 uppercase font-medium">
                Five Days Inside
              </div>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-wider text-stone-100 mt-2 leading-tight">
                HOLLOW MANOR
              </h1>
              <p className="text-sm text-stone-400 mt-3 max-w-md leading-relaxed">
                Unlock the five seals of the front gate before the fifth nightfall. Listen for floorboards, watch the shadows, and never break eye contact.
              </p>
            </div>

            {/* Strictly ONLY the 4 requested Main Menu buttons */}
            <nav className="flex flex-col gap-3.5 max-w-xs pb-6">
              <button
                onClick={() => {
                  audioEngine.startAmbientMusic();
                  setScreen('mode_select');
                }}
                className="w-full text-left px-6 py-3.5 bg-red-950/85 hover:bg-red-900 border border-red-700/80 text-stone-100 font-display text-lg tracking-[0.2em] rounded transition-colors cursor-pointer"
              >
                PLAY
              </button>
              <button
                onClick={() => {
                  audioEngine.startAmbientMusic();
                  setScreen('multiplayer_lobby');
                }}
                className="w-full text-left px-6 py-3.5 bg-black/75 hover:bg-stone-900 border border-stone-700 text-stone-100 font-display text-lg tracking-[0.16em] rounded transition-colors cursor-pointer"
              >
                MULTIPLAYER PLAY
              </button>
              <button
                onClick={() => setScreen('about')}
                className="w-full text-left px-6 py-3.5 bg-black/75 hover:bg-stone-900 border border-stone-800 text-stone-200 font-display text-lg tracking-[0.2em] rounded transition-colors cursor-pointer"
              >
                ABOUT
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                className="w-full text-left px-6 py-3.5 bg-black/75 hover:bg-stone-900 border border-stone-800 text-stone-200 font-display text-lg tracking-[0.2em] rounded transition-colors cursor-pointer"
              >
                SETTINGS
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* 3. PLAY MODE SELECTION (SOLO SURVIVAL vs MULTIPLAYER SURVIVAL) */}
      {screen === 'mode_select' && (
        <div className="relative w-full h-full flex items-center justify-center p-6">
          <img
            src="/src/assets/images/cinematic_hallway_art_1797441454752.jpg"
            alt="Manor Hallway"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-black/75" />

          <div className="relative z-10 w-full max-w-3xl space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-3xl tracking-wider text-stone-100">SELECT MODE</h2>
                <p className="text-xs text-stone-400 mt-1">Choose how you will face Hollow Manor</p>
              </div>
              <button
                onClick={() => setScreen('main_menu')}
                className="px-4 py-2 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs rounded cursor-pointer"
              >
                Back
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <button
                onClick={() => setScreen('solo_setup')}
                className="text-left p-6 bg-[#0d0e14]/95 hover:bg-[#151218] border border-stone-700 hover:border-red-700 rounded-lg space-y-3 transition-colors cursor-pointer"
              >
                <div className="text-xs uppercase tracking-widest text-red-400">Offline / Local</div>
                <h3 className="font-display text-2xl text-stone-100">Solo Survival</h3>
                <p className="text-sm text-stone-400 leading-relaxed">
                  Five days to solve randomized manor puzzles and escape alone. No account required.
                </p>
              </button>

              <button
                onClick={() => setScreen('multiplayer_lobby')}
                className="text-left p-6 bg-[#0d0e14]/95 hover:bg-[#151218] border border-stone-700 hover:border-amber-700 rounded-lg space-y-3 transition-colors cursor-pointer"
              >
                <div className="text-xs uppercase tracking-widest text-amber-400">Online Co-op</div>
                <h3 className="font-display text-2xl text-stone-100">Multiplayer Survival</h3>
                <p className="text-sm text-stone-400 leading-relaxed">
                  Team up with up to 4 survivors in public or password-protected rooms with synchronized enemies and Spectator Mode.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SOLO SURVIVAL DIFFICULTY & ENEMY SELECTION */}
      {screen === 'solo_setup' && (
        <div className="relative w-full h-full flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#0c0d12] border border-stone-800 rounded-lg p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-800 pb-4">
              <div>
                <h2 className="font-display text-2xl tracking-wider text-stone-100">SOLO SURVIVAL</h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Duration: Fixed {FIXED_MAX_DAYS} Days · Randomized Validated Puzzles
                </p>
              </div>
              <button
                onClick={() => setScreen('mode_select')}
                className="px-4 py-1.5 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs rounded cursor-pointer"
              >
                Back
              </button>
            </div>

            {/* Difficulty Selection (Exact 5) */}
            <div className="space-y-2.5">
              <label className="block text-xs uppercase tracking-widest text-stone-400 font-semibold">
                Difficulty
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(['practice', 'easy', 'normal', 'hard', 'extreme'] as DifficultyId[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setSoloDiff(d)}
                    className={`py-2.5 px-3 rounded border text-xs font-semibold cursor-pointer ${
                      soloDiff === d
                        ? 'bg-red-900 border-red-500 text-white'
                        : 'bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {DIFFICULTIES[d].label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-stone-300 bg-stone-950 border border-stone-800/80 px-3.5 py-2.5 rounded">
                {DIFFICULTIES[soloDiff].description}
              </p>
            </div>

            {/* Enemy Selection (Granny, Grandpa, Slendrina ON/OFF) */}
            <div className="space-y-2.5">
              <label className="block text-xs uppercase tracking-widest text-stone-400 font-semibold">
                Enemy Selection
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { id: 'granny', name: 'Granny', desc: 'Bat stalker · Sound & vision hunter' },
                    { id: 'grandpa', name: 'Grandpa', desc: 'Shotgun guard · Aims & fires' },
                    { id: 'slendrina', name: 'Slendrina', desc: 'Apparition · Never look away' },
                  ] as const
                ).map((e) => {
                  const on = soloEnemies[e.id];
                  return (
                    <button
                      key={e.id}
                      onClick={() => setSoloEnemies((prev) => ({ ...prev, [e.id]: !prev[e.id] }))}
                      className={`text-left p-3.5 rounded border cursor-pointer ${
                        on
                          ? 'bg-red-950/50 border-red-700 text-stone-100'
                          : 'bg-stone-950 border-stone-800 text-stone-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{e.name}</span>
                        <span className={`text-xs font-mono ${on ? 'text-red-300' : 'text-stone-600'}`}>
                          {on ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <div className="text-xs mt-1 opacity-80">{e.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setScreen('playing_solo')}
              className="w-full py-3.5 bg-red-900 hover:bg-red-800 text-white font-display tracking-[0.2em] text-base rounded cursor-pointer"
            >
              START SOLO MATCH
            </button>
          </div>
        </div>
      )}

      {/* 5. MULTIPLAYER LOBBY */}
      {screen === 'multiplayer_lobby' && (
        <MultiplayerLobby
          account={account}
          onAccountChange={setAccount}
          onBack={() => setScreen('main_menu')}
          onMatchStart={(match) => {
            setMpMatch(match);
            setScreen('playing_mp');
          }}
        />
      )}

      {/* 6. ABOUT SCREEN */}
      {screen === 'about' && (
        <div className="relative w-full h-full flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#0c0d12] border border-stone-800 rounded-lg p-6 md:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-800 pb-4">
              <h2 className="font-display text-2xl tracking-wider text-stone-100">ABOUT HOLLOW MANOR</h2>
              <button
                onClick={() => setScreen('main_menu')}
                className="px-4 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs rounded cursor-pointer"
              >
                Back
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-stone-300 leading-relaxed">
              <div className="space-y-2 bg-stone-950 border border-stone-800/80 p-4 rounded">
                <h3 className="font-semibold text-stone-100">Five Days to Escape</h3>
                <p className="text-xs text-stone-400">
                  Every match gives you 5 days to unlock the Front Escape Door. Search rooms for keys, combine parts at the Basement Workbench, pull the secret Study Bookshelf lever, restore generator power, and crack the iron safe.
                </p>
              </div>
              <div className="space-y-2 bg-stone-950 border border-stone-800/80 p-4 rounded">
                <h3 className="font-semibold text-stone-100">The Three Stalkers</h3>
                <p className="text-xs text-stone-400">
                  Granny hunts by vision and sound—crouch to stay quiet and hide in wardrobes or under beds. Grandpa patrols with a double-barrel shotgun and takes deliberate aim before firing. Slendrina manifests unexpectedly—keep your eyes locked on her until she fades.
                </p>
              </div>
              <div className="space-y-2 bg-stone-950 border border-stone-800/80 p-4 rounded">
                <h3 className="font-semibold text-stone-100">Multiplayer & Spectating</h3>
                <p className="text-xs text-stone-400">
                  Play cooperatively with synchronized puzzles, doors, and enemies. Eliminated survivors do not respawn and enter first-person Spectator Mode to watch remaining teammates.
                </p>
              </div>
              <div className="space-y-2 bg-stone-950 border border-stone-800/80 p-4 rounded">
                <h3 className="font-semibold text-stone-100">Controls</h3>
                <p className="text-xs text-stone-400">
                  Desktop: Click viewport to lock mouse, WASD move, E interact, C crouch, G drop item, F flashlight, Esc pause. Mobile: Customizable touch joystick, look drag, and contextual action buttons.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. SOLO 3D GAMEPLAY */}
      {screen === 'playing_solo' && (
        <GameViewport
          mode="solo"
          difficulty={soloDiff}
          enemiesEnabled={soloEnemies}
          characterId={account?.characterId ?? CHARACTER_PRESETS[0].id}
          username={account?.username ?? 'Survivor'}
          settings={settings}
          onExitToMenu={handleExitGame}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* 8. MULTIPLAYER 3D GAMEPLAY */}
      {screen === 'playing_mp' && mpMatch && (
        <GameViewport
          mode="multiplayer"
          difficulty={mpMatch.difficulty}
          enemiesEnabled={mpMatch.enemies}
          characterId={mpMatch.characterId}
          username={mpMatch.username}
          settings={settings}
          wsClient={mpMatch.wsClient}
          initialSnapshot={mpMatch.snapshot}
          localPlayerId={mpMatch.localPlayerId}
          onExitToMenu={handleExitGame}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
