// Product analytics (PostHog), started before the app becomes interactive.
// Only runs where NEXT_PUBLIC_POSTHOG_KEY is set, which is the production build
// (.env.production.local), so development and tests send nothing.
import posthog from 'posthog-js';

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (key) {
  try {
    posthog.init(key, {
      // Sent through our own /ingest path (see next.config.ts), so ad blockers don't drop it.
      api_host: '/ingest',
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_REGION === 'eu' ? 'https://eu.posthog.com' : 'https://us.posthog.com',
      defaults: '2026-08-30',
      // Readers are anonymous; no person profiles, and nothing stored in cookies.
      person_profiles: 'identified_only',
      persistence: 'localStorage',
      // Replays show what people tap and where they get stuck, never what they type.
      session_recording: { maskAllInputs: true },
    });
  } catch {
    // Analytics must never break the app.
  }
}
