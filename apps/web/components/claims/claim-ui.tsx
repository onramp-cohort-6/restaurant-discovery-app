import { cn } from '@/lib/utils';

// The claim pages are a narrow column, as in the design
export const WRAP = 'mx-auto w-full max-w-[760px] px-4';

// A numbered card of the claim form: "1 · Business details"
export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-6">
      <h2 className="font-display text-xl font-bold tracking-[-0.01em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

// The ID of a field's error message, for the input's aria-describedby
export const errorId = (fieldId: string) => `${fieldId}-error`;

// Points an input at its error message while there is one, so screen readers
// read it with the field
export const describedBy = (fieldId: string, error?: unknown) =>
  error ? errorId(fieldId) : undefined;

// A labelled input with its error. The input is passed as the child and
// styled here, so every field looks the same.
export function FieldRow({
  id,
  label,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:border [&_input]:border-line-strong [&_input]:bg-white [&_input]:px-3.5 [&_input]:text-[15px] [&_input]:outline-none [&_input]:focus-visible:border-ink [&_input]:aria-invalid:border-terracotta [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-line-strong [&_textarea]:p-3.5 [&_textarea]:text-[15px] [&_textarea]:outline-none [&_textarea]:focus-visible:border-ink [&_textarea]:aria-invalid:border-terracotta',
        className,
      )}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId(id)} className="text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}

// Why the form isn't shown: already claimed, an open claim, an admin
export function ClaimNotice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-[20px] border border-line bg-white p-6"
    >
      <p className="font-display text-xl font-bold">{title}</p>
      <p className="text-ink-muted">{children}</p>
    </div>
  );
}
