import posthog from 'posthog-js';

/**
 * The moments that matter in a khatm, as PostHog events. Together they make the funnel:
 * circle_created → invite_shared → circle_joined → part_claimed → reading_opened
 * → part_completed → khatm_completed.
 */
type Events = {
  circle_created: { split_by: 'juz' | 'hizb'; people: number; includes_organiser: boolean; has_target: boolean };
  invite_shared: { method: 'whatsapp' | 'copy' | 'share' | 'code' };
  circle_joined: { took_reserved_place: boolean };
  part_claimed: { split_by: 'juz' | 'hizb'; part: number };
  part_completed: { split_by: 'juz' | 'hizb'; part: number; finished_khatm: boolean };
  part_uncompleted: { split_by: 'juz' | 'hizb'; part: number };
  part_released: { split_by: 'juz' | 'hizb'; part: number };
  part_assigned: { split_by: 'juz' | 'hizb'; part: number };
  khatm_completed: { split_by: 'juz' | 'hizb' };
  reading_opened: { split_by: 'juz' | 'hizb'; part: number; from_circle: boolean };
  reading_view_changed: { view: 'verse' | 'page' };
  nudge_sent: Record<string, never>;
};

/** Records an event if analytics is running; does nothing otherwise, and never throws. */
export function track<E extends keyof Events>(event: E, props: Events[E]) {
  try {
    if (posthog.__loaded) posthog.capture(event, props);
  } catch {
    // Analytics must never break the app.
  }
}
