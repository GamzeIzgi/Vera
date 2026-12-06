// Shared by the theme switch (client) and the root layout (server).
export const THEME_KEY = "vera-theme";

// Runs before the page paints, so a remembered theme never flashes the wrong colours.
export const themeInitScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
