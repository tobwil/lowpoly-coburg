// The mark in the corner of the preview pictures (public/og/*.jpg): the Veste and "MiniCoburg".
// Used by og-images.mjs; og-mark-only.mjs puts just this mark on the pictures that are already there.
import { VESTE_SVG } from '../src/logo.js';

export const OG_MARK_CSS = `
  #ogmark { position: fixed; left: 16px; bottom: 14px; display: flex; align-items: center; gap: 10px; padding: 5px 14px 5px 8px;
    background: #fbf6ec; color: #2b2622; border: 3px solid #2b2622; box-shadow: 4px 4px 0 #2b2622;
    font: bold 24px/1.2 ui-monospace, Menlo, Consolas, monospace; }
  #ogmark .vlogo { width: 62px; height: auto; display: block; overflow: visible; }
  #ogmark .m { color: #a94a35; }
  .vlogo path { stroke: #2b2622; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
  .vlogo .st { fill: #ecdfc6; } .vlogo .st2 { fill: #d9c8a8; } .vlogo .rf, .vlogo .fl { fill: #b4513a; } .vlogo .rf2 { fill: #93402d; }
  .vlogo .dk { fill: #4a4d57; } .vlogo .gr { fill: #86b25c; } .vlogo .gr2 { fill: #6f9a49; stroke: none; }
  .vlogo .tr { fill: #5e8c3f; stroke-width: 1.1; } .vlogo .wn, .vlogo .fl { stroke-width: 1.1; } .vlogo .wn { fill: none; }`;
export const OG_MARK_HTML = VESTE_SVG + '<span><span class="m">Mini</span>Coburg</span>';
