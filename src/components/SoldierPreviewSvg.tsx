import type { SoldierCustomization, WeaponId } from '../game/types';

interface SoldierPreviewSvgProps {
  customization: SoldierCustomization;
  weaponId?: WeaponId;
  size?: number;
}

export function SoldierPreviewSvg({
  customization,
  weaponId = 'assault_rifle',
  size = 128,
}: SoldierPreviewSvgProps) {
  const { outfitColor, accentColor, helmet, camo, jetpackColor, skinTone } =
    customization;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-label={`Soldier preview wearing ${helmet} headgear`}
      className="shrink-0"
    >
      {/* Ground shadow */}
      <ellipse cx="60" cy="108" rx="28" ry="6" fill="rgba(0,0,0,0.35)" />

      {/* Jetpack */}
      <rect
        x="28"
        y="52"
        width="14"
        height="30"
        rx="5"
        fill={jetpackColor}
        stroke="#0F172A"
        strokeWidth="3"
      />
      <polygon points="31,82 39,82 35,95" fill="#FACC15" />

      {/* Legs */}
      <rect
        x="46"
        y="86"
        width="12"
        height="18"
        rx="4"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth="3"
      />
      <rect
        x="62"
        y="86"
        width="12"
        height="18"
        rx="4"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth="3"
      />

      {/* Torso */}
      <rect
        x="42"
        y="50"
        width="36"
        height="40"
        rx="10"
        fill={outfitColor}
        stroke="#0F172A"
        strokeWidth="3"
      />

      {/* Camo accents */}
      {camo === 'stripes' && (
        <g opacity="0.55" fill={accentColor}>
          <rect x="46" y="60" width="28" height="5" rx="2" />
          <rect x="46" y="72" width="28" height="5" rx="2" />
        </g>
      )}
      {(camo === 'woodland' || camo === 'desert' || camo === 'digital') && (
        <g opacity="0.5" fill={accentColor}>
          <circle cx="53" cy="64" r="5" />
          <circle cx="67" cy="76" r="4.5" />
        </g>
      )}

      {/* Head */}
      <circle
        cx="60"
        cy="34"
        r="17"
        fill={skinTone}
        stroke="#0F172A"
        strokeWidth="3"
      />
      <circle cx="67" cy="33" r="2.8" fill="#0F172A" />

      {/* Helmet */}
      {helmet === 'tactical' && (
        <path
          d="M42 32 A18 18 0 0 1 78 32 Z"
          fill={outfitColor}
          stroke="#0F172A"
          strokeWidth="3"
        />
      )}
      {helmet === 'visor' && (
        <g>
          <path
            d="M42 32 A18 18 0 0 1 78 32 Z"
            fill={outfitColor}
            stroke="#0F172A"
            strokeWidth="3"
          />
          <rect
            x="60"
            y="26"
            width="16"
            height="8"
            rx="2"
            fill="#38BDF8"
            stroke="#0F172A"
            strokeWidth="2.5"
          />
        </g>
      )}
      {helmet === 'bandana' && (
        <rect
          x="42"
          y="20"
          width="36"
          height="8"
          rx="2"
          fill={accentColor}
          stroke="#0F172A"
          strokeWidth="2.5"
        />
      )}
      {helmet === 'space' && (
        <circle
          cx="60"
          cy="34"
          r="21"
          fill="rgba(56, 189, 248, 0.25)"
          stroke="#E2E8F0"
          strokeWidth="3"
        />
      )}
      {helmet === 'goggles' && (
        <g>
          <rect x="42" y="19" width="36" height="7" fill="#1E293B" />
          <circle
            cx="67"
            cy="23"
            r="6"
            fill="#F59E0B"
            stroke="#0F172A"
            strokeWidth="2.5"
          />
        </g>
      )}

      {/* Held Weapon */}
      <g transform="translate(64, 66)">
        {weaponId === 'rocket_launcher' ? (
          <>
            <rect
              x="-8"
              y="-7"
              width="42"
              height="13"
              rx="3"
              fill="#3F6212"
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <rect x="28" y="-6" width="8" height="11" fill="#EF4444" />
          </>
        ) : weaponId === 'sniper_rifle' ? (
          <>
            <rect
              x="0"
              y="-4"
              width="44"
              height="7"
              rx="2"
              fill="#1E293B"
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <rect x="14" y="-10" width="12" height="5" fill="#38BDF8" />
          </>
        ) : weaponId === 'pistol' ? (
          <rect
            x="4"
            y="-5"
            width="20"
            height="8"
            rx="2"
            fill="#64748B"
            stroke="#0F172A"
            strokeWidth="2.5"
          />
        ) : (
          <>
            <rect
              x="0"
              y="-5"
              width="34"
              height="8"
              rx="2"
              fill="#334155"
              stroke="#0F172A"
              strokeWidth="2.5"
            />
            <rect x="14" y="3" width="6" height="9" fill="#F59E0B" />
          </>
        )}
      </g>
    </svg>
  );
}
