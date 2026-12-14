import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { SELECT_CHEVRON_INSET, SELECT_SKIN, optionStyle, triggerStyle } from './selectSkin';
import { useSelectKeyboard } from './useSelectKeyboard';
import type { CustomSelectOption, CustomSelectProps } from './types';

interface NativeOptionProps {
  value: CustomSelectOption['value'];
  children?: React.ReactNode;
  disabled?: boolean;
}

/** Read `<option>` children into options, so the native-select call shape keeps working. */
function optionsFromChildren(children: React.ReactNode): CustomSelectOption[] {
  return React.Children.toArray(children)
    .map((child): CustomSelectOption | null => {
      if (React.isValidElement<NativeOptionProps>(child) && child.type === 'option') {
        return {
          label: child.props.children,
          value: child.props.value,
          disabled: child.props.disabled,
        };
      }
      return null;
    })
    .filter((option): option is CustomSelectOption => option !== null);
}

const CustomSelect = ({
  value,
  defaultValue,
  onChange,
  options: providedOptions = [],
  placeholder = 'Select an option',
  style = {},
  className = '',
  menuStyle = {},
  iconClassName = '',
  required,
  disabled = false,
  name,
  id,
  variant = 'field',
  active = false,
  label,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
  children = null,
}: CustomSelectProps) => {
  const [isOpen, setIsOpen] = useState(false);
  /**
   * Pointer-over, in React rather than on the node.
   *
   * `inline` has no resting border or fill, so the hover ground is the only
   * thing that tells you the value is a control and not just text. That makes it
   * load-bearing rather than decorative, which is why it is state and not a
   * `:hover` rule written onto `style` — see the header note in `selectSkin`.
   */
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? value : uncontrolledValue;

  const options = useMemo(
    () => (children ? optionsFromChildren(children) : providedOptions),
    [children, providedOptions],
  );

  const selectedIndex = options.findIndex((option) => option.value === currentValue);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const displayValue = selectedOption ? selectedOption.label : placeholder;

  const selectOption = useCallback(
    (option: CustomSelectOption) => {
      if (option.disabled) return;
      if (!isControlled) setUncontrolledValue(option.value);
      onChange({ target: { value: String(option.value), name } });
      setIsOpen(false);
      // Focus returns to the trigger so the next Tab continues from the control
      // rather than restarting at the top of the document.
      triggerRef.current?.focus();
    },
    [isControlled, name, onChange],
  );

  const { highlighted, setHighlighted, onKeyDown } = useSelectKeyboard({
    options,
    isOpen,
    setIsOpen,
    selectedIndex,
    onSelect: selectOption,
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const listboxId = id ? `${id}-listbox` : undefined;
  const optionId = (index: number) => (id ? `${id}-option-${index}` : undefined);

  /**
   * Only the SIZING half of a caller's `style` belongs on the wrapper.
   *
   * It used to receive the whole object, and so did the trigger below it. A
   * caller passing `border` therefore drew two concentric borders and a caller
   * passing `padding` applied it twice — which is a good part of why these read
   * as heavy boxes. Sizing has to stay on the wrapper because the trigger is
   * `width: 100%` OF the wrapper, so a caller's `width: '100%'` only does
   * anything if the wrapper hears it.
   */
  const LAYOUT_KEYS = [
    'width',
    'minWidth',
    'maxWidth',
    'flex',
    'flexGrow',
    'flexShrink',
    'flexBasis',
    'alignSelf',
    'justifySelf',
    'gridColumn',
    'gridRow',
    'margin',
    'marginTop',
    'marginRight',
    'marginBottom',
    'marginLeft',
  ] as const;

  // Only keys the caller actually set, so an absent `width` cannot come through
  // as an explicit `undefined` and blank out the `fit-content` default below.
  const layoutStyle: React.CSSProperties = Object.fromEntries(
    LAYOUT_KEYS.filter((key) => style[key] !== undefined).map((key) => [key, style[key]]),
  );

  return (
    <div
      ref={dropdownRef}
      className={className}
      style={{
        position: 'relative',
        display: 'inline-block',
        width: 'fit-content',
        minWidth: variant === 'field' ? '120px' : undefined,
        ...layoutStyle,
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        id={id}
        name={name}
        role="combobox"
        aria-label={ariaLabel}
        aria-required={required}
        aria-disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={isOpen && highlighted >= 0 ? optionId(highlighted) : undefined}
        data-testid={dataTestId}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={onKeyDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        // Keyboard focus lights the same ground as the pointer. Without it an
        // `inline` trigger — no border, no fill — is genuinely invisible when
        // tabbed to, which the bordered variants never had to solve.
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.65rem',
          width: '100%',
          fontSize: '0.875rem',
          cursor: disabled ? 'not-allowed' : 'pointer',
          transition: 'background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
          whiteSpace: 'nowrap',
          ...triggerStyle({ variant, isOpen, active, disabled, hovered: hovered || focused }),
          ...style,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          {selectedOption?.icon && <selectedOption.icon size={15} className={iconClassName} />}
          {label ? (
            <span style={{ color: SELECT_SKIN.muted, fontWeight: 500 }}>{label}</span>
          ) : null}
          <span>{displayValue}</span>
        </span>
        {/*
          A plain span with a CSS transform, not `motion.span`.

          The rotation is one transform and framer-motion adds nothing to it, but
          it does add a dependency: 13 test files stub `framer-motion` with only
          `motion.div` on the mock, so any other `motion.*` element resolves to
          undefined and every consumer of this component crashes at render. CSS
          also keeps the chevron a `<span>`, which is the only thing a `<button>`
          is allowed to contain.

          `currentColor` is what makes it follow the trigger into whichever scene
          it lands in. It used to be a fixed `#9ca3af` in both.
        */}
        <span
          aria-hidden
          data-testid="custom-select-chevron"
          style={{
            display: 'inline-flex',
            flexShrink: 0,
            marginInlineStart: '0.25rem',
            marginInlineEnd: SELECT_CHEVRON_INSET[variant],
            color: 'currentColor',
            opacity: 0.6,
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.18s ease',
          }}
        >
          <ChevronDown size={15} />
        </span>
      </button>

      <AnimatePresence>
        {isOpen && !disabled && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              top: 'calc(100% + 0.4rem)',
              left: 0,
              minWidth: '100%',
              width: 'max-content',
              maxWidth: 'min(22rem, 90vw)',
              background: SELECT_SKIN.menu,
              border: `1px solid ${SELECT_SKIN.border}`,
              borderRadius: '12px',
              boxShadow: SELECT_SKIN.shadow,
              zIndex: 50,
              overflow: 'hidden',
              ...menuStyle,
            }}
          >
            <div
              role="listbox"
              id={listboxId}
              aria-label={ariaLabel}
              style={{ padding: '0.3rem', maxHeight: '300px', overflowY: 'auto' }}
            >
              {options.map((option, index) => {
                const isSelected = option.value === currentValue;
                return (
                  <button
                    /*
                     * A BUTTON, not a div, and this is load-bearing.
                     *
                     * Several callers wrap a field in a `<label>` (the milestone
                     * form wraps the DatePicker, whose month and year pickers are
                     * this component). Clicking NON-interactive content inside a
                     * label runs the label's activation behavior and forwards the
                     * click to the label's control. As a div, picking a year
                     * therefore also re-clicked the DatePicker's own trigger and
                     * closed the calendar out from under the person using it.
                     *
                     * Interactive content is exempt from that forwarding, so a
                     * button is immune where a div with role="option" is not.
                     * `role="option"` still gives the listbox its correct ARIA
                     * shape. Do not "simplify" this back to a div.
                     */
                    key={`${String(option.value)}-${index}`}
                    type="button"
                    id={optionId(index)}
                    role="option"
                    aria-selected={isSelected}
                    disabled={option.disabled}
                    aria-disabled={option.disabled}
                    onClick={() => selectOption(option)}
                    onMouseEnter={() => setHighlighted(index)}
                    style={optionStyle(isSelected, highlighted === index, Boolean(option.disabled))}
                  >
                    {option.icon && <option.icon size={15} />}
                    <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{option.label}</span>
                    {/* The check is what tells you which row is live once hover
                        and selection are two different colors. */}
                    {isSelected ? <Check size={14} aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CustomSelect;
