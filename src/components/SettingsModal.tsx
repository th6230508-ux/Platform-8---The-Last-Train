import React, { useRef, useState } from 'react';
import { DEFAULT_CONTROLS, type ControlLayoutConfig, type GameSettings } from '../shared/types.ts';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

type DragTarget =
  | 'joystickPos'
  | 'crouchPos'
  | 'interactPos'
  | 'dropPos'
  | 'hidePos'
  | 'flashlightPos';

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const [tab, setTab] = useState<'general' | 'controls'>('general');
  const [dragging, setDragging] = useState<DragTarget | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const updateField = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  const updateControls = (patch: Partial<ControlLayoutConfig>) => {
    onChange({
      ...settings,
      controls: { ...settings.controls, ...patch },
    });
  };

  const handlePreviewPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const px = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
    const pyBottom = Math.max(8, Math.min(88, ((rect.bottom - e.clientY) / rect.height) * 100));

    if (dragging === 'joystickPos') {
      updateControls({ joystickPos: { x: Math.round(px), y: Math.round(pyBottom) } });
    } else {
      const rightPct = Math.max(6, Math.min(94, 100 - px));
      updateControls({ [dragging]: { x: Math.round(rightPct), y: Math.round(pyBottom) } });
    }
  };

  const ctrl = settings.controls;
  const scale = ctrl.controlSize / 100;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#0c0d12] border border-stone-800 rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800">
          <div>
            <h2 className="font-display text-xl tracking-wider text-stone-100">SETTINGS</h2>
            <p className="text-xs text-stone-400">Graphics, audio, sensitivity, and mobile control layout</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('general')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'general' ? 'bg-red-900 text-white' : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
              }`}
            >
              General
            </button>
            <button
              onClick={() => setTab('controls')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'controls' ? 'bg-red-900 text-white' : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
              }`}
            >
              Controls & Size
            </button>
            <button
              onClick={onClose}
              className="ml-2 px-3.5 py-1.5 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 rounded cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>

        {tab === 'general' ? (
          <div className="p-6 space-y-6">
            {/* Graphics Quality */}
            <div>
              <label className="block text-sm font-medium text-stone-200 mb-2">Graphics Quality</label>
              <div className="grid grid-cols-3 gap-3">
                {(['low', 'medium', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => updateField('graphicsQuality', q)}
                    className={`py-2.5 rounded border text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-red-900/70 border-red-500 text-white'
                        : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Sound Volume */}
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="text-stone-200">Sound Volume</span>
                <span className="text-stone-400 tabular-nums">{Math.round(settings.soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.soundVolume * 100)}
                onChange={(e) => updateField('soundVolume', Number(e.target.value) / 100)}
                className="w-full accent-red-700 cursor-pointer"
              />
            </div>

            {/* Music Volume */}
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="text-stone-200">Music Volume</span>
                <span className="text-stone-400 tabular-nums">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.musicVolume * 100)}
                onChange={(e) => updateField('musicVolume', Number(e.target.value) / 100)}
                className="w-full accent-red-700 cursor-pointer"
              />
            </div>

            {/* Look Sensitivity */}
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="text-stone-200">Camera Sensitivity</span>
                <span className="text-stone-400 tabular-nums">{settings.sensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={20}
                max={250}
                value={Math.round(settings.sensitivity * 100)}
                onChange={(e) => updateField('sensitivity', Number(e.target.value) / 100)}
                className="w-full accent-red-700 cursor-pointer"
              />
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            {/* Control Size Slider (40% - 200%) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-950 border border-stone-800 p-4 rounded">
              <div className="flex-1">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-medium text-stone-200">Control Size</span>
                  <span className="font-mono text-amber-300 tabular-nums">{ctrl.controlSize}%</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={200}
                  value={ctrl.controlSize}
                  onChange={(e) => updateControls({ controlSize: Number(e.target.value) })}
                  className="w-full accent-red-700 cursor-pointer"
                />
                <p className="text-xs text-stone-400 mt-1">
                  Drag any button below to customize its position. Changes preview live at gameplay scale.
                </p>
              </div>
              <button
                onClick={() => updateField('controls', structuredClone(DEFAULT_CONTROLS))}
                className="px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs rounded shrink-0 cursor-pointer"
              >
                Reset Layout
              </button>
            </div>

            {/* Live In-Game Control Preview Viewport */}
            <div
              ref={previewRef}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={() => setDragging(null)}
              onPointerLeave={() => setDragging(null)}
              className="relative w-full h-72 md:h-80 rounded border border-stone-700 overflow-hidden select-none touch-none"
            >
              <img
                src="/src/assets/images/cinematic_hallway_art_1797441454752.jpg"
                alt="Live HUD control preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-65 pointer-events-none"
              />
              <div className="absolute top-2.5 left-3 px-2.5 py-1 bg-black/75 border border-stone-700 rounded text-[11px] text-stone-300 pointer-events-none">
                Live In-Game Control Preview ({ctrl.controlSize}%)
              </div>

              {/* Center reticle */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-2 h-2 rounded-full bg-white/70" />
              </div>

              {/* Draggable Joystick */}
              <div
                onPointerDown={() => setDragging('joystickPos')}
                style={{
                  left: `${ctrl.joystickPos.x}%`,
                  bottom: `${ctrl.joystickPos.y}%`,
                  width: `${82 * scale}px`,
                  height: `${82 * scale}px`,
                  transform: 'translate(-50%, 50%)',
                }}
                className="absolute rounded-full border-2 border-stone-400/70 bg-black/55 flex items-center justify-center cursor-grab active:cursor-grabbing"
              >
                <div
                  style={{ width: `${34 * scale}px`, height: `${34 * scale}px` }}
                  className="rounded-full bg-stone-200/75"
                />
              </div>

              {/* Draggable Action Buttons */}
              {(
                [
                  { key: 'crouchPos', label: 'Crouch', size: 52, cls: 'bg-black/70 border-stone-500 text-stone-200' },
                  { key: 'interactPos', label: 'Use', size: 58, cls: 'bg-red-900/85 border-red-400 text-white' },
                  { key: 'dropPos', label: 'Drop', size: 50, cls: 'bg-black/70 border-stone-500 text-stone-200' },
                  { key: 'hidePos', label: 'Hide', size: 52, cls: 'bg-stone-900/85 border-amber-500 text-amber-100' },
                  { key: 'flashlightPos', label: 'Light', size: 48, cls: 'bg-stone-800/85 border-amber-300/70 text-amber-200' },
                ] as const
              ).map((btn) => {
                const pos = ctrl[btn.key];
                return (
                  <div
                    key={btn.key}
                    onPointerDown={() => setDragging(btn.key)}
                    style={{
                      right: `${pos.x}%`,
                      bottom: `${pos.y}%`,
                      width: `${btn.size * scale}px`,
                      height: `${btn.size * scale}px`,
                      transform: 'translate(50%, 50%)',
                      fontSize: `${11 * Math.max(0.75, Math.min(1.3, scale))}px`,
                    }}
                    className={`absolute rounded-full border font-semibold flex items-center justify-center cursor-grab active:cursor-grabbing ${btn.cls}`}
                  >
                    {btn.label}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
