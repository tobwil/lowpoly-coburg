// Hannes' signature and the tower seal on the certificate (canvas only, no font needed).
// Hannes is a made-up watchman: the signature is drawn here as an ink stroke with pen pressure.

// strokes of "Hannes" in a quick, slanted hand; x to the right, y down, baseline 0, x-height about 22
const STROKES = [
  // H: left stem with a small lead-in
  [[-6, -40], [2, -58], [12, -70], [16, -52], [13, -24], [8, 2]],
  // H: crossbar swinging into the right stem, then on into the a
  [[-4, -26], [16, -32], [38, -38], [50, -56], [52, -70], [46, -44], [42, -18], [40, 2],
    // a: up to the top right, round bowl, stem
    [48, -12], [60, -20], [70, -21], [62, -23], [53, -17], [51, -6], [56, 1], [64, -3], [70, -14], [72, -22], [70, -8], [72, 1], [78, -3],
    // n
    [82, -14], [85, -21], [87, -10], [86, 1], [89, -13], [96, -22], [103, -20], [105, -10], [105, 1],
    // n
    [108, -12], [111, -21], [113, -10], [112, 1], [115, -13], [122, -22], [129, -20], [131, -10], [132, 1], [137, -2],
    // e
    [142, -8], [149, -15], [146, -22], [139, -18], [138, -8], [143, 0], [152, -3],
    // s and the swing back under it
    [157, -13], [162, -22], [161, -13], [167, -5], [163, 1], [154, 3], [149, 1]],
  // the underline flourish, fast and thin at the end
  [[-2, 16], [60, 11], [130, 6], [190, -2], [214, -10]],
];

/** Catmull-Rom points between the given ones */
function smooth(pts, steps = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * the signature with its baseline at (x, y); s scales the design units (one unit about one pixel at s = 1).
 * Width follows the pen: thick where it moves slowly and downwards, thin on fast upstrokes, tapered ends.
 */
export function drawSignature(g, x, y, s = 1, ink = '#1f2d63') {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.transform(1, 0, -0.12, 1, 0, 0); // a little more slant
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  STROKES.forEach((stroke, si) => {
    const p = smooth(stroke);
    const n = p.length;
    const base = si === 2 ? 2.2 : 3.1;
    for (let i = 1; i < n; i++) {
      const [ax, ay] = p[i - 1], [bx, by] = p[i];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const down = Math.max(0, (by - ay) / len); // downstrokes press harder
      const speed = Math.min(1, len / 6);
      const taper = Math.min(1, i / 6, (n - i) / (si === 2 ? 14 : 6));
      g.lineWidth = Math.max(0.6, base * (0.55 + 0.6 * down) * (1.15 - 0.45 * speed) * (0.35 + 0.65 * taper));
      g.globalAlpha = 0.88 + 0.1 * down;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
  });
  // the dot of ink where the pen rested at the start
  g.globalAlpha = 0.9;
  g.beginPath(); g.arc(-6, -40, 1.6, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** round stamp with a tower, text around it, slightly tilted and unevenly inked */
export function drawSeal(target, cx, cy, r, text, color = '#a94a35') {
  // drawn on its own canvas: the cut-outs must not punch through the certificate
  const size = Math.ceil(r * 2.3);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.save();
  g.translate(size / 2, size / 2);
  g.rotate(-0.14);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.globalAlpha = 0.82;
  g.lineWidth = r * 0.06;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.lineWidth = r * 0.025;
  g.beginPath(); g.arc(0, 0, r * 0.7, 0, Math.PI * 2); g.stroke();
  // text along the ring, clockwise from the top
  g.font = `bold ${Math.round(r * 0.17)}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const step = (Math.PI * 2) / chars.length;
  chars.forEach((ch, k) => {
    g.save();
    g.rotate(k * step);
    g.fillText(ch, 0, -r * 0.85);
    g.restore();
  });
  // the Spitaltor: tower with a pointed roof, a lantern and a gate
  const u = r * 0.07;
  g.beginPath();
  g.moveTo(-2.6 * u, 6.2 * u); g.lineTo(-2.6 * u, -2.6 * u); g.lineTo(-3.2 * u, -2.6 * u); g.lineTo(-3.2 * u, -3.6 * u);
  g.lineTo(3.2 * u, -3.6 * u); g.lineTo(3.2 * u, -2.6 * u); g.lineTo(2.6 * u, -2.6 * u); g.lineTo(2.6 * u, 6.2 * u); g.closePath();
  g.fill();
  g.beginPath(); g.moveTo(-3 * u, -3.6 * u); g.lineTo(0, -7.4 * u); g.lineTo(3 * u, -3.6 * u); g.closePath(); g.fill();
  g.fillRect(-0.25 * u, -8.8 * u, 0.5 * u, 1.6 * u);
  g.beginPath(); g.arc(0, -9.1 * u, 0.55 * u, 0, Math.PI * 2); g.fill();
  // gate and windows cut out
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = 1;
  g.beginPath(); g.moveTo(-1.2 * u, 6.3 * u); g.lineTo(-1.2 * u, 3.4 * u); g.arc(0, 3.4 * u, 1.2 * u, Math.PI, 0); g.lineTo(1.2 * u, 6.3 * u); g.closePath(); g.fill();
  g.fillRect(-0.45 * u, -1.6 * u, 0.9 * u, 1.5 * u);
  g.fillRect(-1.7 * u, -1.6 * u, 0.6 * u, 1.1 * u);
  g.fillRect(1.1 * u, -1.6 * u, 0.6 * u, 1.1 * u);
  // worn ink: small gaps in the stamp
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 90; k++) {
    const a = rnd() * Math.PI * 2, d = rnd() * r * 1.05;
    g.globalAlpha = 0.25 + rnd() * 0.5;
    g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.008 + rnd() * 0.018), 0, Math.PI * 2); g.fill();
  }
  g.restore();
  target.drawImage(c, cx - size / 2, cy - size / 2);
}
