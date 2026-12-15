import { useEffect, useState } from 'react';
import { BRANDING } from '../../config/branding';
import { useTheme } from '../../context/ThemeContext';

const SIZE_CLASSES = {
  xs: 'h-7 w-7 rounded-md',
  sm: 'h-9 w-9 rounded-md',
  md: 'h-11 w-11 rounded-lg',
  lg: 'h-16 w-16 rounded-lg',
};

/**
 * Approved CROW standalone mascot component.
 * Preserves public/branding/logoCROW.jpeg unmodified, animates once per session (~2s),
 * and falls back cleanly when prefers-reduced-motion is enabled.
 */
export function CrowLogo({
  size = 'sm',
  showWordmark = true,
  showTagline = false,
  className = '',
}) {
  const { reducedMotion } = useTheme();
  const [phase, setPhase] = useState(() => {
    if (reducedMotion) return 'static';
    try {
      return sessionStorage.getItem(BRANDING.sessionAnimationKey) === '1'
        ? 'settled'
        : 'entering';
    } catch {
      return 'entering';
    }
  });

  useEffect(() => {
    if (reducedMotion) {
      setPhase('static');
      return undefined;
    }
    if (phase !== 'entering') return undefined;

    const timer = setTimeout(() => {
      setPhase('settled');
      try {
        sessionStorage.setItem(BRANDING.sessionAnimationKey, '1');
      } catch {
        // Ignore storage errors
      }
    }, BRANDING.animationDurationMs);

    return () => clearTimeout(timer);
  }, [phase, reducedMotion]);

  const animClass =
    phase === 'entering'
      ? 'crow-mascot-enter'
      : phase === 'settled'
      ? 'crow-mascot-settled'
      : '';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className={`relative shrink-0 overflow-hidden border border-[var(--crow-border)] bg-[#0D1018] ${SIZE_CLASSES[size] || SIZE_CLASSES.sm} ${animClass}`}
      >
        <img
          src={BRANDING.mascotSrc}
          alt={BRANDING.mascotAlt}
          className="h-full w-full object-cover"
          decoding="async"
        />
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span className="font-bold tracking-tight text-[var(--crow-text-primary)] text-base">
            {BRANDING.appName}
          </span>
          {showTagline && (
            <span className="text-[11px] font-medium text-[var(--crow-text-secondary)]">
              {BRANDING.tagline}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
