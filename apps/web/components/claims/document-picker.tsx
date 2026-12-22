'use client';

import { useId, useRef } from 'react';
import { FileText, Upload } from 'lucide-react';
import {
  CLAIM_DOCUMENTS_FIELD,
  MAX_CLAIM_DOCUMENTS_PER_REQUEST,
  UPLOAD_LIMITS,
} from '@repo/contracts';
import { formatFileSize } from '@/lib/format';

const { contentTypes, maxBytes } = UPLOAD_LIMITS.claimDocument;

// Why a file can't be sent, checked before upload so nobody waits for a 413
export function documentProblem(file: File): string | null {
  if (!(contentTypes as readonly string[]).includes(file.type)) {
    return `${file.name} isn't a PDF, JPG or PNG.`;
  }
  if (file.size > maxBytes) {
    return `${file.name} is larger than ${formatFileSize(maxBytes)}.`;
  }
  return null;
}

interface DocumentPickerProps {
  files: File[];
  onChange: (files: File[]) => void;
  onProblem: (message: string) => void;
  error?: string;
  disabled?: boolean;
}

// "Proof of ownership": up to three registration documents, as the claims API
// takes them in one request
export function DocumentPicker({
  files,
  onChange,
  onProblem,
  error,
  disabled,
}: DocumentPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const errorId = `${hintId}-error`;
  const full = files.length >= MAX_CLAIM_DOCUMENTS_PER_REQUEST;

  const add = (picked: FileList | null) => {
    if (!picked) return;
    const next = [...files];
    for (const file of Array.from(picked)) {
      const problem = documentProblem(file);
      if (problem) {
        onProblem(problem);
      } else if (next.length >= MAX_CLAIM_DOCUMENTS_PER_REQUEST) {
        onProblem(
          `You can send up to ${MAX_CLAIM_DOCUMENTS_PER_REQUEST} documents at a time.`,
        );
        break;
      } else {
        next.push(file);
      }
    }
    onChange(next);
    // Picking the same file again after removing it should work
    if (input.current) input.current.value = '';
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong px-6 py-7 text-center aria-invalid:border-terracotta"
        aria-invalid={!!error}
      >
        <Upload className="size-5" aria-hidden />
        <p className="font-semibold">Upload your commercial registration</p>
        <p id={hintId} className="text-sm text-ink-muted">
          PDF, JPG or PNG, up to {formatFileSize(maxBytes)} each. It must show
          the business name and address.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          accept={contentTypes.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => add(event.target.files)}
        />
        <button
          type="button"
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          disabled={disabled || full}
          onClick={() => input.current?.click()}
          className="mt-1 inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand disabled:opacity-50"
        >
          {files.length ? 'Add another file' : 'Choose file'}
        </button>
      </div>
      {error && (
        <p id={errorId} className="text-sm text-error">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul aria-label="Documents to send" className="flex flex-col gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.lastModified}-${index}`}
              className="flex items-center gap-3 rounded-xl bg-sand px-4 py-3 text-sm"
            >
              <FileText className="size-4 flex-none" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {file.name}{' '}
                <span className="text-ink-muted">
                  · {formatFileSize(file.size)}
                </span>
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                className="font-semibold text-terracotta hover:text-terracotta-dark disabled:opacity-50"
                aria-label={`Remove ${file.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The multipart body the claims API reads: the documents under one field name
export function appendDocuments(form: FormData, files: File[]): FormData {
  for (const file of files) form.append(CLAIM_DOCUMENTS_FIELD, file);
  return form;
}
