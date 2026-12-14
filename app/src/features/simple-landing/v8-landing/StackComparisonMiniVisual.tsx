import React from 'react';
import {
  BookOpen,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  HeartHandshake,
  Landmark,
  Mail,
  MessageCircle,
  Package,
  Receipt,
  ShieldCheck,
  Sparkles,
  Target,
  Ticket,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import styles from './onePlatformPublicBenefit.module.css';

export function StackComparisonMiniVisual({ id }: { id: string }): JSX.Element {
  switch (id) {
    case 'donors':
      return (
        <div className={styles.destBubbleGrid} aria-hidden="true">
          <span className={`${styles.destBubble} ${styles.destBubbleRose}`}>
            <Target size={13} className={styles.destIconRose} />
            <strong>Goal planning</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleRose}`}>
            <Mail size={13} className={styles.destIconRose} />
            <strong>Donor communication</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <ShieldCheck size={13} className={styles.destIconGreen} />
            <strong>Donor restrictions</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleRose}`}>
            <Receipt size={13} className={styles.destIconRose} />
            <strong>501(c)(3) receipts</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGold}`}>
            <HeartHandshake size={13} className={styles.destIconGold} />
            <strong>Major gift moves</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <Sparkles size={13} className={styles.destIconViolet} />
            <strong>Pledge tracking</strong>
          </span>
        </div>
      );

    case 'grants':
      return (
        <div className={styles.destBubbleGrid} aria-hidden="true">
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <FileCheck2 size={13} className={styles.destIconViolet} />
            <strong>Grant writing</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <BookOpen size={13} className={styles.destIconViolet} />
            <strong>Cited memory</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <CalendarClock size={13} className={styles.destIconViolet} />
            <strong>Deadlines &amp; renewals</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGold}`}>
            <UserCheck size={13} className={styles.destIconGold} />
            <strong>Leader sign-off</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <ShieldCheck size={13} className={styles.destIconGreen} />
            <strong>Award compliance</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleTeal}`}>
            <TrendingUp size={13} className={styles.destIconTeal} />
            <strong>Budget narratives</strong>
          </span>
        </div>
      );

    case 'programs':
      return (
        <div className={styles.destBubbleGrid} aria-hidden="true">
          <span className={`${styles.destBubble} ${styles.destBubbleTeal}`}>
            <ClipboardList size={13} className={styles.destIconTeal} />
            <strong>Casework &amp; intake</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleAmber}`}>
            <Utensils size={13} className={styles.destIconAmber} />
            <strong>Meal planning</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <Truck size={13} className={styles.destIconGreen} />
            <strong>Food bank routes</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleAmber}`}>
            <Package size={13} className={styles.destIconAmber} />
            <strong>Pantry inventory</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleRose}`}>
            <ShieldCheck size={13} className={styles.destIconRose} />
            <strong>Private family rosters</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <Users size={13} className={styles.destIconViolet} />
            <strong>Outcome reporting</strong>
          </span>
        </div>
      );

    case 'finances':
      return (
        <div className={styles.destBubbleGrid} aria-hidden="true">
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <ShieldCheck size={13} className={styles.destIconGreen} />
            <strong>Donor restrictions</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <TrendingUp size={13} className={styles.destIconGreen} />
            <strong>Live ledger &amp; runway</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <Landmark size={13} className={styles.destIconGreen} />
            <strong>Form 990 &amp; board packets</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleTeal}`}>
            <Receipt size={13} className={styles.destIconTeal} />
            <strong>Restricted class tie-outs</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleViolet}`}>
            <HeartHandshake size={13} className={styles.destIconViolet} />
            <strong>Corporate matches</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGold}`}>
            <UserCheck size={13} className={styles.destIconGold} />
            <strong>Vendor approvals</strong>
          </span>
        </div>
      );

    case 'community':
    default:
      return (
        <div className={styles.destBubbleGrid} aria-hidden="true">
          <span className={`${styles.destBubble} ${styles.destBubbleAmber}`}>
            <Ticket size={13} className={styles.destIconAmber} />
            <strong>Apple Wallet Pass</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleGreen}`}>
            <MessageCircle size={13} className={styles.destIconGreen} />
            <strong>iMessage outreach</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleAmber}`}>
            <CalendarClock size={13} className={styles.destIconAmber} />
            <strong>Volunteer shifts</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleTeal}`}>
            <Users size={13} className={styles.destIconTeal} />
            <strong>Program impact</strong>
          </span>
          <span className={`${styles.destBubble} ${styles.destBubbleRose}`}>
            <HeartHandshake size={13} className={styles.destIconRose} />
            <strong>Every.org giving</strong>
          </span>
        </div>
      );
  }
}
