export interface ExportableLayerInput {
  name: string;
  visible: boolean;
  opacity: number; // 0..1
  blendMode: 'source-over' | 'multiply';
  canvas: HTMLCanvasElement;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

async function canvasToBlobSafe(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, quality));
  if (blob) return blob;
  const dataUrl = canvas.toDataURL(mime, quality);
  const resp = await fetch(dataUrl);
  return await resp.blob();
}

function normalizeLayerCanvas(src: HTMLCanvasElement, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

// CRC-32 table for PNG pHYs & ZIP / .ORA builder
let crcTable: Uint32Array | null = null;
function getCrcTable(): Uint32Array {
  if (crcTable) return crcTable;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  crcTable = t;
  return t;
}

function crc32(data: Uint8Array): number {
  const table = getCrcTable();
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Injects an exact PNG pHYs chunk right after IHDR so Photoshop, Krita, Clip Studio Paint,
 * and print/contest validators read the exact DPI (e.g. 300 DPI or 600 DPI).
 */
export function injectPngDpiChunk(pngBytes: Uint8Array, dpi = 300): Uint8Array {
  if (pngBytes.length < 33) return pngBytes;
  const pxPerMeter = Math.max(1, Math.round(dpi / 0.0254));
  const chunk = new Uint8Array(21); // 4 len + 4 type + 9 data + 4 crc
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9, false);
  chunk[4] = 112; // 'p'
  chunk[5] = 72;  // 'H'
  chunk[6] = 89;  // 'Y'
  chunk[7] = 115; // 's'
  dv.setUint32(8, pxPerMeter, false);
  dv.setUint32(12, pxPerMeter, false);
  chunk[16] = 1; // unit = meters
  const crcVal = crc32(chunk.subarray(4, 17));
  dv.setUint32(17, crcVal, false);

  const out = new Uint8Array(pngBytes.length + chunk.length);
  out.set(pngBytes.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(pngBytes.subarray(33), 33 + chunk.length);
  return out;
}

export async function exportCanvasWithDpi(
  canvas: HTMLCanvasElement,
  fmt: 'png' | 'webp',
  dpi: number,
  filename: string
) {
  if (fmt === 'webp') {
    const blob = await canvasToBlobSafe(canvas, 'image/webp', 0.96);
    downloadBlob(blob, filename);
    return;
  }
  const blob = await canvasToBlobSafe(canvas, 'image/png');
  const raw = new Uint8Array(await blob.arrayBuffer());
  const tagged = injectPngDpiChunk(raw, dpi);
  downloadBlob(new Blob([new Uint8Array(tagged)], { type: 'image/png' }), filename);
}

/**
 * Generates a standard 8-bit RGBA uncompressed Adobe Photoshop (.PSD) binary file
 * preserving every layer (name, visibility, opacity, blendMode) + ResolutionInfo (DPI) + flattened composite.
 * Opens cleanly with exact DPI & layers in Krita, Photoshop, Clip Studio Paint, GIMP, and Photopea.
 */
export function exportLayersToPSD(
  width: number,
  height: number,
  layers: ExportableLayerInput[],
  filename = 'kuroi_arte.psd',
  dpi = 300
) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const safeDpi = Math.max(72, Math.min(1200, Math.round(dpi || 300)));
  const pxCount = w * h;
  const planeSize = 2 + pxCount; // uint16 compression=0 + raw bytes

  // Prepare layer rgba buffers + flattened composite
  const compCanvas = document.createElement('canvas');
  compCanvas.width = w;
  compCanvas.height = h;
  const compCtx = compCanvas.getContext('2d')!;
  compCtx.fillStyle = '#ffffff';
  compCtx.fillRect(0, 0, w, h);

  const enc = new TextEncoder();
  const prepared = layers.map((ly) => {
    if (ly.visible) {
      compCtx.save();
      compCtx.globalAlpha = ly.opacity;
      compCtx.globalCompositeOperation = ly.blendMode;
      compCtx.drawImage(ly.canvas, 0, 0, w, h);
      compCtx.restore();
    }
    const rgba = normalizeLayerCanvas(ly.canvas, w, h);
    const nameBytes = enc.encode(ly.name.slice(0, 250) || 'Camada');
    const pascalLen = 1 + nameBytes.length;
    const paddedNameLen = Math.ceil(pascalLen / 4) * 4;
    const extraDataLen = 4 + 4 + paddedNameLen; // mask(4) + blendingRanges(4) + pascalName
    return { ...ly, rgba, nameBytes, paddedNameLen, extraDataLen };
  });

  const compositeRgba = compCtx.getImageData(0, 0, w, h).data;

  // Compute exact byte sizes
  const imageResourcesLen = 28; // '8BIM'(4) + 0x03ED(2) + emptyNamePad(2) + len16(4) + ResolutionInfo(16)
  const layerRecordsSize = prepared.reduce((acc, ly) => {
    return acc + 16 + 2 + 4 * 6 + 4 + 4 + 4 + 4 + ly.extraDataLen;
  }, 0);
  const allLayersChannelDataSize = prepared.length * 4 * planeSize;
  const rawLayerInfoLen = 2 + layerRecordsSize + allLayersChannelDataSize;
  const layerInfoPad = rawLayerInfoLen % 2;
  const layerInfoLen = rawLayerInfoLen + layerInfoPad;
  const layerAndMaskLen = 4 + layerInfoLen + 4; // layerInfoLen field + layerInfo + globalLayerMask(4)
  const compositeSectionSize = 2 + 4 * pxCount;

  const totalSize = 26 + 4 + 4 + imageResourcesLen + 4 + layerAndMaskLen + compositeSectionSize;
  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const dv = new DataView(buf);
  let pos = 0;

  const writeStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes[pos++] = s.charCodeAt(i);
  };
  const writeU8 = (v: number) => {
    bytes[pos++] = v & 0xff;
  };
  const writeU16 = (v: number) => {
    dv.setUint16(pos, v, false);
    pos += 2;
  };
  const writeI16 = (v: number) => {
    dv.setInt16(pos, v, false);
    pos += 2;
  };
  const writeU32 = (v: number) => {
    dv.setUint32(pos, v, false);
    pos += 4;
  };
  const writeI32 = (v: number) => {
    dv.setInt32(pos, v, false);
    pos += 4;
  };

  // 1. File Header (26 bytes)
  writeStr('8BPS');
  writeU16(1); // version
  pos += 6; // reserved zeros
  writeU16(4); // RGBA channels
  writeU32(h);
  writeU32(w);
  writeU16(8); // depth 8-bit
  writeU16(3); // RGB color mode

  // 2. Color Mode Data (empty)
  writeU32(0);

  // 3. Image Resources: ResolutionInfo (0x03ED) so contests & Krita/PS read exact 300/600 DPI
  writeU32(imageResourcesLen);
  writeStr('8BIM');
  writeU16(0x03ed);
  writeU16(0); // empty Pascal name + 1 pad byte
  writeU32(16);
  const dpiFixed = Math.round(safeDpi * 65536);
  writeU32(dpiFixed); // hRes (16.16 fixed)
  writeU16(1); // hResUnit = pixels/inch
  writeU16(2); // widthUnit = cm
  writeU32(dpiFixed); // vRes (16.16 fixed)
  writeU16(1); // vResUnit = pixels/inch
  writeU16(2); // heightUnit = cm

  // 4. Layer and Mask Information Section
  writeU32(layerAndMaskLen);
  writeU32(layerInfoLen);
  writeI16(prepared.length);

  // Layer records (bottom -> top)
  const channelIds = [0, 1, 2, -1];
  for (const ly of prepared) {
    writeI32(0); // top
    writeI32(0); // left
    writeI32(h); // bottom
    writeI32(w); // right
    writeU16(4); // 4 channels
    for (const cid of channelIds) {
      writeI16(cid);
      writeU32(planeSize);
    }
    writeStr('8BIM');
    writeStr(ly.blendMode === 'multiply' ? 'mul ' : 'norm');
    writeU8(Math.max(0, Math.min(255, Math.round(ly.opacity * 255))));
    writeU8(0); // clipping
    writeU8(ly.visible ? 0 : 2); // bit 1 set = invisible in PSD
    writeU8(0); // filler
    writeU32(ly.extraDataLen);
    writeU32(0); // layer mask data length
    writeU32(0); // layer blending ranges length
    writeU8(ly.nameBytes.length);
    bytes.set(ly.nameBytes, pos);
    pos += ly.nameBytes.length;
    const padCount = ly.paddedNameLen - (1 + ly.nameBytes.length);
    pos += padCount;
  }

  // Layer channel image data (planar R, G, B, A per layer)
  for (const ly of prepared) {
    const rgba = ly.rgba;
    for (let ch = 0; ch < 4; ch++) {
      writeU16(0); // raw uncompressed
      for (let i = 0; i < pxCount; i++) {
        bytes[pos++] = rgba[i * 4 + ch];
      }
    }
  }

  if (layerInfoPad) writeU8(0);
  writeU32(0); // Global Layer Mask Info length = 0

  // 5. Merged Composite Image Data (planar R, G, B, A)
  writeU16(0); // raw uncompressed
  for (let ch = 0; ch < 4; ch++) {
    for (let i = 0; i < pxCount; i++) {
      bytes[pos++] = compositeRgba[i * 4 + ch];
    }
  }

  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), filename);
}

function buildStoredZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const ent of entries) {
    const nameBytes = enc.encode(ent.name);
    const crc = crc32(ent.data);
    const size = ent.data.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(lh.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(6, 0, true);
    ldv.setUint16(8, 0, true); // store (required for mimetype & crisp lossless PNGs)
    ldv.setUint32(14, crc, true);
    ldv.setUint32(18, size, true);
    ldv.setUint32(22, size, true);
    ldv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, ent.data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, size, true);
    cdv.setUint32(24, size, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

async function canvasToPngBytes(canvas: HTMLCanvasElement, w: number, h: number, dpi = 300): Promise<Uint8Array> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(canvas, 0, 0, w, h);
  const blob = await canvasToBlobSafe(c, 'image/png');
  const raw = new Uint8Array(await blob.arrayBuffer());
  return injectPngDpiChunk(raw, dpi);
}

/**
 * Generates an OpenRaster (.ORA) archive preserving lossless PNG layers, names, opacity, blend modes, and DPI.
 * Native open format opened directly by Krita, GIMP, MyPaint, and FireAlpaca.
 */
export async function exportLayersToORA(
  width: number,
  height: number,
  layers: ExportableLayerInput[],
  filename = 'kuroi_krita_camadas.ora',
  dpi = 300
) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const safeDpi = Math.max(72, Math.min(1200, Math.round(dpi || 300)));
  const enc = new TextEncoder();

  const compCanvas = document.createElement('canvas');
  compCanvas.width = w;
  compCanvas.height = h;
  const compCtx = compCanvas.getContext('2d')!;
  compCtx.fillStyle = '#ffffff';
  compCtx.fillRect(0, 0, w, h);

  const entries: { name: string; data: Uint8Array }[] = [
    { name: 'mimetype', data: enc.encode('image/openraster') },
  ];

  // ORA stack.xml lists top layer FIRST
  const topToBottom = [...layers].reverse();
  const stackLines: string[] = [];

  for (let i = 0; i < layers.length; i++) {
    const ly = layers[i];
    if (ly.visible) {
      compCtx.save();
      compCtx.globalAlpha = ly.opacity;
      compCtx.globalCompositeOperation = ly.blendMode;
      compCtx.drawImage(ly.canvas, 0, 0, w, h);
      compCtx.restore();
    }
    const pngBytes = await canvasToPngBytes(ly.canvas, w, h, safeDpi);
    entries.push({ name: `data/layer_${i}.png`, data: pngBytes });
  }

  for (let rev = 0; rev < topToBottom.length; rev++) {
    const origIdx = layers.length - 1 - rev;
    const ly = topToBottom[rev];
    const safeName = (ly.name || `Camada ${origIdx + 1}`).replace(/["&<>]/g, '');
    const compOp = ly.blendMode === 'multiply' ? 'svg:multiply' : 'svg:src-over';
    stackLines.push(
      `    <layer name="${safeName}" src="data/layer_${origIdx}.png" x="0" y="0" opacity="${ly.opacity.toFixed(
        2
      )}" visibility="${ly.visible ? 'visible' : 'hidden'}" composite-op="${compOp}" />`
    );
  }

  const stackXml = `<?xml version="1.0" encoding="UTF-8"?>\n<image version="0.0.5" w="${w}" h="${h}" xres="${safeDpi}" yres="${safeDpi}">\n  <stack>\n${stackLines.join(
    '\n'
  )}\n  </stack>\n</image>`;
  entries.push({ name: 'stack.xml', data: enc.encode(stackXml) });

  const mergedBytes = await canvasToPngBytes(compCanvas, w, h, safeDpi);
  entries.push({ name: 'mergedimage.png', data: mergedBytes });

  const tw = Math.min(256, w);
  const th = Math.max(1, Math.round((tw * h) / w));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = tw;
  thumbCanvas.height = th;
  thumbCanvas.getContext('2d')!.drawImage(compCanvas, 0, 0, tw, th);
  const thumbBytes = await canvasToPngBytes(thumbCanvas, tw, th, safeDpi);
  entries.push({ name: 'Thumbnails/thumbnail.png', data: thumbBytes });

  const zipBytes = buildStoredZip(entries);
  downloadBlob(new Blob([new Uint8Array(zipBytes)], { type: 'application/openraster' }), filename);
}

/**
 * Bundles every animation frame as an individual lossless PNG (with embedded pHYs DPI metadata)
 * inside a clean stored .ZIP archive so artists can export all frames separately in one click.
 */
export async function exportPngSequenceZip(
  frames: { name: string; canvas: HTMLCanvasElement }[],
  zipFilename = 'kuroi_animacao_quadros.zip',
  dpi = 300
) {
  const safeDpi = Math.max(72, Math.min(1200, Math.round(dpi || 300)));
  const entries: { name: string; data: Uint8Array }[] = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const bytes = await canvasToPngBytes(f.canvas, f.canvas.width, f.canvas.height, safeDpi);
    entries.push({ name: f.name, data: bytes });
  }
  const zipBytes = buildStoredZip(entries);
  downloadBlob(new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }), zipFilename);
}

