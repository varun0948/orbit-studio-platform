import { useId, useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';

export default function PasswordInput({
                                          autoComplete,
                                          disabled = false,
                                          hint,
                                          label = 'Password',
                                          name = 'password',
                                          placeholder = autoComplete === 'new-password' ? 'Create a password' : 'Enter your password',
                                      }) {
    const [showPassword, setShowPassword] = useState(false);
    const inputId = useId();
    const hintId = `${inputId}-hint`;
    const toggleLabel = (showPassword ? 'Hide ' : 'Show ') + (name === 'password' ? 'password' : 'password confirmation');

    return (
        <div className="auth-field">
            <label htmlFor={inputId}>{label}</label>

            <div className="auth-password">
                <LockKeyhole className="auth-input-icon" size={18} strokeWidth={1.6} aria-hidden="true"/>
                <input
                    id={inputId}
                    name={name}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={autoComplete}
                    placeholder={placeholder}
                    aria-describedby={hint ? hintId : undefined}
                    required
                    disabled={disabled}
                />

                <button
                    className="auth-password-toggle"
                    type="button"
                    aria-label={toggleLabel}
                    title={toggleLabel}
                    disabled={disabled}
                    onClick={() => setShowPassword((visible) => !visible)}
                >
                    {showPassword ? (
                        <EyeOff size={20} aria-hidden="true"/>
                    ) : (
                        <Eye size={20} aria-hidden="true"/>
                    )}
                </button>
            </div>

            {hint && (
                <span id={hintId} className="auth-hint">
          {hint}
        </span>
            )}
        </div>
    );
}
