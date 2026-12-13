import sharp from 'sharp';
import path from 'node:path';

// The 2304 × 1728 Doubao sample has a 286 × 76 padded text mask,
// inset 30 px from the right and 26 px from the bottom.
export async function repairText(data: Buffer, info: sharp.OutputInfo, crop: sharp.Region) {
  const { width, height, left, top } = crop;
  const { channels } = info;
  const pixel = (i: number) => ((top + Math.floor(i / width)) * info.width + left + i % width) * channels;
  const light = new Uint8Array(width * height);
  for (let i = 0; i < light.length; i++) {
    const p = pixel(i);
    light[i] = (data[p] + 2 * data[p+1] + data[p+2]) / 4;
  }
  const mask = new Uint8Array(light.length);
  const scale = Math.min(info.width, info.height) / 1728;
  const w = Math.round(286 * scale), h = Math.round(76 * scale);
  const x = left ? width - Math.round(316 * scale) : Math.round(30 * scale);
  const y = top ? height - Math.round(102 * scale) : Math.round(26 * scale);
  if (x >= 0 && y >= 0 && x+w <= width && y+h <= height && h >= 10) {
    const template = await sharp(path.join(process.cwd(), 'lib/doubao-mask.png'))
      .resize(w,h,{ fit:'fill' }).greyscale().raw().toBuffer();
    let ink = 0, bg = 0, count = 0;
    for (let j = 0; j < template.length; j++) {
      const i = (y + Math.floor(j/w)) * width + x + j%w;
      if (template[j] > 100) {
        mask[i] = 255;
        ink += light[i];
        count++;
      } else bg += light[i];
    }
    if (ink/count - bg/(template.length-count) < 10) mask.fill(0);
  }

  // For other layouts, locate light strokes against nearby darker pixels.
  const matched = mask.includes(255);
  if (!matched) {
    const r = Math.max(6, Math.round(12 * scale));
    for (let i = 0; i < light.length; i++) {
      const col = i % width;
      const nearby = Math.min(light[i-Math.min(col,r)], light[i+Math.min(width-1-col,r)],
        light[i-r*width] ?? 255, light[i+r*width] ?? 255);
      if (light[i] - nearby > 36) mask[i] = 255;
    }
  }
  const radius = Math.max(1, Math.round((matched ? 6 : 3) * scale));
  const expanded = await sharp(mask, { raw: { width, height, channels: 1 } })
    .erode(radius).greyscale().raw().toBuffer();
  // Solve the discrete Laplace equation only on masked pixels. Keep float
  // values between iterations to avoid rounding bands in smooth gradients.
  const pixels: number[] = [];
  const values = new Float32Array(mask.length * 3);
  for (let i = 0; i < mask.length; i++) {
    if (expanded[i]) pixels.push(i);
    const p = pixel(i);
    for (let c = 0; c < 3; c++) values[i*3+c] = data[p+c];
  }
  const stride = width * 3;
  // Start inside the lettering with a background estimate so thick strokes
  // cannot retain their original brightness when the iteration limit is hit.
  const average = [0, 0, 0];
  let samples = 0;
  for (let i = 0; i < mask.length; i++) {
    if (expanded[i]) continue;
    samples++;
    for (let c = 0; c < 3; c++) average[c] += values[i*3+c];
  }
  if (!samples) throw new Error('请扩大选区，留出水印周围的背景。');
  for (const i of pixels) {
    for (let c = 0; c < 3; c++) values[i*3+c] = average[c] / samples;
  }
  for (let pass = 0; pass < 200; pass++) {
    let delta = 0;
    for (const i of pixels) {
      const col = i % width;
      for (let c = 0; c < 3; c++) {
        const p = i*3+c, v = values[p];
        const mean = ((col ? values[p-3] : v) + (col+1 < width ? values[p+3] : v)
          + (values[p-stride] ?? v) + (values[p+stride] ?? v)) / 4;
        delta = Math.max(delta, Math.abs(mean-v));
        values[p] += 1.65 * (mean-v);
      }
    }
    if (delta < 0.01) break;
  }
  for (const i of pixels) {
    const p = pixel(i);
    for (let c = 0; c < 3; c++) data[p+c] = Math.max(0, Math.min(255, Math.round(values[i*3+c])));
  }
}
