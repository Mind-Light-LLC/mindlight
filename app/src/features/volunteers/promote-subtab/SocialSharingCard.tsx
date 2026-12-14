import React from 'react';
import { Share2, Instagram, Facebook, Twitter, Linkedin, ArrowUpRight } from 'lucide-react';
import { FONT } from './constants';
import type { PromoteNonprofit } from './types';

interface SocialSharingCardProps {
  nonprofit?: PromoteNonprofit;
  /**
   * ABSOLUTE url of the volunteer page, scheme included. It used to arrive
   * scheme-less and every share link below re-added `https://`, which broke the
   * moment the link had to work on a preview origin as well as production.
   */
  signupUrl: string;
}

const SocialSharingCard = ({ nonprofit, signupUrl }: SocialSharingCardProps) => (
  <div
    style={{
      background: 'var(--ml-glass-surface-bg, #fff)',
      borderRadius: '14px',
      border: '1px solid rgba(0,0,0,0.06)',
      padding: '1.5rem',
      fontFamily: FONT,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
      <Share2 size={18} color="var(--ml-accent-volunteers, #7c3aed)" />
      <h4
        style={{
          margin: 0,
          fontSize: '0.95rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          fontFamily: FONT,
        }}
      >
        Post to Social Media
      </h4>
    </div>
    <p
      style={{
        margin: 0,
        fontSize: '0.8rem',
        color: 'var(--ml-color-text-muted, #666)',
        marginBottom: '1rem',
        fontFamily: FONT,
        lineHeight: '1.5',
      }}
    >
      Click a platform to open its posting page. Share your volunteer signup link directly.
    </p>
    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
      {(() => {
        const shareText = `🙌 We need volunteers! Join ${nonprofit?.name || 'our organization'} and make a real impact in your community.`;
        const shareUrl = signupUrl;

        const platforms = [
          {
            icon: Instagram,
            label: 'Instagram',
            color: 'var(--ml-brand-instagram, #E4405F)',
            gradient:
              'linear-gradient(45deg, var(--ml-brand-instagram-start, #833AB4), var(--ml-brand-instagram-mid, #FD1D1D), var(--ml-brand-instagram-end, #FCB045))',
            // IG doesn&apos;t have a web share URL — opens their create flow
            onClick: () => window.open('https://www.instagram.com/create/story', '_blank'),
          },
          {
            icon: Facebook,
            label: 'Facebook',
            color: 'var(--ml-brand-facebook, #1877F2)',
            onClick: () =>
              window.open(
                `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareText)}`,
                '_blank',
                'width=600,height=400',
              ),
          },
          {
            icon: Twitter,
            label: 'X / Twitter',
            color: 'var(--ml-color-text-primary, #000)',
            onClick: () =>
              window.open(
                `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`,
                '_blank',
                'width=600,height=400',
              ),
          },
          {
            icon: Linkedin,
            label: 'LinkedIn',
            color: 'var(--ml-brand-linkedin, #0A66C2)',
            onClick: () =>
              window.open(
                `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent('Volunteer Opportunity')}&summary=${encodeURIComponent(shareText)}`,
                '_blank',
                'width=600,height=500',
              ),
          },
        ];

        return platforms.map((social) => (
          <button
            key={social.label}
            onClick={social.onClick}
            style={{
              padding: '0.65rem 1.2rem',
              background: 'var(--ml-glass-surface-bg, #fff)',
              color: 'var(--ml-color-text-muted, #555)',
              border: '1px solid rgba(0,0,0,0.08)',
              borderRadius: '12px',
              fontSize: '0.78rem',
              fontWeight: '700',
              cursor: 'pointer',
              fontFamily: FONT,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s ease',
              position: 'relative',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = `${social.color}08`;
              e.currentTarget.style.borderColor = `${social.color}30`;
              e.currentTarget.style.color = social.color;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#fff';
              e.currentTarget.style.borderColor = 'rgba(0,0,0,0.08)';
              e.currentTarget.style.color = '#555';
            }}
          >
            <social.icon size={16} />
            {social.label}
            <ArrowUpRight size={12} style={{ opacity: 0.5 }} />
          </button>
        ));
      })()}
    </div>
    <div
      style={{
        marginTop: '1rem',
        padding: '0.6rem 0.8rem',
        background: 'rgba(124,58,237,0.04)',
        borderRadius: '8px',
        fontSize: '0.72rem',
        color: '#888',
        fontFamily: FONT,
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      💡 Tip: Copy your signup link above, then paste it into your post for easy volunteer sign-ups.
    </div>
  </div>
);

export default SocialSharingCard;
