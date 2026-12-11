/** Where the theme choice is kept, and the query for the phone's own setting. */
export const THEME_KEY = 'ok-theme';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Runs in <head> before the page paints, so a dark page never flashes white first. Plain (not a
 * client module) so the server layout can inline it. Mirrors apply() in theme.ts.
 */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem('${THEME_KEY}');var d=c==='dark'||(c!=='light'&&matchMedia('${DARK_QUERY}').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}})()`;
