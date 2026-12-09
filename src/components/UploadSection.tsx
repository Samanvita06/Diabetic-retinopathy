import { useRef, useState } from 'react';
import {
  AlertCircle,
  Play,
  RefreshCw,
  Server,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEMO_SAMPLE_CASES } from '../data/samplesAndDatasets';
import type { ClassifierArchitecture, LossFunctionType } from '../types/screening';

interface UploadSectionProps {
  selectedImageUrl: string | null;
  selectedImageName: string;
  selectedFileSize: number;
  selectedFileType: string;
  sourceType: 'upload' | 'sample';
  selectedSampleId?: string;
  isAnalyzing: boolean;
  architecture: ClassifierArchitecture;
  lossFunction: LossFunctionType;
  externalApiUrl: string;
  onChangeArchitecture: (arch: ClassifierArchitecture) => void;
  onChangeLoss: (loss: LossFunctionType) => void;
  onChangeExternalApiUrl: (url: string) => void;
  onImageSelected: (payload: {
    dataUrl: string;
    name: string;
    size: number;
    type: string;
    sourceType: 'upload' | 'sample';
    sampleId?: string;
  }) => void;
  onRemoveImage: () => void;
  onStartAnalysis: () => void;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];

export function UploadSection({
  selectedImageUrl,
  selectedImageName,
  selectedFileSize,
  selectedFileType,
  sourceType,
  selectedSampleId,
  isAnalyzing,
  architecture,
  lossFunction,
  externalApiUrl,
  onChangeArchitecture,
  onChangeLoss,
  onChangeExternalApiUrl,
  onImageSelected,
  onRemoveImage,
  onStartAnalysis,
}: UploadSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const validateAndLoadFile = (file: File) => {
    setValidationError(null);
    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_MIME_TYPES.includes(file.type.toLowerCase());

    if (!hasValidExt || !hasValidMime) {
      setValidationError(
        `Unsupported file format (${file.name}). Please upload a valid retinal fundus image in JPG, JPEG, or PNG format.`
      );
      return;
    }

    if (file.size === 0) {
      setValidationError('The selected file is empty (0 bytes). Please choose a valid image file.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setValidationError(
        `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 15 MB limit. Please upload a compressed JPG or PNG.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImageSelected({
          dataUrl: reader.result,
          name: file.name,
          size: file.size,
          type: file.type,
          sourceType: 'upload',
        });
      }
    };
    reader.onerror = () => {
      setValidationError('Failed to read the selected image file. Please try another file.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndLoadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndLoadFile(file);
  };

  const handleSampleClick = async (sampleId: string) => {
    setValidationError(null);
    const sample = DEMO_SAMPLE_CASES.find((s) => s.id === sampleId);
    if (!sample) return;

    onImageSelected({
      dataUrl: sample.imageUrl,
      name: sample.filename,
      size: 428000,
      type: 'image/jpeg',
      sourceType: 'sample',
      sampleId: sample.id,
    });
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            01. Upload Retinal Fundus Image
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload a color retinal fundus photograph (JPG, JPEG, or PNG up to 15 MB) or select a demonstration case to run quality gating, preprocessing, classification, lesion segmentation, and Grad-CAM explainability.
          </p>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Invalid File Upload</p>
            <p className="mt-0.5 text-red-800">{validationError}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Upload Dropzone & Prominent Image Preview */}
        <div className="lg:col-span-7 space-y-6">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            onChange={handleFileChange}
            className="hidden"
          />

          {!selectedImageUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex min-h-[380px] flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                dragActive
                  ? 'border-sky-500 bg-sky-50/70'
                  : 'border-slate-300 bg-white hover:border-slate-400'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                <Upload className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                Drag and drop retinal fundus photograph
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500">
                Supports standard 45° or 30° fundus camera captures in JPG, JPEG, or PNG format (max 15 MB).
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-md bg-sky-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Browse Image File</span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {selectedImageName}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>{selectedFileType || 'image/jpeg'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(selectedFileSize)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {sourceType === 'sample' ? 'Demonstration Case' : 'User Upload'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveImage}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-950 p-2">
                <img
                  src={selectedImageUrl}
                  alt={`Uploaded retinal fundus preview: ${selectedImageName}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto object-contain"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
                <p className="text-xs text-slate-500">
                  Next step: automated retinal quality check followed by CLAHE preprocessing.
                </p>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onStartAnalysis}
                  className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4" />
                  <span>{isAnalyzing ? 'Running Pipeline...' : 'Start Screening Analysis'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Demonstration Samples + Modular Model Configuration */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Sample Clinical Fundus Images (Demonstration Mode)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Load a pre-curated fundus sample to test quality gating, CLAHE enhancement, and demonstration visualizations.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {DEMO_SAMPLE_CASES.map((sample) => {
                const isSelected = selectedSampleId === sample.id && sourceType === 'sample';
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSampleClick(sample.id)}
                    className={`flex flex-col overflow-hidden rounded-md border text-left transition-colors ${
                      isSelected
                        ? 'border-sky-600 bg-sky-50/40'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="aspect-square w-full overflow-hidden bg-slate-950">
                      <img
                        src={sample.imageUrl}
                        alt={sample.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {sample.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {sample.expectedQualityHint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Server className="h-4 w-4 text-sky-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Modular Inference Configuration
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Classifier Backbone</span>
                <select
                  value={architecture}
                  onChange={(e) => onChangeArchitecture(e.target.value as ClassifierArchitecture)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="EfficientNet-B1">EfficientNet-B1 (Main)</option>
                  <option value="ViT-B/16">Vision Transformer (ViT-B/16)</option>
                  <option value="ResNet50">ResNet50 (Baseline)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Training Loss Config</span>
                <select
                  value={lossFunction}
                  onChange={(e) => onChangeLoss(e.target.value as LossFunctionType)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Focal Loss">Focal Loss (Imbalance-Aware)</option>
                  <option value="Cross-Entropy">Weighted Cross-Entropy</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                External Python FastAPI / Flask URL (Optional)
              </span>
              <input
                type="url"
                value={externalApiUrl}
                onChange={(e) => onChangeExternalApiUrl(e.target.value)}
                placeholder="http://localhost:8000 (leave blank for Demonstration Mode)"
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-slate-500">
                When left blank, image quality & CLAHE run live on pixel data while classification, U-Net, and Grad-CAM operate in clearly marked Demonstration Mode.
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
