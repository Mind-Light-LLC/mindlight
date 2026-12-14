import React, { useRef } from 'react';
import {
  Briefcase,
  Building2,
  CreditCard,
  Heart,
  Landmark,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import {
  STAKEHOLDER_ROLE_DOORS,
  type RoleDoorKind,
  type StakeholderDoorIconName,
} from './accountTypeDoor';
import styles from './createAccountDoors.module.css';

const DOOR_ICON_COMPONENTS: Readonly<Record<StakeholderDoorIconName, LucideIcon>> = {
  Building2,
  ShieldCheck,
  Landmark,
  Briefcase,
  Heart,
  CreditCard,
};

export interface StakeholderRoleDoorPickerProps {
  selectedDoor: RoleDoorKind;
  onSelectDoor: (door: RoleDoorKind) => void;
  disabled?: boolean;
}

const StakeholderRoleDoorPicker = ({
  selectedDoor,
  onSelectDoor,
  disabled = false,
}: StakeholderRoleDoorPickerProps) => {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = STAKEHOLDER_ROLE_DOORS.length;
    let nextIndex = -1;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const targetOption = STAKEHOLDER_ROLE_DOORS[nextIndex];
      onSelectDoor(targetOption.door);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      className={styles.pickerGrid}
      role="radiogroup"
      aria-label="Choose your Mind Light workspace role"
      data-testid="stakeholder-role-door-picker"
    >
      {STAKEHOLDER_ROLE_DOORS.map((option, index) => {
        const Icon = DOOR_ICON_COMPONENTS[option.iconName];
        const isSelected = option.door === selectedDoor;
        return (
          <button
            key={option.door}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            disabled={disabled}
            data-testid={`role-door-${option.door}`}
            className={`${styles.doorTile} ${isSelected ? styles.doorTileSelected : ''}`}
            onClick={() => onSelectDoor(option.door)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span className={styles.tileHeader}>
              <span className={styles.tileIconBox} aria-hidden="true">
                <Icon size={16} strokeWidth={2.1} />
              </span>
              <span className={styles.tileLabel}>{option.descriptor.label}</span>
            </span>
            <p className={styles.tileSummary}>{option.descriptor.headline}</p>
          </button>
        );
      })}
    </div>
  );
};

export default StakeholderRoleDoorPicker;
