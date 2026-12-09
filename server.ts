import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ExternalProxyPayload {
  externalApiUrl?: string;
  sampleId?: string;
  architecture?: 'EfficientNet-B1' | 'ViT-B/16' | 'ResNet50';
  lossFunction?: 'Focal Loss' | 'Cross-Entropy';
  imageBase64?: string;
  qualityVerdict?: string;
}

const DATASET_SPECS = [
  {
    id: 'aptos-2019',
    name: 'APTOS 2019 Blindness Detection',
    role: 'Primary DR Grading',
    totalImages: '3,662 training + 1,928 test fundus images',
    labelGranularity: '5-stage DR severity grade (0–4)',
    lesionAnnotations: [],
  },
  {
    id: 'fgadr',
    name: 'FGADR (Fine-Grained Annotated DR)',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '1,842 pixel-annotated fundus images',
    labelGranularity: '5-stage DR grade + pixel-level lesion masks',
    lesionAnnotations: ['MA', 'HE', 'EX', 'CWS', 'IRMA', 'NV'],
  },
  {
    id: 'idrid',
    name: 'IDRiD (Indian Diabetic Retinopathy Image Dataset)',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '81 pixel-segmented + 516 DR grading images',
    labelGranularity: 'Pixel-level lesion masks + DR & DME grades',
    lesionAnnotations: ['MA', 'HE', 'EX', 'CWS'],
  },
  {
    id: 'maples-dr',
    name: 'MAPLES-DR',
    role: 'Lesion-Aware Training & Validation',
    totalImages: '198 MESSIDOR-derived fundus images',
    labelGranularity: 'Multi-lesion & anatomical biomarker masks',
    lesionAnnotations: ['MA', 'HE', 'EX', 'CWS'],
  },
  {
    id: 'eyepacs',
    name: 'EyePACS / Kaggle DR',
    role: 'External Testing',
    totalImages: '35,126 train + 53,576 test fundus images',
    labelGranularity: '5-stage DR severity grade (0–4)',
    lesionAnnotations: [],
  },
];

async function forwardToExternalModel(
  baseUrl: string,
  endpoint: string,
  payload: unknown
) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cleanBase}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`External model server returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    const externalUrl = process.env.EXTERNAL_MODEL_API_URL || null;
    res.json({
      status: 'ok',
      service: 'Lesion-Aware Explainable AI DR Screening API',
      mode: externalUrl ? 'external-api' : 'demonstration',
      externalModelConnected: Boolean(externalUrl),
      endpoints: [
        '/api/screening/classify',
        '/api/screening/segment-lesions',
        '/api/screening/explain',
        '/api/datasets',
      ],
    });
  });

  app.get('/api/datasets', (_req, res) => {
    res.json({ datasets: DATASET_SPECS });
  });

  app.post('/api/screening/classify', async (req, res) => {
    const body = (req.body || {}) as ExternalProxyPayload;
    const targetUrl = body.externalApiUrl || process.env.EXTERNAL_MODEL_API_URL;

    if (targetUrl) {
      try {
        const result = await forwardToExternalModel(
          targetUrl,
          '/api/screening/classify',
          body
        );
        return res.json({
          ...result,
          mode: 'external-api',
          modelConnected: true,
        });
      } catch (err) {
        return res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to reach external PyTorch classification API.',
          mode: 'demonstration',
          modelConnected: false,
        });
      }
    }

    return res.json({
      mode: 'demonstration',
      modelConnected: false,
      clinicallyValid: false,
      architecture: body.architecture || 'EfficientNet-B1',
      lossFunction: body.lossFunction || 'Focal Loss',
      message:
        'Trained PyTorch weights are not connected in this web runtime. Returning demonstration mode protocol.',
    });
  });

  app.post('/api/screening/segment-lesions', async (req, res) => {
    const body = (req.body || {}) as ExternalProxyPayload;
    const targetUrl = body.externalApiUrl || process.env.EXTERNAL_MODEL_API_URL;

    if (targetUrl) {
      try {
        const result = await forwardToExternalModel(
          targetUrl,
          '/api/screening/segment-lesions',
          body
        );
        return res.json({
          ...result,
          mode: 'external-api',
          modelConnected: true,
        });
      } catch (err) {
        return res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to reach external U-Net segmentation API.',
          mode: 'demonstration',
          modelConnected: false,
        });
      }
    }

    return res.json({
      mode: 'demonstration',
      modelConnected: false,
      clinicallyValid: false,
      architecture: 'U-Net (ResNet34 Encoder)',
      message:
        'U-Net lesion segmentation weights are not connected. Sample visualizations are shown only in demonstration mode.',
    });
  });

  app.post('/api/screening/explain', async (req, res) => {
    const body = (req.body || {}) as ExternalProxyPayload;
    const targetUrl = body.externalApiUrl || process.env.EXTERNAL_MODEL_API_URL;

    if (targetUrl) {
      try {
        const result = await forwardToExternalModel(
          targetUrl,
          '/api/screening/explain',
          body
        );
        return res.json({
          ...result,
          mode: 'external-api',
          modelConnected: true,
        });
      } catch (err) {
        return res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to reach external Grad-CAM/SHAP API.',
          mode: 'demonstration',
          modelConnected: false,
        });
      }
    }

    return res.json({
      mode: 'demonstration',
      modelConnected: false,
      message:
        'Grad-CAM & SHAP attribution module running in demonstration protocol until external PyTorch model endpoint is attached.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RetinaXAI Screening Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
