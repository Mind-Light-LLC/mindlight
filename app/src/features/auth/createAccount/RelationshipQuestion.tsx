import React from 'react';
import {
  Briefcase,
  Building2,
  CreditCard,
  Heart,
  Landmark,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  RELATIONSHIP_CHOICES,
  RELATIONSHIP_GROUP_LABELS,
  type RelationshipChoice,
  type RelationshipGroup,
  type RelationshipIconName,
} from './relationshipChoices';
import styles from './relationshipQuestion.module.css';

const ICONS: Readonly<Record<RelationshipIconName, LucideIcon>> = {
  Building2,
  ShieldCheck,
  Landmark,
  Briefcase,
  Heart,
  CreditCard,
  Users,
};

const GROUP_ORDER: readonly RelationshipGroup[] = ['person', 'organization'];

export interface RelationshipQuestionProps {
  onChoose: (choice: RelationshipChoice) => void;
}

const RelationshipQuestion = ({ onChoose }: RelationshipQuestionProps) => (
  <section
    className={styles.question}
    aria-label="Choose your role"
    data-testid="relationship-question"
  >
    {GROUP_ORDER.map((group) => (
      <div key={group} className={styles.group}>
        <h2 className={styles.groupLabel}>{RELATIONSHIP_GROUP_LABELS[group]}</h2>
        <div className={`${styles.grid} ${group === 'person' ? styles.gridThree : ''}`}>
          {RELATIONSHIP_CHOICES.filter((choice) => choice.group === group).map((choice) => {
            const Icon = ICONS[choice.iconName];
            return (
              <button
                key={choice.key}
                type="button"
                className={styles.card}
                data-testid={`relationship-${choice.key}`}
                onClick={() => onChoose(choice)}
              >
                <span className={styles.cardHead}>
                  <span className={styles.iconBox} aria-hidden="true">
                    <Icon size={16} strokeWidth={2.1} />
                  </span>
                  <span className={styles.cardTitle}>{choice.title}</span>
                </span>
                <span className={styles.cardBlurb}>{choice.blurb}</span>
              </button>
            );
          })}
        </div>
      </div>
    ))}
  </section>
);

export default RelationshipQuestion;
