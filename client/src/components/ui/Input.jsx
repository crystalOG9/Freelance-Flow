const BASE_FIELD_CLASS =
  'w-full bg-[var(--ff-white)] text-[var(--ff-graphite)] placeholder:text-[var(--ff-graphite-subtle)] border border-[var(--ff-border-strong)] rounded-xl text-sm transition-colors duration-150 focus:outline-none focus:border-[var(--ff-coral)] focus:ring-3 focus:ring-[var(--ff-coral)]/15 disabled:bg-[var(--ff-cloud)] disabled:text-[var(--ff-graphite-muted)] disabled:cursor-not-allowed';

export function FieldLabel({ htmlFor, children, required, hint }) {
  return (
    <div className="flex items-baseline justify-between gap-2 mb-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[var(--ff-graphite-muted)]"
      >
        {children}
        {required && <span className="text-[var(--ff-coral-text)] ml-0.5">*</span>}
      </label>
      {hint && <span className="text-xs text-[var(--ff-graphite-subtle)]">{hint}</span>}
    </div>
  );
}

export function Input({
  id,
  name,
  label,
  required,
  hint,
  error,
  leftIcon: LeftIcon,
  rightSlot,
  className = '',
  inputClassName = '',
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <FieldLabel htmlFor={id} required={required} hint={hint}>
          {label}
        </FieldLabel>
      )}
      <div className="relative">
        {LeftIcon && (
          <LeftIcon
            className="w-4 h-4 text-[var(--ff-graphite-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          name={name || id}
          required={required}
          className={`${BASE_FIELD_CLASS} h-10 ${LeftIcon ? 'pl-10' : 'px-3.5'} ${
            rightSlot ? 'pr-10' : 'pr-3.5'
          } ${error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''} ${inputClassName}`}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">{rightSlot}</div>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

export function Select({ id, name, label, required, hint, error, className = '', children, ...props }) {
  return (
    <div className={className}>
      {label && (
        <FieldLabel htmlFor={id} required={required} hint={hint}>
          {label}
        </FieldLabel>
      )}
      <select
        id={id}
        name={name || id}
        required={required}
        className={`${BASE_FIELD_CLASS} h-10 px-3.5 ${
          error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''
        }`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

export function Textarea({ id, name, label, required, hint, error, rows = 3, className = '', ...props }) {
  return (
    <div className={className}>
      {label && (
        <FieldLabel htmlFor={id} required={required} hint={hint}>
          {label}
        </FieldLabel>
      )}
      <textarea
        id={id}
        name={name || id}
        required={required}
        rows={rows}
        className={`${BASE_FIELD_CLASS} p-3.5 resize-y min-h-[84px] ${
          error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''
        }`}
        {...props}
      />
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
