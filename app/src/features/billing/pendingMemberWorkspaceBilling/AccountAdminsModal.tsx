import React from 'react';
import { Mail, User, Users } from 'lucide-react';

import { formatWorkspaceMemberSubtitle } from './formatters';
import { Modal } from '@components/ui/Modal';
import type { PendingWorkspaceRosterMember } from './types';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  people: PendingWorkspaceRosterMember[];
  ownerAccountEmail: string | null;
};

export function AccountAdminsModal({ isOpen, onClose, people, ownerAccountEmail }: Props) {
  const mail = ownerAccountEmail?.trim() || null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" aria-label="Account admins">
      <Modal.Header title="Account Admins" icon={Users} onClose={onClose} />
      <Modal.Body padding="md" scrollable={false}>
        {people.length ? (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {people.map((member) => (
              <li
                key={member.userId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.7rem',
                  minWidth: 0,
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: 'rgba(255,252,246,0.95)',
                  border: '1px solid rgba(212, 175, 55, 0.16)',
                }}
              >
                {member.avatarUrl ? (
                  <img
                    src={member.avatarUrl}
                    alt=""
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '999px',
                      objectFit: 'cover',
                      border: '1px solid rgba(0,0,0,0.06)',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '999px',
                      background: 'rgba(212,175,55,0.14)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <User size={18} color="#B8941F" />
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      color: '#0f172a',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{member.fullName}</span>
                    {member.isWorkspaceAdmin ? (
                      <span
                        style={{
                          fontSize: '0.58rem',
                          fontWeight: 800,
                          letterSpacing: '0.07em',
                          textTransform: 'uppercase',
                          color: '#854d0e',
                          background:
                            'linear-gradient(180deg, rgba(212,175,55,0.22), rgba(212,175,55,0.12))',
                          padding: '3px 8px',
                          borderRadius: 8,
                          border: '1px solid rgba(180,140,40,0.25)',
                        }}
                      >
                        Admin
                      </span>
                    ) : null}
                  </div>
                  <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: 3 }}>
                    {formatWorkspaceMemberSubtitle(member)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No admins listed yet.</div>
        )}

        <div
          style={{
            marginTop: '1.1rem',
            paddingTop: '1rem',
            borderTop: '1px solid rgba(15,23,42,0.08)',
          }}
        >
          <div
            style={{
              fontSize: '0.62rem',
              fontWeight: 800,
              letterSpacing: '0.11em',
              textTransform: 'uppercase',
              color: '#64748b',
            }}
          >
            Owner&apos;s account email
          </div>
          {mail ? (
            <a
              href={`mailto:${encodeURIComponent(mail)}`}
              style={{
                marginTop: '0.45rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#a16207',
                textDecoration: 'none',
              }}
            >
              <Mail size={15} aria-hidden />
              {mail}
            </a>
          ) : (
            <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '0.4rem' }}>
              Not on file for this workspace.
            </div>
          )}
        </div>
      </Modal.Body>
    </Modal>
  );
}
