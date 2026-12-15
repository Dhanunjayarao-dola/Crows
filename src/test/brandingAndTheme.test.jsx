import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { CrowLogo } from '../components/brand/CrowLogo';
import { BRANDING } from '../config/branding';

function ThemeHarness() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-val">{theme}</span>
      <button type="button" onClick={toggleTheme}>
        Toggle Theme
      </button>
    </div>
  );
}

describe('Branding & Design System', () => {
  it('preserves the exact approved JPEG bytes from 0588555', () => {
    const file = readFileSync('public/branding/logoCROW.jpeg');
    expect(createHash('sha256').update(file).digest('hex')).toBe(
      '4a2917fb39e32defa943686daf8011e6fea73f19250292c779d5af0051c220e4'
    );
  });

  it('renders approved mascot JPEG without redesign and plays entrance once per session', () => {
    vi.useFakeTimers();
    render(
      <ThemeProvider>
        <CrowLogo size="md" showWordmark showTagline />
      </ThemeProvider>
    );

    const img = screen.getByRole('img', { name: BRANDING.mascotAlt });
    expect(img).toHaveAttribute('src', '/branding/logoCROW.jpeg');
    expect(img.parentElement.className).toContain('crow-mascot-enter');

    act(() => {
      vi.advanceTimersByTime(BRANDING.animationDurationMs + 50);
    });
    expect(sessionStorage.getItem(BRANDING.sessionAnimationKey)).toBe('1');
    expect(img.parentElement.className).toContain('crow-mascot-settled');
    vi.useRealTimers();
  });

  it('respects prefers-reduced-motion with static fallback', () => {
    window.matchMedia.mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(
      <ThemeProvider>
        <CrowLogo size="sm" />
      </ThemeProvider>
    );

    const img = screen.getByRole('img', { name: BRANDING.mascotAlt });
    expect(img.parentElement.className).not.toContain('crow-mascot-enter');
    expect(img.parentElement.className).not.toContain('crow-mascot-settled');
  });

  it('toggles between dark and accessible light theme and persists choice', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-val')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Toggle Theme' }));
    expect(screen.getByTestId('theme-val')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(localStorage.getItem('crow_theme')).toBe('light');
  });
});
