import {
  AlertTriangle,
  Check,
  ChevronRight,
} from 'lucide-react';
import type { ScreeningSession, WorkflowStageId } from '../types/screening';

interface WorkflowStepItem {
  id: WorkflowStageId;
  stepNumber: number;
  label: string;
  pipelineName: string;
}

const PIPELINE_STEPS: WorkflowStepItem[] = [
  { id: 'upload', stepNumber: 1, label: 'Fundus Image', pipelineName: 'FUNDUS IMAGE' },
  { id: 'quality', stepNumber: 2, label: 'Quality Check', pipelineName: 'IMAGE QUALITY CHECK' },
  { id: 'quality', stepNumber: 3, label: 'Preprocessing', pipelineName: 'IMAGE PREPROCESSING' },
  { id: 'classification', stepNumber: 4, label: 'DR Classification', pipelineName: 'DR CLASSIFICATION' },
  { id: 'lesions', stepNumber: 5, label: 'Lesion Detection', pipelineName: 'LESION SEGMENTATION' },
  { id: 'explainability', stepNumber: 6, label: 'Explainable AI', pipelineName: 'EXPLAINABLE AI' },
  { id: 'classification', stepNumber: 7, label: 'Confidence & Referral', pipelineName: 'CONFIDENCE & REFERRAL' },
  { id: 'report', stepNumber: 8, label: 'Screening Report', pipelineName: 'FINAL SCREENING REPORT' },
];

interface WorkflowStepperProps {
  activeSection: WorkflowStageId;
  onSelectSection: (section: WorkflowStageId) => void;
  session: ScreeningSession | null;
}

export function WorkflowStepper({
  activeSection,
  onSelectSection,
  session,
}: WorkflowStepperProps) {
  const getStepStatus = (stepNumber: number): 'completed' | 'warning' | 'active' | 'pending' => {
    if (!session) {
      return stepNumber === 1 && activeSection === 'upload' ? 'active' : 'pending';
    }
    const isPoorBlocked =
      session.quality?.verdict === 'Poor Quality' && !session.qualityOverrideAccepted;

    if (stepNumber === 1) return session.originalDataUrl ? 'completed' : 'pending';
    if (stepNumber === 2) {
      if (!session.quality) return 'pending';
      return session.quality.verdict === 'Poor Quality' ? 'warning' : 'completed';
    }
    if (stepNumber === 3) {
      return session.preprocessing ? 'completed' : 'pending';
    }
    if (stepNumber >= 4 && stepNumber <= 7) {
      if (isPoorBlocked) return 'warning';
      if (stepNumber === 4 || stepNumber === 7) {
        return session.classification ? 'completed' : 'pending';
      }
      if (stepNumber === 5) return session.lesions ? 'completed' : 'pending';
      if (stepNumber === 6) return session.explainability ? 'completed' : 'pending';
    }
    if (stepNumber === 8) {
      return session.referral ? 'completed' : 'pending';
    }
    return 'pending';
  };

  return (
    <div className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1440px] px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {PIPELINE_STEPS.map((step, idx) => {
            const status = getStepStatus(step.stepNumber);
            const isActive =
              (step.stepNumber === 1 && activeSection === 'upload') ||
              (step.stepNumber === 2 && activeSection === 'quality') ||
              (step.stepNumber === 4 && activeSection === 'classification') ||
              (step.stepNumber === 5 && activeSection === 'lesions') ||
              (step.stepNumber === 6 && activeSection === 'explainability') ||
              (step.stepNumber === 8 && activeSection === 'report');

            return (
              <div key={step.stepNumber} className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectSection(step.id)}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                    isActive
                      ? 'bg-sky-50 text-sky-900 border border-sky-200'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded text-[10px] font-mono tabular-nums ${
                      status === 'completed'
                        ? 'bg-teal-600 text-white'
                        : status === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : isActive
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {status === 'completed' ? (
                      <Check className="h-2.5 w-2.5" />
                    ) : status === 'warning' ? (
                      <AlertTriangle className="h-2.5 w-2.5" />
                    ) : (
                      step.stepNumber
                    )}
                  </span>
                  <span>{step.label}</span>
                </button>
                {idx < PIPELINE_STEPS.length - 1 && (
                  <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-slate-300 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
