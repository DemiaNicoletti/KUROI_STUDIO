import { CustomBrushTip } from '../types/studio';

const STORAGE_KEY = 'kuroi_custom_brushes_v1';

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadStoredCustomBrushes(): CustomBrushTip[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredCustomBrushes(list: CustomBrushTip[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('kuroi-brushes-updated', { detail: list }));
  } catch {
    // ignore quota limits gracefully
  }
}

function maskCanvasToDataUrl(
  w: number,
  h: number,
  getAlpha: (idx: number) => number
): string {
  const cw = Math.max(4, Math.min(256, w));
  const ch = Math.max(4, Math.min(256, h));
  const raw = document.createElement('canvas');
  raw.width = w;
  raw.height = h;
  const rctx = raw.getContext('2d')!;
  const imgData = rctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const a = Math.max(0, Math.min(255, Math.round(getAlpha(i))));
    imgData.data[i * 4] = 255;
    imgData.data[i * 4 + 1] = 255;
    imgData.data[i * 4 + 2] = 255;
    imgData.data[i * 4 + 3] = a;
  }
  rctx.putImageData(imgData, 0, 0);

  if (w === cw && h === ch) {
    return raw.toDataURL('image/png');
  }
  const scaled = document.createElement('canvas');
  scaled.width = cw;
  scaled.height = ch;
  const sctx = scaled.getContext('2d')!;
  sctx.drawImage(raw, 0, 0, cw, ch);
  return scaled.toDataURL('image/png');
}

/**
 * Parses GIMP / Krita .gbr brush tip files (version 1 & 2, 1-byte mask or 4-byte RGBA).
 */
export function parseGBRBrush(bytes: Uint8Array, fileName: string): CustomBrushTip | null {
  if (bytes.length < 28) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = dv.getUint32(0, false);
  const version = dv.getUint32(4, false);
  const width = dv.getUint32(8, false);
  const height = dv.getUint32(12, false);
  const bpp = dv.getUint32(16, false);
  if (headerSize < 24 || width < 1 || height < 1 || width > 4096 || height > 4096) return null;
  if (version === 2) {
    const magic = String.fromCharCode(bytes[20], bytes[21], bytes[22], bytes[23]);
    if (magic !== 'GIMP') return null;
  }
  let name = fileName.replace(/\.gbr$/i, '');
  if (headerSize > 28 && headerSize <= bytes.length) {
    const nameBytes = bytes.slice(28, headerSize - 1);
    const decoded = new TextDecoder('utf-8').decode(nameBytes).replace(/\0/g, '').trim();
    if (decoded) name = decoded;
  }
  const spacingRaw = version >= 2 ? dv.getUint32(24, false) : 15;
  const spacing = Math.max(0.05, Math.min(0.45, (spacingRaw || 15) / 100));
  const pixelOffset = headerSize;
  const pixelCount = width * height;
  if (pixelOffset + pixelCount * bpp > bytes.length) return null;

  let tipDataUrl = '';
  if (bpp === 1) {
    tipDataUrl = maskCanvasToDataUrl(width, height, (i) => bytes[pixelOffset + i]);
  } else if (bpp === 4) {
    tipDataUrl = maskCanvasToDataUrl(width, height, (i) => {
      const idx = pixelOffset + i * 4;
      const r = bytes[idx];
      const g = bytes[idx + 1];
      const b = bytes[idx + 2];
      const a = bytes[idx + 3];
      const lum = (r + g + b) / 3;
      return a < 250 ? a : Math.max(0, 255 - lum);
    });
  } else {
    return null;
  }

  return {
    id: uid('kb'),
    name,
    sourceFormat: 'gbr',
    tipDataUrl,
    spacing,
    hardness: 0.75,
    grain: 25,
    followStroke: true,
    jitterAngle: 0.08,
    scatter: 0,
  };
}

function decodePackBitsRLE(src: Uint8Array, offset: number, height: number, width: number): { data: Uint8Array; nextOffset: number } | null {
  if (offset + height * 2 > src.length) return null;
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const rowLens: number[] = [];
  let pos = offset;
  for (let y = 0; y < height; y++) {
    rowLens.push(dv.getUint16(pos, false));
    pos += 2;
  }
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowEnd = Math.min(src.length, pos + rowLens[y]);
    let x = 0;
    const rowBase = y * width;
    while (pos < rowEnd && x < width) {
      const nRaw = src[pos++];
      const n = nRaw > 127 ? nRaw - 256 : nRaw;
      if (n >= 0) {
        const count = n + 1;
        for (let k = 0; k < count && pos < rowEnd && x < width; k++) {
          out[rowBase + x++] = src[pos++];
        }
      } else if (n !== -128) {
        const count = 1 - n;
        const val = pos < rowEnd ? src[pos++] : 0;
        for (let k = 0; k < count && x < width; k++) {
          out[rowBase + x++] = val;
        }
      }
    }
    pos = rowEnd;
  }
  return { data: out, nextOffset: pos };
}

/**
 * Parses Adobe Photoshop .abr brush files (v1, v2, and v6+ 8BIM samp sections).
 */
export function parseABRBrushes(bytes: Uint8Array, fileName: string): CustomBrushTip[] {
  const out: CustomBrushTip[] = [];
  if (bytes.length < 16) return out;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint16(0, false);
  const subver = dv.getUint16(2, false);
  const baseName = fileName.replace(/\.abr$/i, '');

  if (version === 1 || version === 2) {
    const count = subver;
    let pos = 4;
    for (let i = 0; i < count && pos + 6 < bytes.length; i++) {
      const bType = dv.getUint16(pos, false);
      const bSize = dv.getUint32(pos + 2, false);
      pos += 6;
      const blockEnd = Math.min(bytes.length, pos + bSize);
      if (bType === 2 && blockEnd - pos > 26) {
        let p = pos + 6;
        if (version === 2) {
          const nameLen = dv.getUint32(p, false);
          p += 4 + nameLen * 2;
        }
        p += 9;
        if (p + 18 <= blockEnd) {
          const top = dv.getInt32(p, false);
          const left = dv.getInt32(p + 4, false);
          const bottom = dv.getInt32(p + 8, false);
          const right = dv.getInt32(p + 12, false);
          const depth = dv.getUint16(p + 16, false);
          const comp = bytes[p + 18];
          const w = right - left;
          const h = bottom - top;
          p += 19;
          if (w > 0 && h > 0 && w <= 4096 && h <= 4096 && depth === 8) {
            let pixels: Uint8Array | null = null;
            if (comp === 0 && p + w * h <= blockEnd) {
              pixels = bytes.slice(p, p + w * h);
            } else if (comp === 1) {
              const dec = decodePackBitsRLE(bytes, p, h, w);
              if (dec) pixels = dec.data;
            }
            if (pixels) {
              out.push({
                id: uid('abr'),
                name: `${baseName} #${out.length + 1}`,
                sourceFormat: 'abr',
                tipDataUrl: maskCanvasToDataUrl(w, h, (idx) => pixels![idx]),
                spacing: 0.08,
                hardness: 0.75,
                grain: 20,
                followStroke: true,
                jitterAngle: 0.1,
                scatter: 0,
              });
            }
          }
        }
      }
      pos = blockEnd;
      if (out.length >= 24) break;
    }
    return out;
  }

  // v6+ 8BIM container -> search for 'samp' section
  let pos = 4;
  while (pos + 12 <= bytes.length) {
    const sig = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (sig !== '8BIM') break;
    const tag = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
    const secSize = dv.getUint32(pos + 8, false);
    const secStart = pos + 12;
    const secEnd = Math.min(bytes.length, secStart + secSize);
    if (tag === 'samp') {
      let sp = secStart;
      while (sp + 4 < secEnd && out.length < 28) {
        const brushLen = dv.getUint32(sp, false);
        sp += 4;
        if (brushLen === 0 || sp + brushLen > secEnd) break;
        const brushEnd = sp + brushLen;
        let hp = sp + 37;
        if (subver === 2) {
          // Pascal/length-prefixed tag ID in v6.2
          const tagLen = bytes[sp];
          hp = sp + 1 + Math.max(36, tagLen) + 263;
          // Robust search for 8-bit bounds + compression byte inside header
          hp = -1;
          for (let scan = sp + 36; scan + 20 < Math.min(brushEnd, sp + 420); scan++) {
            const t = dv.getInt32(scan, false);
            const l = dv.getInt32(scan + 4, false);
            const b = dv.getInt32(scan + 8, false);
            const r = dv.getInt32(scan + 12, false);
            const d = dv.getUint16(scan + 16, false);
            const c = bytes[scan + 18];
            const w = r - l;
            const h = b - t;
            if (t === 0 && l === 0 && w >= 8 && h >= 8 && w <= 2500 && h <= 2500 && d === 8 && (c === 0 || c === 1)) {
              hp = scan;
              break;
            }
          }
        } else {
          hp = -1;
          for (let scan = sp + 30; scan + 20 < Math.min(brushEnd, sp + 120); scan++) {
            const t = dv.getInt32(scan, false);
            const l = dv.getInt32(scan + 4, false);
            const b = dv.getInt32(scan + 8, false);
            const r = dv.getInt32(scan + 12, false);
            const d = dv.getUint16(scan + 16, false);
            const c = bytes[scan + 18];
            const w = r - l;
            const h = b - t;
            if (t >= 0 && l >= 0 && w >= 8 && h >= 8 && w <= 2500 && h <= 2500 && d === 8 && (c === 0 || c === 1)) {
              hp = scan;
              break;
            }
          }
        }
        if (hp >= 0) {
          const w = dv.getInt32(hp + 12, false) - dv.getInt32(hp + 4, false);
          const h = dv.getInt32(hp + 8, false) - dv.getInt32(hp, false);
          const comp = bytes[hp + 18];
          const dataOff = hp + 19;
          let pixels: Uint8Array | null = null;
          if (comp === 0 && dataOff + w * h <= brushEnd) {
            pixels = bytes.slice(dataOff, dataOff + w * h);
          } else if (comp === 1) {
            const dec = decodePackBitsRLE(bytes, dataOff, h, w);
            if (dec) pixels = dec.data;
          }
          if (pixels) {
            out.push({
              id: uid('abr'),
              name: `${baseName} #${out.length + 1}`,
              sourceFormat: 'abr',
              tipDataUrl: maskCanvasToDataUrl(w, h, (idx) => pixels![idx]),
              spacing: 0.08,
              hardness: 0.72,
              grain: 22,
              followStroke: true,
              jitterAngle: 0.12,
              scatter: 0,
            });
          }
        }
        sp = brushEnd + ((4 - (brushLen % 4)) % 4);
      }
    }
    pos = secEnd + ((4 - (secSize % 4)) % 4);
  }
  return out;
}

/**
 * Extracts Krita .kpp preset XML metadata from tEXt, iTXt, or zTXt chunks
 * (spacing, hardness/fade, scatter, grain/texture, angle jitter, rotation follow, embedded PNG/GBR tip)
 * and builds a tintable brush tip preserving original Krita dynamics.
 */
async function decodeZlibChunkText(compBytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream !== 'undefined') {
    for (const fmt of ['deflate', 'deflate-raw'] as const) {
      try {
        const ds = new DecompressionStream(fmt);
        const writer = ds.writable.getWriter();
        writer.write(new Uint8Array(compBytes));
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        return new TextDecoder('utf-8').decode(buf);
      } catch {
        // try alternate deflate wrapper
      }
    }
  }
  return '';
}

async function parseKPPBrush(bytes: Uint8Array, fileName: string): Promise<CustomBrushTip | null> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8; // skip PNG signature
  let presetXml = '';
  while (pos + 12 <= bytes.length) {
    const len = dv.getUint32(pos, false);
    const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
    const chunkStart = pos + 8;
    const chunkEnd = Math.min(bytes.length, chunkStart + len);
    if (type === 'tEXt' || type === 'iTXt') {
      const txt = new TextDecoder('utf-8').decode(bytes.slice(chunkStart, chunkEnd));
      if (txt.includes('preset') || txt.includes('<Preset') || txt.includes('<param')) {
        presetXml = txt;
      }
    } else if (type === 'zTXt') {
      const chunkSlice = bytes.slice(chunkStart, chunkEnd);
      const nulIdx = chunkSlice.indexOf(0);
      if (nulIdx > 0 && nulIdx + 2 < chunkSlice.length) {
        const key = new TextDecoder('latin1').decode(chunkSlice.slice(0, nulIdx)).toLowerCase();
        if (key.includes('preset') || key.includes('krita')) {
          const decompressed = await decodeZlibChunkText(chunkSlice.slice(nulIdx + 2));
          if (decompressed.includes('<Preset') || decompressed.includes('<param')) {
            presetXml = decompressed;
          }
        }
      }
    }
    if (type === 'IEND') break;
    pos = chunkEnd + 4;
  }

  let name = fileName.replace(/\.kpp$/i, '');
  const lowerName = name.toLowerCase();
  const looksLikeInk = /ink|pen|gpen|fineliner|liner|nanquim/.test(lowerName);
  let spacing = looksLikeInk ? 0.045 : 0.07;
  let hardness = looksLikeInk ? 0.94 : 0.68;
  let grain = looksLikeInk ? 6 : 32;
  let scatter = 0;
  let jitterAngle = looksLikeInk ? 0.02 : 0.1;
  let followStroke = true;

  if (presetXml) {
    const nameMatch = /name="([^"]+)"/i.exec(presetXml);
    if (nameMatch?.[1]) name = nameMatch[1];

    const spacingMatch =
      /spacing="([0-9.]+)"/i.exec(presetXml) ||
      /name="spacing"[^>]*>([0-9.]+)</i.exec(presetXml);
    if (spacingMatch?.[1]) {
      const s = Number(spacingMatch[1]);
      if (Number.isFinite(s) && s > 0) spacing = Math.max(0.025, Math.min(0.45, s));
    }

    const fadeMatch =
      /(?:fade|hardness)="([0-9.]+)"/i.exec(presetXml) ||
      /name="(?:fade|hardness|Softness\/strength)"[^>]*>([0-9.]+)</i.exec(presetXml);
    if (fadeMatch?.[1]) {
      const f = Number(fadeMatch[1]);
      if (Number.isFinite(f)) hardness = Math.max(0.08, Math.min(0.99, f));
    }

    const scatterMatch =
      /name="Scatter\/strength"[^>]*>([0-9.]+)</i.exec(presetXml) ||
      /scatter="([0-9.]+)"/i.exec(presetXml);
    if (scatterMatch?.[1]) {
      const sc = Number(scatterMatch[1]);
      if (Number.isFinite(sc)) scatter = Math.max(0, Math.min(0.9, sc));
    }

    const texMatch =
      /name="Texture\/Pattern\/Strength"[^>]*>([0-9.]+)</i.exec(presetXml);
    if (texMatch?.[1]) {
      const tx = Number(texMatch[1]);
      if (Number.isFinite(tx)) grain = Math.max(0, Math.min(100, Math.round(tx * 100)));
    } else if (/Texture\/Pattern\/Enabled"[^>]*>true</i.test(presetXml)) {
      grain = 45;
    } else if (/paintopid="paintbrush"|pixelbrush/i.test(presetXml) && looksLikeInk) {
      grain = 0;
    }

    if (/name="Rotation\/Enabled"[^>]*>true</i.test(presetXml)) {
      followStroke = /Drawing angle|RotationSensor/i.test(presetXml) || followStroke;
      const rotStrMatch = /name="Rotation\/strength"[^>]*>([0-9.]+)</i.exec(presetXml);
      if (rotStrMatch?.[1]) {
        jitterAngle = Math.max(0.04, Math.min(Math.PI, Number(rotStrMatch[1]) * 1.6));
      }
    }

    // Check if Krita embedded a base64 brush tip PNG inside XML
    const b64Match = /brush_definition[^>]*>([^<]+)</i.exec(presetXml) || /<!\[CDATA\[([\s\S]+?)\]\]>/i.exec(presetXml);
    if (b64Match?.[1]?.includes('base64')) {
      const rawB64 = b64Match[1].replace(/.*base64,?/i, '').trim();
      if (rawB64.length > 32) {
        return {
          id: uid('kpp'),
          name,
          sourceFormat: 'kpp',
          tipDataUrl: `data:image/png;base64,${rawB64}`,
          spacing,
          hardness,
          grain,
          followStroke,
          jitterAngle,
          scatter,
        };
      }
    }
  }

  // Fallback: extract brush stamp silhouette from the KPP PNG image itself (soft edge mask preserving fine shapes)
  const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImage(objUrl);
    const tipDataUrl = imageToBrushMaskDataUrl(img, true);
    return {
      id: uid('kpp'),
      name,
      sourceFormat: 'kpp',
      tipDataUrl,
      spacing,
      hardness,
      grain,
      followStroke,
      jitterAngle,
      scatter,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function parseZipEntries(bytes: Uint8Array): Promise<{ name: string; data: Uint8Array }[]> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const results: { name: string; data: Uint8Array }[] = [];
  let pos = 0;
  while (pos + 30 <= bytes.length) {
    if (dv.getUint32(pos, true) !== 0x04034b50) {
      pos++;
      continue;
    }
    const compMethod = dv.getUint16(pos + 8, true);
    const compSize = dv.getUint32(pos + 18, true);
    const nameLen = dv.getUint16(pos + 26, true);
    const extraLen = dv.getUint16(pos + 28, true);
    const nameBytes = bytes.slice(pos + 30, pos + 30 + nameLen);
    const entryName = new TextDecoder('utf-8').decode(nameBytes);
    const dataStart = pos + 30 + nameLen + extraLen;
    const dataEnd = Math.min(bytes.length, dataStart + compSize);
    if (compSize > 0 && dataEnd <= bytes.length) {
      const slice = bytes.slice(dataStart, dataEnd);
      if (compMethod === 0) {
        results.push({ name: entryName, data: slice });
      } else if (compMethod === 8 && typeof DecompressionStream !== 'undefined') {
        try {
          const ds = new DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          writer.write(new Uint8Array(slice));
          writer.close();
          const buf = await new Response(ds.readable).arrayBuffer();
          results.push({ name: entryName, data: new Uint8Array(buf) });
        } catch {
          // skip unreadable entry
        }
      }
    }
    pos = Math.max(pos + 30, dataEnd);
  }
  return results;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function imageToBrushMaskDataUrl(img: HTMLImageElement, radialMaskCenter = false): string {
  const w = Math.min(256, Math.max(16, img.width));
  const h = Math.min(256, Math.max(16, img.height));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;

  // Check if image already has real transparency
  let transparentPx = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 245) transparentPx++;
  }
  const hasAlpha = transparentPx > (w * h) * 0.06;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      let alpha = hasAlpha
        ? d[idx + 3]
        : Math.max(0, 255 - (d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114));
      if (radialMaskCenter) {
        const dx = (x - w / 2) / (w / 2);
        const dy = (y - h / 2) / (h / 2);
        const dist = Math.hypot(dx, dy);
        if (dist > 0.78) {
          alpha *= Math.max(0, 1 - (dist - 0.78) / 0.22);
        }
      }
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha)));
    }
  }
  ctx.putImageData(im, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Main entrypoint: imports Krita (.kpp, .bundle), GIMP/Krita (.gbr), Photoshop (.abr), or PNG/JPG/WebP brush stamps.
 */
export async function importBrushFile(file: File): Promise<CustomBrushTip[]> {
  const lower = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  if (lower.endsWith('.gbr')) {
    const b = parseGBRBrush(bytes, file.name);
    return b ? [b] : [];
  }
  if (lower.endsWith('.abr')) {
    return parseABRBrushes(bytes, file.name);
  }
  if (lower.endsWith('.kpp')) {
    const b = await parseKPPBrush(bytes, file.name);
    return b ? [b] : [];
  }
  if (lower.endsWith('.bundle') || lower.endsWith('.zip')) {
    const entries = await parseZipEntries(bytes);
    const out: CustomBrushTip[] = [];
    for (const ent of entries) {
      const el = ent.name.toLowerCase();
      if (el.endsWith('.kpp')) {
        const b = await parseKPPBrush(ent.data, ent.name.split('/').pop() || 'preset.kpp');
        if (b) out.push({ ...b, sourceFormat: 'bundle' });
      } else if (el.endsWith('.gbr')) {
        const b = parseGBRBrush(ent.data, ent.name.split('/').pop() || 'brush.gbr');
        if (b) out.push({ ...b, sourceFormat: 'bundle' });
      } else if (el.endsWith('.png') && el.includes('brush')) {
        const blob = new Blob([new Uint8Array(ent.data)], { type: 'image/png' });
        const url = URL.createObjectURL(blob);
        try {
          const img = await loadImage(url);
          out.push({
            id: uid('bnd'),
            name: (ent.name.split('/').pop() || 'tip').replace(/\.png$/i, ''),
            sourceFormat: 'bundle',
            tipDataUrl: imageToBrushMaskDataUrl(img, false),
            spacing: 0.08,
            hardness: 0.72,
            grain: 25,
            followStroke: true,
            jitterAngle: 0.08,
            scatter: 0,
          });
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (out.length >= 24) break;
    }
    return out;
  }

  // PNG / JPG / WebP image brush stamp
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return [
      {
        id: uid('pngb'),
        name: file.name.replace(/\.[^.]+$/, ''),
        sourceFormat: 'png',
        tipDataUrl: imageToBrushMaskDataUrl(img, false),
        spacing: 0.08,
        hardness: 0.72,
        grain: 25,
        followStroke: true,
        jitterAngle: 0.08,
        scatter: 0,
      },
    ];
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function importBrushFiles(files: FileList | File[]): Promise<CustomBrushTip[]> {
  const arr = Array.from(files);
  const all: CustomBrushTip[] = [];
  for (const f of arr) {
    try {
      const tips = await importBrushFile(f);
      all.push(...tips);
    } catch {
      // skip invalid file
    }
  }
  return all;
}

/**
 * Captures any drawn canvas region (stroke, hatching, motif, or screentone tile)
 * into a persistent CustomBrushTip stored in memory/localStorage and usable in Raster & Vector brushes.
 */
export function captureCanvasAsCustomBrush(
  sourceCanvas: HTMLCanvasElement,
  name: string,
  category: 'brush' | 'screentone' = 'brush',
  cropRect?: { x: number; y: number; w: number; h: number } | null
): CustomBrushTip | null {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const rx = cropRect ? Math.max(0, Math.floor(cropRect.x)) : 0;
  const ry = cropRect ? Math.max(0, Math.floor(cropRect.y)) : 0;
  const rw = cropRect ? Math.max(2, Math.min(sw - rx, Math.floor(cropRect.w))) : sw;
  const rh = cropRect ? Math.max(2, Math.min(sh - ry, Math.floor(cropRect.h))) : sh;
  if (rw < 2 || rh < 2) return null;

  const sctx = sourceCanvas.getContext('2d');
  if (!sctx) return null;
  const srcData = sctx.getImageData(rx, ry, rw, rh);
  const d = srcData.data;

  // Detect whether pixels have real alpha or are opaque on white paper
  let transparentCount = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 245) transparentCount++;
  }
  const hasTransparency = transparentCount > rw * rh * 0.04;

  // Compute tight bounding box of non-empty ink (unless explicit screentone tile crop was given)
  let minX = rw;
  let minY = rh;
  let maxX = -1;
  let maxY = -1;
  if (category === 'screentone' && cropRect) {
    minX = 0;
    minY = 0;
    maxX = rw - 1;
    maxY = rh - 1;
  } else {
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const idx = (y * rw + x) * 4;
        const a = hasTransparency
          ? d[idx + 3]
          : Math.max(0, 255 - (d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114));
        if (a > 12) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = category === 'screentone' ? 0 : 2;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(rw - 1, maxX + pad);
  maxY = Math.min(rh - 1, maxY + pad);

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const targetMax = category === 'screentone' ? 192 : 160;
  const scale = Math.min(1, targetMax / Math.max(bw, bh));
  const outW = Math.max(8, Math.round(bw * scale));
  const outH = Math.max(8, Math.round(bh * scale));

  // Build clean white alpha mask on temporary canvas
  const rawMask = document.createElement('canvas');
  rawMask.width = bw;
  rawMask.height = bh;
  const rctx = rawMask.getContext('2d')!;
  const outImg = rctx.createImageData(bw, bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const sIdx = ((minY + y) * rw + (minX + x)) * 4;
      const dIdx = (y * bw + x) * 4;
      const alpha = hasTransparency
        ? d[sIdx + 3]
        : Math.max(0, 255 - (d[sIdx] * 0.299 + d[sIdx + 1] * 0.587 + d[sIdx + 2] * 0.114));
      outImg.data[dIdx] = 255;
      outImg.data[dIdx + 1] = 255;
      outImg.data[dIdx + 2] = 255;
      outImg.data[dIdx + 3] = Math.max(0, Math.min(255, Math.round(alpha)));
    }
  }
  rctx.putImageData(outImg, 0, 0);

  const finalCanvas = document.createElement('canvas');
  if (category === 'screentone') {
    finalCanvas.width = outW;
    finalCanvas.height = outH;
    const fctx = finalCanvas.getContext('2d')!;
    fctx.drawImage(rawMask, 0, 0, outW, outH);
  } else {
    // Square centered brush tip so rotation & scaling behave uniformly
    const sq = Math.max(outW, outH);
    finalCanvas.width = sq;
    finalCanvas.height = sq;
    const fctx = finalCanvas.getContext('2d')!;
    fctx.drawImage(rawMask, (sq - outW) / 2, (sq - outH) / 2, outW, outH);
  }

  return {
    id: uid(category === 'screentone' ? 'tone' : 'cap'),
    name: name.trim() || (category === 'screentone' ? 'Retícula Capturada' : 'Traço Capturado'),
    sourceFormat: 'captured',
    category,
    tipDataUrl: finalCanvas.toDataURL('image/png'),
    spacing: category === 'screentone' ? 0.12 : 0.06,
    hardness: 0.9,
    grain: category === 'screentone' ? 0 : 12,
    followStroke: category !== 'screentone',
    jitterAngle: 0,
    scatter: 0,
  };
}

