/** Canvas Editor lays pages out in CSS pixels at 96dpi. PDF margins are in points. */
const PX_PER_PT = 96 / 72;

export function ptToPx(pt: number): number {
  return Math.round(pt * PX_PER_PT);
}

export type MarginBoxPt = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type MarginBoxPx = MarginBoxPt;

export function marginBoxToPx(box: MarginBoxPt): MarginBoxPx {
  return {
    top: ptToPx(box.top),
    right: ptToPx(box.right),
    bottom: ptToPx(box.bottom),
    left: ptToPx(box.left),
  };
}
