import type {
  GradCamHotspot,
  LesionCode,
  LesionSegmentationItem,
  PreprocessingOptions,
  PreprocessingOutputs,
  QualityMetrics,
  QualityVerdict,
} from '../types/screening';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Real pixel-level retinal image quality assessment:
 * 1. Detects retinal ROI foreground against dark fundus aperture
 * 2. Computes 2D Laplacian variance over retinal ROI for blur detection
 * 3. Measures mean luminance, underexposure, overexposure, and quadrant uniformity
 * 4. Evaluates Field-of-View (FOV) completeness
 */
export async function assessRetinalImageQuality(imageSrc: string): Promise<QualityMetrics> {
  const img = await loadImage(imageSrc);
  const analysisSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = analysisSize;
  canvas.height = analysisSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, 0, 0, analysisSize, analysisSize);
  const { data } = ctx.getImageData(0, 0, analysisSize, analysisSize);

  const luma = new Float32Array(analysisSize * analysisSize);
  const isRetina = new Uint8Array(analysisSize * analysisSize);

  let retinaCount = 0;
  let lumaSum = 0;
  let underCount = 0;
  let overCount = 0;

  let minX = analysisSize;
  let maxX = 0;
  let minY = analysisSize;
  let maxY = 0;

  const quadSum = [0, 0, 0, 0];
  const quadCount = [0, 0, 0, 0];

  for (let y = 0; y < analysisSize; y++) {
    for (let x = 0; x < analysisSize; x++) {
      const idx = y * analysisSize + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
      luma[idx] = yVal;

      // Retinal foreground mask: non-black aperture pixels
      if (r + g + b > 28) {
        isRetina[idx] = 1;
        retinaCount++;
        lumaSum += yVal;
        if (yVal < 40) underCount++;
        if (yVal > 228) overCount++;

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const qx = x < analysisSize / 2 ? 0 : 1;
        const qy = y < analysisSize / 2 ? 0 : 2;
        const q = qx + qy;
        quadSum[q] += yVal;
        quadCount[q]++;
      }
    }
  }

  const totalPixels = analysisSize * analysisSize;
  const fovCoverageRatio = retinaCount / totalPixels;

  // Compute 2D Laplacian variance strictly inside the retinal ROI (skipping outer edge border)
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;

  for (let y = 2; y < analysisSize - 2; y++) {
    for (let x = 2; x < analysisSize - 2; x++) {
      const idx = y * analysisSize + x;
      if (
        isRetina[idx] &&
        isRetina[idx - 1] &&
        isRetina[idx + 1] &&
        isRetina[idx - analysisSize] &&
        isRetina[idx + analysisSize]
      ) {
        const lap =
          luma[idx - 1] +
          luma[idx + 1] +
          luma[idx - analysisSize] +
          luma[idx + analysisSize] -
          4 * luma[idx];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const blurScore = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  const meanLuminance = retinaCount > 0 ? lumaSum / retinaCount : 0;
  const underexposedRatio = retinaCount > 0 ? underCount / retinaCount : 1;
  const overexposedRatio = retinaCount > 0 ? overCount / retinaCount : 0;

  const quadMeans = quadSum.map((s, i) => (quadCount[i] > 20 ? s / quadCount[i] : meanLuminance));
  const avgQuad = quadMeans.reduce((a, b) => a + b, 0) / 4;
  const quadVar = quadMeans.reduce((acc, v) => acc + (v - avgQuad) ** 2, 0) / 4;
  const quadStd = Math.sqrt(quadVar);
  const illuminationUniformity = Math.max(0, Math.min(1, 1 - quadStd / 65));

  const roiWidthRatio = retinaCount > 0 ? (maxX - minX) / analysisSize : 0;
  const roiHeightRatio = retinaCount > 0 ? (maxY - minY) / analysisSize : 0;
  const isIncompleteFov =
    fovCoverageRatio < 0.34 || roiWidthRatio < 0.52 || roiHeightRatio < 0.52;

  const issues: string[] = [];
  let blurStatus: QualityMetrics['blurStatus'] = 'Sharp';
  if (blurScore < 22) {
    blurStatus = 'Severe Blur';
    issues.push(`Severe defocus / motion blur detected (Laplacian variance ${blurScore.toFixed(1)} < 22.0)`);
  } else if (blurScore < 48) {
    blurStatus = 'Mild Blur';
    issues.push(`Mild optical blur detected (Laplacian variance ${blurScore.toFixed(1)} < 48.0)`);
  }

  if (underexposedRatio > 0.28 || meanLuminance < 68) {
    issues.push(
      `Underexposure / poor illumination (${(underexposedRatio * 100).toFixed(1)}% dark retinal pixels, mean luminance ${meanLuminance.toFixed(0)}/255)`
    );
  }
  if (overexposedRatio > 0.14 || meanLuminance > 195) {
    issues.push(
      `Overexposure / specular glare (${(overexposedRatio * 100).toFixed(1)}% saturated retinal pixels)`
    );
  }
  if (illuminationUniformity < 0.62) {
    issues.push(
      `Uneven quadrant illumination / shadowing artifact (uniformity ${(illuminationUniformity * 100).toFixed(0)}%)`
    );
  }
  if (isIncompleteFov) {
    issues.push(
      `Incomplete or clipped retinal field of view (${(fovCoverageRatio * 100).toFixed(1)}% usable aperture coverage)`
    );
  }

  let verdict: QualityVerdict = 'Good Quality';
  if (
    blurStatus === 'Severe Blur' ||
    underexposedRatio > 0.36 ||
    overexposedRatio > 0.22 ||
    meanLuminance < 56 ||
    fovCoverageRatio < 0.26 ||
    issues.length >= 2
  ) {
    verdict = 'Poor Quality';
  } else if (issues.length === 1 || blurStatus === 'Mild Blur' || illuminationUniformity < 0.72) {
    verdict = 'Acceptable Quality';
  }

  let guidance =
    'Retinal vessels, optic disc margin, and macular field exhibit clear focus and balanced illumination. Suitable for downstream preprocessing and DR screening.';
  if (verdict === 'Acceptable Quality') {
    guidance =
      'Image meets minimum screening quality with minor illumination or focus variance. Apply CLAHE contrast enhancement and verify lesion overlays carefully.';
  } else if (verdict === 'Poor Quality') {
    guidance =
      'Image quality is insufficient for reliable DR grading. Please recapture with proper pupil dilation, centered fundus alignment, and clean lens optics before screening.';
  }

  return {
    verdict,
    blurScore: Number(blurScore.toFixed(2)),
    blurStatus,
    meanLuminance: Number(meanLuminance.toFixed(1)),
    underexposedRatio: Number(underexposedRatio.toFixed(3)),
    overexposedRatio: Number(overexposedRatio.toFixed(3)),
    illuminationUniformity: Number(illuminationUniformity.toFixed(3)),
    fovCoverageRatio: Number(fovCoverageRatio.toFixed(3)),
    isIncompleteFov,
    issues,
    guidance,
    canProceedAutomatically: verdict !== 'Poor Quality',
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
  };
}

/**
 * Tile-based Contrast Limited Adaptive Histogram Equalization (CLAHE)
 * implemented on raw pixel channels with bilinear tile interpolation.
 */
function applyClaheToChannel(
  channel: Uint8ClampedArray,
  width: number,
  height: number,
  gridSize: number,
  clipLimitFactor: number
): Uint8ClampedArray {
  const tileW = Math.max(1, Math.floor(width / gridSize));
  const tileH = Math.max(1, Math.floor(height / gridSize));
  const bins = 256;

  // Build clipped & normalized LUT for each tile
  const luts: Uint8Array[][] = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => new Uint8Array(bins))
  );

  for (let gy = 0; gy < gridSize; gy++) {
    const y0 = gy * tileH;
    const y1 = gy === gridSize - 1 ? height : (gy + 1) * tileH;
    for (let gx = 0; gx < gridSize; gx++) {
      const x0 = gx * tileW;
      const x1 = gx === gridSize - 1 ? width : (gx + 1) * tileW;

      const hist = new Float64Array(bins);
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          hist[channel[y * width + x]]++;
          count++;
        }
      }

      if (count === 0) continue;

      const clipThreshold = Math.max(1, (clipLimitFactor * count) / bins);
      let excess = 0;
      for (let i = 0; i < bins; i++) {
        if (hist[i] > clipThreshold) {
          excess += hist[i] - clipThreshold;
          hist[i] = clipThreshold;
        }
      }

      const redistrib = excess / bins;
      for (let i = 0; i < bins; i++) {
        hist[i] += redistrib;
      }

      let cdf = 0;
      const lut = luts[gy][gx];
      for (let i = 0; i < bins; i++) {
        cdf += hist[i];
        lut[i] = Math.min(255, Math.max(0, Math.round((cdf / count) * 255)));
      }
    }
  }

  // Bilinear interpolation across tile centers
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const fy = (y + 0.5) / tileH - 0.5;
    const gy0 = Math.max(0, Math.min(gridSize - 1, Math.floor(fy)));
    const gy1 = Math.max(0, Math.min(gridSize - 1, gy0 + 1));
    const wy = Math.max(0, Math.min(1, fy - gy0));

    for (let x = 0; x < width; x++) {
      const fx = (x + 0.5) / tileW - 0.5;
      const gx0 = Math.max(0, Math.min(gridSize - 1, Math.floor(fx)));
      const gx1 = Math.max(0, Math.min(gridSize - 1, gx0 + 1));
      const wx = Math.max(0, Math.min(1, fx - gx0));

      const v = channel[y * width + x];
      const v00 = luts[gy0][gx0][v];
      const v10 = luts[gy0][gx1][v];
      const v01 = luts[gy1][gx0][v];
      const v11 = luts[gy1][gx1][v];

      const top = v00 * (1 - wx) + v10 * wx;
      const bot = v01 * (1 - wx) + v11 * wx;
      out[y * width + x] = Math.round(top * (1 - wy) + bot * wy);
    }
  }
  return out;
}

/**
 * Real retinal preprocessing pipeline:
 * 1. Retinal-region ROI cropping (removes excess black border)
 * 2. Target resizing (224x224 or 512x512)
 * 3. CLAHE contrast enhancement (Green-channel emphasis or RGB-luminance)
 * 4. Channel normalization (mean/std stats & standardized visualization)
 * 5. Training augmentation previews (rotation + flip)
 */
export async function preprocessRetinalImage(
  imageSrc: string,
  options: PreprocessingOptions
): Promise<PreprocessingOutputs> {
  const img = await loadImage(imageSrc);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  // Step 1: Detect retinal ROI on a working canvas
  const detectW = Math.min(512, origW);
  const detectH = Math.round((origH / origW) * detectW);
  const workCanvas = document.createElement('canvas');
  workCanvas.width = detectW;
  workCanvas.height = detectH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  workCtx.drawImage(img, 0, 0, detectW, detectH);
  const workData = workCtx.getImageData(0, 0, detectW, detectH).data;

  let minX = detectW;
  let maxX = 0;
  let minY = detectH;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < detectH; y++) {
    for (let x = 0; x < detectW; x++) {
      const p = (y * detectW + x) * 4;
      if (workData[p] + workData[p + 1] + workData[p + 2] > 28) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const scaleX = origW / detectW;
  const scaleY = origH / detectH;
  const roiX = found ? Math.max(0, Math.floor(minX * scaleX)) : 0;
  const roiY = found ? Math.max(0, Math.floor(minY * scaleY)) : 0;
  const roiW = found ? Math.max(16, Math.ceil((maxX - minX) * scaleX)) : origW;
  const roiH = found ? Math.max(16, Math.ceil((maxY - minY) * scaleY)) : origH;

  // Step 2: Crop & resize to square targetSize
  const size = options.targetSize;
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = size;
  cropCanvas.height = size;
  const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true })!;
  cropCtx.fillStyle = '#000000';
  cropCtx.fillRect(0, 0, size, size);

  const squareSide = Math.max(roiW, roiH);
  const drawW = (roiW / squareSide) * size;
  const drawH = (roiH / squareSide) * size;
  const offsetX = (size - drawW) / 2;
  const offsetY = (size - drawH) / 2;
  cropCtx.drawImage(img, roiX, roiY, roiW, roiH, offsetX, offsetY, drawW, drawH);
  const croppedDataUrl = cropCanvas.toDataURL('image/png');

  // Step 3: CLAHE Contrast Enhancement
  const cropImgData = cropCtx.getImageData(0, 0, size, size);
  const px = cropImgData.data;
  const total = size * size;

  const rChan = new Uint8ClampedArray(total);
  const gChan = new Uint8ClampedArray(total);
  const bChan = new Uint8ClampedArray(total);
  const lumaChan = new Uint8ClampedArray(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    rChan[i] = px[p];
    gChan[i] = px[p + 1];
    bChan[i] = px[p + 2];
    lumaChan[i] = Math.round(0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2]);
  }

  const claheCanvas = document.createElement('canvas');
  claheCanvas.width = size;
  claheCanvas.height = size;
  const claheCtx = claheCanvas.getContext('2d')!;
  const claheOut = claheCtx.createImageData(size, size);

  if (options.channelMode === 'green-clahe') {
    const gEnh = applyClaheToChannel(
      gChan,
      size,
      size,
      options.claheGridSize,
      options.claheClipLimit
    );
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const mask = rChan[i] + gChan[i] + bChan[i] > 24 ? 1 : 0;
      if (!mask) {
        claheOut.data[p] = 0;
        claheOut.data[p + 1] = 0;
        claheOut.data[p + 2] = 0;
      } else {
        // Green-channel CLAHE blended with subtle luminance preservation for vessel/lesion salience
        const ratio = gChan[i] > 4 ? gEnh[i] / gChan[i] : 1;
        claheOut.data[p] = Math.min(255, Math.round(rChan[i] * (0.65 + 0.35 * ratio)));
        claheOut.data[p + 1] = gEnh[i];
        claheOut.data[p + 2] = Math.min(255, Math.round(bChan[i] * (0.65 + 0.35 * ratio)));
      }
      claheOut.data[p + 3] = 255;
    }
  } else {
    const lEnh = applyClaheToChannel(
      lumaChan,
      size,
      size,
      options.claheGridSize,
      options.claheClipLimit
    );
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const mask = rChan[i] + gChan[i] + bChan[i] > 24 ? 1 : 0;
      if (!mask) {
        claheOut.data[p] = 0;
        claheOut.data[p + 1] = 0;
        claheOut.data[p + 2] = 0;
      } else {
        const scale = lumaChan[i] > 4 ? lEnh[i] / lumaChan[i] : 1;
        claheOut.data[p] = Math.min(255, Math.round(rChan[i] * scale));
        claheOut.data[p + 1] = Math.min(255, Math.round(gChan[i] * scale));
        claheOut.data[p + 2] = Math.min(255, Math.round(bChan[i] * scale));
      }
      claheOut.data[p + 3] = 255;
    }
  }
  claheCtx.putImageData(claheOut, 0, 0);
  const claheDataUrl = claheCanvas.toDataURL('image/png');

  // Step 4: Normalization statistics & visual preview (zero-mean, unit-variance scaled to displayable [0..255])
  let sumR = 0,
    sumG = 0,
    sumB = 0;
  let activeCount = 0;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (claheOut.data[p] + claheOut.data[p + 1] + claheOut.data[p + 2] > 20) {
      sumR += claheOut.data[p] / 255;
      sumG += claheOut.data[p + 1] / 255;
      sumB += claheOut.data[p + 2] / 255;
      activeCount++;
    }
  }
  const n = Math.max(1, activeCount);
  const meanR = sumR / n;
  const meanG = sumG / n;
  const meanB = sumB / n;

  let varR = 0,
    varG = 0,
    varB = 0;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (claheOut.data[p] + claheOut.data[p + 1] + claheOut.data[p + 2] > 20) {
      varR += (claheOut.data[p] / 255 - meanR) ** 2;
      varG += (claheOut.data[p + 1] / 255 - meanG) ** 2;
      varB += (claheOut.data[p + 2] / 255 - meanB) ** 2;
    }
  }
  const stdR = Math.max(0.01, Math.sqrt(varR / n));
  const stdG = Math.max(0.01, Math.sqrt(varG / n));
  const stdB = Math.max(0.01, Math.sqrt(varB / n));

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const normCtx = normCanvas.getContext('2d')!;
  const normImg = normCtx.createImageData(size, size);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (claheOut.data[p] + claheOut.data[p + 1] + claheOut.data[p + 2] <= 20) {
      normImg.data[p] = 12;
      normImg.data[p + 1] = 18;
      normImg.data[p + 2] = 28;
    } else {
      const nr = (claheOut.data[p] / 255 - meanR) / stdR;
      const ng = (claheOut.data[p + 1] / 255 - meanG) / stdG;
      const nb = (claheOut.data[p + 2] / 255 - meanB) / stdB;
      normImg.data[p] = Math.min(255, Math.max(0, Math.round((nr * 0.25 + 0.5) * 255)));
      normImg.data[p + 1] = Math.min(255, Math.max(0, Math.round((ng * 0.25 + 0.5) * 255)));
      normImg.data[p + 2] = Math.min(255, Math.max(0, Math.round((nb * 0.25 + 0.5) * 255)));
    }
    normImg.data[p + 3] = 255;
  }
  normCtx.putImageData(normImg, 0, 0);
  const normalizedDataUrl = normCanvas.toDataURL('image/png');

  // Step 5: Training Augmentation Previews (Geometric Rotation +18deg & Horizontal Flip)
  const augRotCanvas = document.createElement('canvas');
  augRotCanvas.width = size;
  augRotCanvas.height = size;
  const augRotCtx = augRotCanvas.getContext('2d')!;
  augRotCtx.fillStyle = '#000000';
  augRotCtx.fillRect(0, 0, size, size);
  augRotCtx.translate(size / 2, size / 2);
  augRotCtx.rotate((18 * Math.PI) / 180);
  augRotCtx.drawImage(claheCanvas, -size / 2, -size / 2);
  const augmentedRotationDataUrl = augRotCanvas.toDataURL('image/png');

  const augFlipCanvas = document.createElement('canvas');
  augFlipCanvas.width = size;
  augFlipCanvas.height = size;
  const augFlipCtx = augFlipCanvas.getContext('2d')!;
  augFlipCtx.translate(size, 0);
  augFlipCtx.scale(-1, 1);
  augFlipCtx.drawImage(claheCanvas, 0, 0);
  const augmentedFlipDataUrl = augFlipCanvas.toDataURL('image/png');

  return {
    croppedDataUrl,
    claheDataUrl,
    normalizedDataUrl,
    augmentedRotationDataUrl,
    augmentedFlipDataUrl,
    roiBounds: { x: roiX, y: roiY, width: roiW, height: roiH },
    originalSize: { width: origW, height: origH },
    processedSize: { width: size, height: size },
    channelMeans: [Number(meanR.toFixed(3)), Number(meanG.toFixed(3)), Number(meanB.toFixed(3))],
    channelStds: [Number(stdR.toFixed(3)), Number(stdG.toFixed(3)), Number(stdB.toFixed(3))],
  };
}

/**
 * Generates an interactive Jet-colormap Grad-CAM overlay data URL for a given base size and hotspots.
 */
export function renderGradCamHeatmapDataUrl(
  size: number,
  hotspots: GradCamHotspot[]
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);

  if (hotspots.length === 0) {
    return canvas.toDataURL('image/png');
  }

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      // Circular fundus aperture mask
      const dxC = nx - 0.5;
      const dyC = ny - 0.5;
      if (dxC * dxC + dyC * dyC > 0.235) continue;

      let act = 0;
      for (const h of hotspots) {
        const dx = nx - h.x;
        const dy = ny - h.y;
        const val = h.intensity * Math.exp(-(dx * dx + dy * dy) / (2 * h.sigma * h.sigma));
        act = Math.max(act, val);
      }

      if (act < 0.12) continue;

      // Scientific Jet-like color ramp (Blue -> Cyan -> Yellow -> Red)
      const t = Math.min(1, Math.max(0, act));
      const r = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 3))));
      const g = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 2))));
      const b = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 1))));
      const alpha = Math.round(Math.min(215, t * 225));

      const p = (y * size + x) * 4;
      imgData.data[p] = r;
      imgData.data[p + 1] = g;
      imgData.data[p + 2] = b;
      imgData.data[p + 3] = alpha;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Generates an overlay mask data URL for active lesion classes (MA, HE, EX, CWS).
 */
export function renderLesionOverlayDataUrl(
  size: number,
  lesions: Record<LesionCode, LesionSegmentationItem>,
  visibleTypes: Record<LesionCode, boolean>
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const styles: Record<LesionCode, { fill: string; stroke: string }> = {
    MA: { fill: 'rgba(239, 68, 68, 0.42)', stroke: '#EF4444' },
    HE: { fill: 'rgba(159, 18, 57, 0.45)', stroke: '#FB7185' },
    EX: { fill: 'rgba(245, 158, 11, 0.45)', stroke: '#FBBF24' },
    CWS: { fill: 'rgba(6, 182, 212, 0.44)', stroke: '#22D3EE' },
  };

  (Object.keys(lesions) as LesionCode[]).forEach((code) => {
    if (!visibleTypes[code]) return;
    const item = lesions[code];
    const st = styles[code];
    item.blobs.forEach((blob) => {
      ctx.beginPath();
      ctx.ellipse(
        blob.x * size,
        blob.y * size,
        blob.rx * size,
        blob.ry * size,
        0,
        0,
        2 * Math.PI
      );
      ctx.fillStyle = st.fill;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, size * 0.004);
      ctx.strokeStyle = st.stroke;
      ctx.stroke();
    });
  });

  return canvas.toDataURL('image/png');
}
