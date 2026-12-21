import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
export function FormField({
  label,
  name,
  type = "text",
  placeholder,
  value,
  onChange,
  error,
  icon: Icon,
  rightEl,
}: {
  label?: string;
  name: string;
  type?: string;
  placeholder: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  icon?: React.ElementType;
  rightEl?: React.ReactNode;
}) {
  return (
    <motion.div
      animate={error ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-1"
    >
      {label && (
        <Label
          htmlFor={name}
          className="text-xs font-semibold uppercase tracking-wider text-slate-500"
        >
          {label}
        </Label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none z-10" />
        )}
        <Input
          id={name}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${name}-error` : undefined}
          autoComplete={
            name === "email"
              ? "username"
              : name === "password"
                ? "current-password"
                : "new-password"
          }
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          className={[
            "h-11 rounded-xl transition-all duration-200",
            Icon ? "pl-10" : "pl-4",
            rightEl ? "pr-10" : "pr-4",
            error
              ? "border-red-400 bg-red-50/50 focus-visible:ring-red-300"
              : "border-slate-200 focus-visible:ring-primary/30",
          ].join(" ")}
        />
        {rightEl && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {rightEl}
          </div>
        )}
      </div>
      {error && (
        <span
          id={`${name}-error`}
          role="alert"
          className="text-xs text-red-500 font-medium pl-1 block"
        >
          {error}
        </span>
      )}
    </motion.div>
  );
}

export function PasswordField({
  name,
  label,
  placeholder,
  value,
  onChange,
  error,
}: {
  name: string;
  label?: string;
  placeholder: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <FormField
      name={name}
      label={label}
      type={show ? "text" : "password"}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      error={error}
      icon={Lock}
      rightEl={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="text-slate-400 hover:text-primary transition-colors focus:outline-none"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}
