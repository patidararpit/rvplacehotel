/** Use precisely the same available permission values as the individual checkboxes. */
export function SelectAllPermissions({
  available,
  selected,
  onChange,
  disabled = false,
}: {
  available: string[];
  selected: string[];
  onChange: (permissions: string[]) => void;
  disabled?: boolean;
}) {
  const values = [...new Set(available)];
  const count = values.filter((value) => selected.includes(value)).length;
  const all = values.length > 0 && count === values.length;
  const partial = count > 0 && !all;
  return (
    <label className="mb-3 flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        checked={all}
        aria-checked={partial ? "mixed" : all}
        disabled={disabled || values.length === 0}
        ref={(node) => {
          if (node) node.indeterminate = partial;
        }}
        onChange={(event) => {
          const hidden = selected.filter((value) => !values.includes(value));
          onChange(event.target.checked ? [...hidden, ...values] : hidden);
        }}
        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
      />
      Select All Permissions
    </label>
  );
}
