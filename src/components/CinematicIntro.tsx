import React, { useEffect, useState } from 'react';
import { audioEngine } from '../lib/audio.ts';

interface CinematicIntroProps {
  onComplete: () => void;
}

const SCENES = [
  {
    image: '/src/assets/images/menu_manor_backdrop_1797441454791.jpg',
    caption: 'Storm clouds swallowed the road before midnight. Hollow Manor waited at the end of the drive.',
    sub: 'You only meant to take shelter from the rain.',
  },
  {
    image: '/src/assets/images/cinematic_hallway_art_1797441454752.jpg',
    caption: 'Behind you, the iron deadbolts slammed shut. Footsteps dragged across the floorboards overhead.',
    sub: 'Three nightmares walk these halls. You have five days to unlock the front gate—or never leave.',
  },
];

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      setFlash(true);
      audioEngine.playThunder();
      window.setTimeout(() => setFlash(false), 180);
    }, 600);

    const t2 = window.setTimeout(() => {
      setStep(1);
      audioEngine.playDoorCreak();
    }, 4500);

    const t3 = window.setTimeout(() => {
      audioEngine.playLockedRattle();
    }, 6200);

    const t4 = window.setTimeout(() => {
      onComplete();
    }, 9200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [onComplete]);

  const scene = SCENES[step];

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">
      <img
        key={scene.image}
        src={scene.image}
        alt="Hollow Manor cinematic arrival"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover opacity-80 transition-transform duration-[4500ms] ease-out scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/65" />

      {flash && <div className="absolute inset-0 bg-slate-200/35 pointer-events-none" />}

      <div className="absolute inset-x-0 bottom-16 px-6 flex flex-col items-center text-center">
        <p className="font-display text-xl md:text-2xl text-stone-100 max-w-2xl leading-relaxed tracking-wide">
          {scene.caption}
        </p>
        <p className="mt-3 text-sm text-red-300/90 max-w-xl">{scene.sub}</p>
      </div>

      <button
        onClick={() => {
          audioEngine.startAmbientMusic();
          onComplete();
        }}
        className="absolute bottom-5 right-6 px-4 py-2 bg-black/75 hover:bg-stone-900 border border-stone-700 text-stone-300 text-xs tracking-wider uppercase rounded cursor-pointer"
      >
        Skip Intro
      </button>
    </div>
  );
};
