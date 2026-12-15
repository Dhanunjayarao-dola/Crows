/**
 * Centralized CROW branding configuration.
 * Uses the approved standalone mascot asset without redesign or format misrepresentation.
 */
export const BRANDING = {
  appName: 'CROW',
  tagline: 'Learn. Teach. Discuss. Grow.',
  mascotSrc: '/branding/logoCROW.jpeg',
  mascotFormat: 'image/jpeg',
  mascotAlt: 'CROW — Calm, clever crow mascot',
  // Opaque JPEG backdrop; do not claim alpha transparency in UI metadata
  isOpaqueAsset: true,
  animationDurationMs: 1950,
  sessionAnimationKey: 'crow_brand_intro_played',
};
