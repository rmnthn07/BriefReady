'use client';

import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import type { ProjectStatus } from '@/lib/db/types';
import { cn } from '@/lib/cn';

interface StepDef {
  title: string;
  description: string;
}

const STEPS: StepDef[] = [
  {
    title: 'Request received',
    description: 'Initial project brief logged',
  },
  {
    title: 'Requirements verified',
    description: 'Scope and constraints checked',
  },
  {
    title: 'Your answers',
    description: 'Clarification round completed',
  },
  {
    title: 'Changes reviewed',
    description: 'Feedback applied to brief',
  },
  {
    title: 'Mutual approval',
    description: 'Signed off by both sides',
  },
];

function getStepProgress(
  projectStatus: ProjectStatus,
  briefStatus?: string | null
): { currentStep: number; doneThrough: number } {
  if (projectStatus === 'finalised' || briefStatus === 'final') {
    return { currentStep: 5, doneThrough: 4 };
  }
  if (
    projectStatus === 'updated' ||
    projectStatus === 'reconciling' ||
    briefStatus === 'awaiting_client' ||
    briefStatus === 'shared' ||
    briefStatus === 'changes_requested' ||
    briefStatus === 'rejected'
  ) {
    return { currentStep: 4, doneThrough: 3 };
  }
  if (projectStatus === 'clarifying') {
    return { currentStep: 3, doneThrough: 2 };
  }
  return { currentStep: 2, doneThrough: 1 };
}

interface PortalProgressRailProps {
  projectStatus: ProjectStatus;
  briefStatus?: string | null;
  statusLabel: string;
  isOpen: boolean;
  onClose: () => void;
}

function RailContent({
  projectStatus,
  briefStatus,
  statusLabel,
  isOpen,
  onClose,
}: PortalProgressRailProps) {
  const { currentStep, doneThrough } = getStepProgress(projectStatus, briefStatus);

  return (
    <div className="flex h-full w-full flex-col px-7 py-8 font-bricolage">
      <div className="flex shrink-0 items-start justify-between gap-3 pb-6">
        <div>
          <h2 className="text-[15px] font-semibold leading-tight text-[#16263A]">
            Progress
          </h2>
          <p className="mt-1 text-[13px] leading-snug text-[#5B6B7A]">
            Where your brief stands
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close project progress"
          aria-expanded={isOpen}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#C5CEC8] text-[#16263A] transition-colors duration-200 ease-out hover:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-4">
        <ol className="relative space-y-11">
          {STEPS.map((step, idx) => {
            const stepNumber = idx + 1;
            const isDone = stepNumber <= doneThrough;
            const isCurrent = stepNumber === currentStep;
            const isLast = idx === STEPS.length - 1;

            return (
              <li
                key={step.title}
                aria-current={isCurrent ? 'step' : undefined}
                className="relative flex items-start gap-3"
              >
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[11px] top-[24px] bottom-[-44px] w-px bg-[#C5CEC8]"
                  />
                )}

                <span
                  className={cn(
                    'relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums',
                    isDone && 'bg-[#16263A] text-[#F1F4F1]',
                    isCurrent &&
                      'border-2 border-[#2B3FD6] bg-[#F1F4F1] text-[#2B3FD6]',
                    !isDone &&
                      !isCurrent &&
                      'border border-[#C5CEC8] bg-[#F1F4F1] text-[#5B6B7A]'
                  )}
                >
                  {isDone ? (
                    <Check className="h-3 w-3 stroke-[2.4]" aria-hidden="true" />
                  ) : (
                    stepNumber
                  )}
                </span>

                <div className="min-w-0 pt-0.5">
                  <p
                    className={cn(
                      'text-[13px] font-semibold leading-snug',
                      isDone || isCurrent ? 'text-[#16263A]' : 'text-[#5B6B7A]'
                    )}
                  >
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#5B6B7A]">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="shrink-0 border-t border-[#C5CEC8] pt-4 text-[12px] text-[#5B6B7A]">
        {statusLabel}
      </div>
    </div>
  );
}

export function PortalProgressRail({
  projectStatus,
  briefStatus,
  statusLabel,
  isOpen,
  onClose,
}: PortalProgressRailProps) {
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && window.matchMedia('(max-width: 899px)').matches) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Desktop rail (>= 900px) */}
      <aside
        aria-label="Project progress"
        aria-hidden={!isOpen}
        className={cn(
          'sticky top-0 hidden h-dvh min-w-0 overflow-hidden bg-[#F1F4F1] transition-opacity duration-200 ease-out motion-reduce:transition-none min-[900px]:block',
          isOpen
            ? 'w-[320px] border-l border-[#C5CEC8] opacity-100'
            : 'pointer-events-none w-0 border-l-0 opacity-0'
        )}
      >
        <div className="h-full w-[320px]">
          <RailContent
            projectStatus={projectStatus}
            briefStatus={briefStatus}
            statusLabel={statusLabel}
            isOpen={isOpen}
            onClose={onClose}
          />
        </div>
      </aside>

      {/* Mobile / narrow drawer (< 900px) */}
      <div
        className={cn(
          'fixed inset-0 z-40 min-[900px]:hidden',
          isOpen ? 'pointer-events-auto' : 'pointer-events-none'
        )}
      >
        <div
          aria-hidden="true"
          onClick={onClose}
          className={cn(
            'fixed inset-0 bg-[#16263A]/20 transition-opacity duration-200 ease-out motion-reduce:transition-none',
            isOpen ? 'opacity-100' : 'opacity-0'
          )}
        />
        <aside
          aria-label="Project progress"
          aria-hidden={!isOpen}
          className={cn(
            'fixed inset-y-0 right-0 z-50 h-dvh w-[320px] max-w-[90vw] border-l border-[#C5CEC8] bg-[#F1F4F1] transition-transform duration-200 ease-out motion-reduce:transition-none',
            isOpen ? 'translate-x-0' : 'translate-x-full'
          )}
        >
          <RailContent
            projectStatus={projectStatus}
            briefStatus={briefStatus}
            statusLabel={statusLabel}
            isOpen={isOpen}
            onClose={onClose}
          />
        </aside>
      </div>
    </>
  );
}
