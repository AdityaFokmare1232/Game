import { useRef, useState } from 'react';
import { Flame, ArrowUp, Crosshair, Bomb, RefreshCw } from 'lucide-react';

export interface TouchInputState {
  moveX: number;
  crouch: boolean;
  jump: boolean;
  jetpack: boolean;
  aimAngle: number;
  hasAim: boolean;
  shoot: boolean;
  grenadePressed: boolean;
  switchPressed: boolean;
}

interface TouchControlsProps {
  inputRef: { current: TouchInputState };
}

export function TouchControls({ inputRef }: TouchControlsProps) {
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const aimOrigin = useRef<{ x: number; y: number } | null>(null);

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t || !joyOrigin.current) return;
    const maxR = 42;
    const dx = t.clientX - joyOrigin.current.x;
    const dy = t.clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR ? maxR / dist : 1;
    const nx = dx * clamped;
    const ny = dy * clamped;
    setJoyOffset({ x: nx, y: ny });
    inputRef.current.moveX = Math.abs(nx) < 8 ? 0 : nx / maxR;
    inputRef.current.crouch = ny > 22;
  };

  const handleJoyEnd = () => {
    joyOrigin.current = null;
    setJoyOffset({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.crouch = false;
  };

  const handleAimStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    aimOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    inputRef.current.shoot = true;
  };

  const handleAimMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t || !aimOrigin.current) return;
    const dx = t.clientX - aimOrigin.current.x;
    const dy = t.clientY - aimOrigin.current.y;
    if (Math.hypot(dx, dy) > 8) {
      inputRef.current.aimAngle = Math.atan2(dy, dx);
      inputRef.current.hasAim = true;
    }
  };

  const handleAimEnd = () => {
    aimOrigin.current = null;
    inputRef.current.shoot = false;
  };

  return (
    <div
      data-testid="touch-controls"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-15 flex items-end justify-between p-4 pb-20 sm:pb-6"
    >
      {/* Left Virtual Movement Joystick */}
      <div
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
        className="pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-slate-500/60 bg-slate-900/55"
        aria-label="Movement Joystick"
      >
        <div
          className="h-12 w-12 rounded-full border-2 border-amber-300 bg-amber-500/85 shadow-lg"
          style={{
            transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Touch Aim Pad & Action Buttons */}
      <div className="pointer-events-auto flex items-end gap-3">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onTouchStart={() => {
              inputRef.current.switchPressed = true;
            }}
            onClick={() => {
              inputRef.current.switchPressed = true;
            }}
            aria-label="Switch Weapon"
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-500 bg-slate-900/75 text-white active:bg-amber-500"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onTouchStart={() => {
              inputRef.current.grenadePressed = true;
            }}
            onClick={() => {
              inputRef.current.grenadePressed = true;
            }}
            aria-label="Throw Grenade"
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-lime-500/70 bg-slate-900/75 text-lime-400 active:bg-lime-500 active:text-slate-950"
          >
            <Bomb className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onTouchStart={() => {
              inputRef.current.jetpack = true;
            }}
            onTouchEnd={() => {
              inputRef.current.jetpack = false;
            }}
            onTouchCancel={() => {
              inputRef.current.jetpack = false;
            }}
            aria-label="Jetpack"
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-sky-400 bg-sky-500/30 text-sky-300 active:bg-sky-500 active:text-slate-950"
          >
            <Flame className="h-5 w-5" />
          </button>
          <button
            type="button"
            onTouchStart={() => {
              inputRef.current.jump = true;
            }}
            onTouchEnd={() => {
              inputRef.current.jump = false;
            }}
            onTouchCancel={() => {
              inputRef.current.jump = false;
            }}
            aria-label="Jump"
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-emerald-400 bg-emerald-500/30 text-emerald-300 active:bg-emerald-500 active:text-slate-950"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>

        {/* Touch Aim & Shoot Pad */}
        <div
          onTouchStart={handleAimStart}
          onTouchMove={handleAimMove}
          onTouchEnd={handleAimEnd}
          onTouchCancel={handleAimEnd}
          aria-label="Aim and Shoot Pad"
          className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-rose-400/80 bg-rose-500/30 text-rose-200 active:bg-rose-500/60"
        >
          <Crosshair className="h-8 w-8" />
        </div>
      </div>
    </div>
  );
}
