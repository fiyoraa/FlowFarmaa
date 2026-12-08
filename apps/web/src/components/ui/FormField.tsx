import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { CONTROL_BASE, CONTROL_STATE, controlClasses } from '../../lib/form-styles';

export interface FormFieldProps {
  label: string;
  /** Say "required" in the label text, not only with a symbol. */
  required?: boolean;
  helper?: string;
  error?: string;
  children: (ids: { controlId: string; describedBy?: string }) => ReactNode;
  className?: string;
}

/** Label above the control, helper only when needed, error announced in place. */
export function FormField({
  label,
  required = false,
  helper,
  error,
  children,
  className = '',
}: FormFieldProps) {
  const controlId = useId();
  const helperId = `${controlId}-helper`;
  const errorId = `${controlId}-error`;
  const describedBy = [helper ? helperId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={['flex flex-col gap-1', className].join(' ')}>
      <label htmlFor={controlId} className="text-body font-medium text-primary">
        {label}
        {required ? <span className="text-tertiary"> (required)</span> : null}
      </label>

      {children({ controlId, describedBy: describedBy || undefined })}

      {helper ? (
        <p id={helperId} className="text-caption text-tertiary">
          {helper}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({
  invalid = false,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={[controlClasses(invalid), className].join(' ')} {...rest} />;
}

export function TextArea({
  invalid = false,
  className = '',
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      className={[CONTROL_BASE, 'py-2', invalid ? CONTROL_STATE.invalid : CONTROL_STATE.rest, className].join(' ')}
      {...rest}
    />
  );
}

export function Select({
  invalid = false,
  className = '',
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      className={[controlClasses(invalid), 'pr-8', className].join(' ')}
      {...rest}
    >
      {children}
    </select>
  );
}
