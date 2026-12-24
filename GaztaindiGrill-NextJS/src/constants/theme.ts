// Holds "light" or "dark" once picked in the menu. Nothing stored means automatic.
export const THEME_STORAGE_KEY = 'gaztaindigrill.theme'

// Runs in <head>, before the first paint, so a dark page never flashes white. It decides the same
// way as ThemeContext: change both together.
export const THEME_SCRIPT = `(function(){var m,d;
try{m=localStorage.getItem('${THEME_STORAGE_KEY}')}catch(e){}
if(m==='light'||m==='dark')d=m==='dark';
else{try{if(parent!==window)d=parent.document.querySelector('home-assistant').hass.themes.darkMode}catch(e){}
if(typeof d!=='boolean')d=matchMedia('(prefers-color-scheme: dark)').matches}
if(d)document.documentElement.classList.add('dark')})()`
