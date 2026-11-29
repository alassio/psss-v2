/**
 * @file Phase 52 (`52.6`, `52.D4`) — **importing `.flame` / `.flam3` files**: the picker and the preset each flame becomes.
 *
 * The Lab's Import hands a file here when it is flame XML (`isFlameFile`). Every `<flame>` in it is read by
 * `generators/flame/flame-file.ts` (text only — untrusted data, nothing executed); a file with several opens a PICKER
 * (checkboxes) that names, per flame, the variations it uses that we do not support — those are
 * SUBSTITUTED by `linear` (`52.D4`), so the flame still imports but may differ from the original. Each flame is
 * TEST-BUILT first (`checkFlame`): one that would be black is offered unticked, one whose camera sees nothing is
 * imported auto-framed — both say so in the picker.
 * Each chosen flame becomes a preset on the clean base (`flame-import-base.ts`), keeping its camera (`52.D3`), its
 * gradient as the palette by Flame colour (`52.D2`) and its credit.
 * ⚠️ Names and credits from a file are set as TEXT, never as HTML.
 */
import type { UnifiedPreset } from '../../presets/types.ts';
import { parseFlameFile, type ParsedFlame } from '../../generators/flame/flame-file.ts';
import { gradientPalette } from '../../presets/palettes.ts';
import { flameHealth, type FlameHealth } from '../../generators/flame/flame-health.ts';
import { FLAME_IMPORT_BASE } from './flame-import-base.ts';
import { DIALOG_TIPS } from './tooltips.ts';

/** Renewals per second an imported still flame starts with (probe `t6-refill`: 2 % a frame at 60 fps). */
export const IMPORT_REFILL = 1.2;

/** Flame XML (the importer's routing test): a `<flame` element, before or after an XML prologue. */
export function isFlameFile(text: string, fileName = ''): boolean {
  return /\.(flame|flam3)$/i.test(fileName) || /<flame[\s>]/.test(text.slice(0, 20000));
}

/** The preset one parsed flame becomes (the clean base + the flame + its gradient). */
export function presetFromFlame(f: ParsedFlame, name: string): UnifiedPreset {
  const p = structuredClone(FLAME_IMPORT_BASE) as unknown as UnifiedPreset;
  p.metadata = { ...p.metadata, name };
  p.generators = { ...p.generators, type: 'flame', flame: structuredClone(f.config) };
  // a still imported flame fills itself in (refill + the base's long trail) — the fixed points alone read sparse
  if (f.config.motion === 'off') p.generators.flame!.refill = IMPORT_REFILL;
  const look = { ...(p.overlay?.customFilmLookParams ?? {}) } as Record<string, unknown>;
  if (f.palette) { look.palette = gradientPalette(f.palette); look.paletteMapping = 'flameColour'; }
  p.overlay = { ...p.overlay, customFilmLookParams: look as never };
  return p;
}

/** The artist credit a file implies (`b33rheart_sierpinski.flame` → `b33rheart`), used when a flame names none. */
export function creditFromFileName(fileName: string): string {
  const stem = fileName.replace(/\.(flame|flam3)$/i, '');
  return stem.includes('_') ? stem.split('_')[0]! : stem;
}

/**
 * Read a flame file and let the user pick. `onPick` receives the chosen flames as presets (names not yet de-duplicated —
 * the caller owns the library's names).
 */
export function importFlameFile(text: string, fileName: string, onPick: (presets: UnifiedPreset[]) => void): void {
  const flames = parseFlameFile(text, creditFromFileName(fileName));
  if (flames.length === 0) { alert('No flames in this file.'); return; }
  const items = flames.map(checkFlame);
  showFlamePicker(items, (chosen) => onPick(chosen.map((f) => presetFromFlame(f, f.name.replace(/_/g, ' ')))));
}

/** One picker row: the flame as it will import, its verdict, and what the row says about it. */
export interface CheckedFlame { flame: ParsedFlame; health: FlameHealth; note: string; ticked: boolean }

/**
 * Phase 52 follow-up — test-build a flame before it is offered (`flame-health.ts`). OFF SCREEN (its camera sees nothing,
 * and only because we substituted): imported auto-framed, its camera dropped, and said so. COLLAPSED (a few dots even
 * auto-framed): offered UNTICKED, with the reason — the library does not fill with black presets.
 */
export function checkFlame(f: ParsedFlame): CheckedFlame {
  const health = flameHealth(f.config, f.substituted.length > 0);
  if (health.verdict === 'offscreen') {
    const config = { ...f.config };
    delete config.camera;
    return { flame: { ...f, config }, health, ticked: true,
      note: 'Framed automatically: with the replaced variations, its own framing shows nothing here.' };
  }
  if (health.verdict === 'collapsed') {
    return { flame: f, health, ticked: false,
      note: f.substituted.length
        ? 'Probably black: it relies on variations this engine does not have, and without them it shrinks to a few dots.'
        : 'Probably black: it shrinks to a few dots in this engine.' };
  }
  return { flame: f, health, ticked: true, note: '' };
}

function showFlamePicker(items: CheckedFlame[], onConfirm: (chosen: ParsedFlame[]) => void): void {
  const flames = items.map((it) => it.flame);
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;z-index:9999;';
  const dialog = document.createElement('div');
  dialog.style.cssText = `background:#1a1a2e;border:1px solid #3a3a5a;border-radius:8px;padding:24px;width:480px;max-height:80vh;
    display:flex;flex-direction:column;color:#e0e0e0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;
    box-shadow:0 8px 32px rgba(0,0,0,0.6);`;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-label', 'Import flames');
  const title = document.createElement('div');
  title.style.cssText = 'font-size:15px;font-weight:600;color:#fff;margin-bottom:10px;';
  title.textContent = flames.length === 1 ? 'Import Flame' : `Import Flames (${flames.length} in this file)`;
  dialog.appendChild(title);
  const note = document.createElement('div');
  note.style.cssText = 'font-size:12px;color:#bbb;line-height:1.5;margin-bottom:10px;';
  note.textContent = 'Each flame becomes a preset with its own colours and framing. Variations this engine does not have '
    + 'are replaced by Linear, so those flames may differ from the original.';
  dialog.appendChild(note);
  const list = document.createElement('div');
  list.style.cssText = 'overflow:auto;flex:1;border:1px solid #2c2c48;border-radius:4px;padding:6px;margin-bottom:12px;';
  const boxes: HTMLInputElement[] = [];
  flames.forEach((f, i) => {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;gap:8px;align-items:flex-start;padding:3px 2px;cursor:pointer;';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = items[i]!.ticked;
    cb.setAttribute('aria-label', `Import ${f.name}`);
    boxes.push(cb);
    const txt = document.createElement('span');
    const nm = document.createElement('span');
    nm.textContent = f.name.replace(/_/g, ' ');
    txt.appendChild(nm);
    if (f.substituted.length || f.truncated) {
      const w = document.createElement('span');
      w.style.cssText = 'display:block;color:#e0c070;font-size:11px;';
      w.textContent = (f.substituted.length ? `replaced by Linear: ${f.substituted.join(', ')}` : '')
        + (f.truncated ? `${f.substituted.length ? ' · ' : ''}${f.truncated} transforms dropped` : '');
      txt.appendChild(w);
    }
    if (items[i]!.note) {
      const h = document.createElement('span');
      h.style.cssText = `display:block;font-size:11px;color:${items[i]!.health.verdict === 'collapsed' ? '#f08a7a' : '#9ac0f0'};`;
      h.textContent = items[i]!.note;
      txt.appendChild(h);
    }
    row.appendChild(cb);
    row.appendChild(txt);
    list.appendChild(row);
  });
  dialog.appendChild(list);
  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;';
  const mk = (label: string, tip: string, primary = false): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = tip;
    b.style.cssText = `padding:6px 14px;border-radius:4px;border:1px solid ${primary ? '#5a7af0' : '#3a3a5a'};
      background:${primary ? '#3a5ad0' : '#24243c'};color:#fff;cursor:pointer;font-size:12px;`;
    btnRow.appendChild(b);
    return b;
  };
  if (flames.length > 1) {
    mk('All', DIALOG_TIPS['flame.all']!).addEventListener('click', () => boxes.forEach((b) => { b.checked = true; }));
    mk('None', DIALOG_TIPS['flame.none']!).addEventListener('click', () => boxes.forEach((b) => { b.checked = false; }));
  }
  const close = (): void => overlay.remove();
  mk('Cancel', DIALOG_TIPS['flame.cancel']!).addEventListener('click', close);
  mk('Import', DIALOG_TIPS['flame.import']!, true).addEventListener('click', () => {
    const chosen = flames.filter((_, i) => boxes[i]!.checked);
    close();
    if (chosen.length) onConfirm(chosen);
  });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  dialog.appendChild(btnRow);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}
