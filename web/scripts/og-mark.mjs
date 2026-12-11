// The mark in the corner of the preview pictures (public/og/*.jpg): the map tile and "MiniCoburg".
// Used by og-images.mjs; og-mark-only.mjs puts just this mark on the pictures that are already there.
import { LOGO_SVG } from '../src/logo.js';

export const OG_MARK_CSS = `
  #ogmark { position: fixed; left: 16px; bottom: 14px; display: flex; align-items: center; gap: 10px; padding: 5px 14px 5px 8px;
    background: #fbf6ec; color: #2b2622; border: 3px solid #2b2622; box-shadow: 4px 4px 0 #2b2622;
    font: bold 24px/1.2 ui-monospace, Menlo, Consolas, monospace; }
  #ogmark .vlogo { height: 44px; width: auto; display: block; overflow: visible; }
  #ogmark .m { color: #a94a35; }`;
export const OG_MARK_HTML = LOGO_SVG + '<span><span class="m">Mini</span>Coburg</span>';
