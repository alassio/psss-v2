/**
 * The VIEW REFERENCE — what "the size of the screen" means to every subsystem that sizes itself from the canvas.
 *
 * Normally the canvas IS the view and every factor here is exactly 1 (so every multiplication by it is the identity, and
 * no preset changes by a bit — the golden check holds that). With **2D Image Rotation** on, the engine renders into a
 * SQUARE canvas as large as the view's diagonal, which the page then rotates and clips (`main.ts`), so a rotation never
 * shows an empty corner. Every subsystem that would otherwise size itself from the larger canvas — the figure's fit, the
 * perspective, the warps' strength, the patterns' scale — reads its reference here instead, so the figure and every
 * effect keep the size they have on the normal screen. Imports nothing.
 *
 * ⚠️ The fixed-resolution simulations (fluid, physarum, the dye field: 512² grids stretched over the canvas) are NOT
 * referenced: while the image rotates their grain covers the larger canvas and is coarser — a stated limit.
 */
export const VIEW_REF = {
  /** The view's shorter side ÷ the canvas's shorter side (1 = the canvas is the view). */
  scale: 1,
  /** (view width + view height) ÷ (canvas width + canvas height). */
  sumScale: 1,
  /** The view's width ÷ the canvas's width, and the same for the height. */
  sx: 1,
  sy: 1,
};

/**
 * Set the reference for a canvas of `w × h` showing a view of `viewW × viewH` (all in the same pixels). Returns whether
 * any factor changed — a changed view under an unchanged canvas must still refit (`resizeAll`).
 */
export function setViewRef(w: number, h: number, viewW: number, viewH: number): boolean {
  const before = `${VIEW_REF.scale},${VIEW_REF.sumScale},${VIEW_REF.sx},${VIEW_REF.sy}`;
  if (!(w > 0 && h > 0 && viewW > 0 && viewH > 0) || (w === viewW && h === viewH)) {
    VIEW_REF.scale = 1; VIEW_REF.sumScale = 1; VIEW_REF.sx = 1; VIEW_REF.sy = 1;
  } else {
    VIEW_REF.scale = Math.min(viewW, viewH) / Math.min(w, h);
    VIEW_REF.sumScale = (viewW + viewH) / (w + h);
    VIEW_REF.sx = viewW / w;
    VIEW_REF.sy = viewH / h;
  }
  return `${VIEW_REF.scale},${VIEW_REF.sumScale},${VIEW_REF.sx},${VIEW_REF.sy}` !== before;
}
