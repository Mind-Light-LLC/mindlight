import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findStakeholderRoom } from '@api';
import {
  listSealedPacketContext,
  revokeSealedPacketAccess,
  sendSealedPacket,
  type PartnerRoomTarget,
  type SealedPacketReceipt,
} from '@api/domains/network/magicPacketApi';
import { StakeholderSideInspector } from './StakeholderSideInspector';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

const saveSpy = vi.fn();

vi.mock('jspdf', () => ({
  jsPDF: vi.fn().mockImplementation(function MockJsPdf() {
    return {
      internal: {
        pageSize: { getWidth: () => 215.9, getHeight: () => 279.4 },
        getNumberOfPages: () => 1,
      },
      getNumberOfPages: () => 1,
      setPage: vi.fn(),
      setFillColor: vi.fn(),
      setDrawColor: vi.fn(),
      setTextColor: vi.fn(),
      setLineWidth: vi.fn(),
      setFont: vi.fn(),
      setFontSize: vi.fn(),
      rect: vi.fn(),
      line: vi.fn(),
      roundedRect: vi.fn(),
      text: vi.fn(),
      addImage: vi.fn(),
      addPage: vi.fn(),
      splitTextToSize: (s: string) => [s],
      getTextWidth: (s: string) => s.length * 1.5,
      save: saveSpy,
    };
  }),
}));

vi.mock('@api/domains/network/magicPacketApi', async () => {
  const actual = await vi.importActual<typeof import('@api/domains/network/magicPacketApi')>(
    '@api/domains/network/magicPacketApi',
  );
  return {
    ...actual,
    listSealedPacketContext: vi.fn(),
    sendSealedPacket: vi.fn(),
    revokeSealedPacketAccess: vi.fn(),
  };
});

const MOCK_PARTNER_ROOM: PartnerRoomTarget = {
  bilateralGrantId: 'bg-sierra-1',
  granteePrincipalId: 'principal-sierra',
  partnerName: 'Sierra Valley Foundation',
  relationshipKind: 'foundation_grantee_room',
  grantedScopes: ['assertions:read', 'financials:summary'],
  expiresAt: '2026-12-31T00:00:00Z',
};

const MOCK_RECEIPT: SealedPacketReceipt = {
  threadId: 'thread-1',
  accessGrantId: 'grant-1',
  bilateralGrantId: 'bg-sierra-1',
  recipientName: 'Sierra Valley Foundation',
  recipientEmail: null,
  deliveryMode: 'live_time_bounded_room',
  stage: 'opened',
  sentAt: '2026-12-06T10:00:00Z',
  openedAt: '2026-12-06T15:00:00Z',
  repliedAt: null,
  revokedAt: null,
  expiresAt: '2026-12-20T10:00:00Z',
};

describe('StakeholderSideInspector', () => {
  beforeEach(() => {
    saveSpy.mockReset();
    vi.mocked(listSealedPacketContext).mockReset();
    vi.mocked(sendSealedPacket).mockReset();
    vi.mocked(revokeSealedPacketAccess).mockReset();
    vi.mocked(listSealedPacketContext).mockResolvedValue({
      data: {
        nonprofitId: 'org-1',
        dataRoomStatus: 'published',
        standardRoomEnabled: true,
        allowedSections: ['overview'],
        partnerRooms: [MOCK_PARTNER_ROOM],
        receipts: [MOCK_RECEIPT],
      },
      error: null,
    });
  });

  it('defaults to direct Records Table without a 4-tab bar, strips raw SQL/API/dot-slug identifiers, and toggles Export/Share/Audit tools', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onRelaySent = vi.fn();

    const { container } = render(
      <StakeholderSideInspector
        kind="foundation"
        card={card}
        data={data}
        orgName="East Bay Community Foundation"
        nonprofitId="org-1"
        onRelaySent={onRelaySent}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByTestId('inspector-records-pane')).toBeInTheDocument();
    expect(screen.queryByTestId('stakeholder-card-lineage')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('inspector-tab-pdf'));
    expect(screen.getByTestId('inspector-pdf-pane')).toBeInTheDocument();
    expect(screen.getByTestId('inspector-pdf-clause')).toHaveTextContent('disallowed');
    expect(container.textContent).not.toContain('foundations.drawdowns.verify');
    expect(container.textContent).not.toContain('@api/');
    expect(container.textContent).not.toContain(card.lineage.tables[0]);

    fireEvent.click(screen.getByTestId('inspector-tab-audit'));
    const auditPane = screen.getByTestId('inspector-audit-pane');
    expect(auditPane).toHaveTextContent('Restricted people records isolated');
    expect(auditPane.textContent).not.toContain('people.restricted');
    expect(auditPane.textContent).not.toContain('foundations.mobile.check_milestone');

    fireEvent.click(screen.getByTestId('inspector-tab-relay'));
    expect(screen.getByTestId('inspector-relay-pane')).toBeInTheDocument();
    expect(screen.getByTestId('inspector-relay-redaction').textContent).not.toMatch(/HUMAN_ONLY/);
    fireEvent.click(screen.getByTestId('inspector-send-relay-btn'));

    expect(onRelaySent).toHaveBeenCalledWith(
      expect.objectContaining({
        cardKey: card.key,
        destination: 'nonprofit',
      }),
    );
  });

  it('mounts WYSIWYG US-Letter PacketPreviewSheet in Tab 2 with DRAFT/ATTESTED toggle and jsPDF export', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    render(
      <StakeholderSideInspector
        kind="foundation"
        card={card}
        data={data}
        orgName="East Bay Community Foundation"
        nonprofitId="org-1"
        initialTab="pdf"
      />,
    );

    const sheet = screen.getByTestId('packet-preview-sheet');
    expect(sheet).toHaveAttribute('data-page-size', 'letter');
    expect(screen.getByText('US Letter (8.5 x 11 in)')).toBeInTheDocument();
    expect(screen.getByTestId('packet-draft-watermark')).toHaveTextContent('DRAFT');

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    expect(saveSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('inspector-attest-btn'));
    expect(screen.queryByTestId('packet-draft-watermark')).not.toBeInTheDocument();
    expect(screen.getByText('Attested final')).toBeInTheDocument();
  });

  it('mounts SealedPacketSendDrawer in Tab 3 with Redaction Lock Strip, partner/email send, and live receipt trail', async () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onRelaySent = vi.fn();

    vi.mocked(sendSealedPacket).mockResolvedValue({
      data: {
        receipt: {
          threadId: 'thread-new',
          accessGrantId: 'grant-new',
          bilateralGrantId: 'bg-sierra-1',
          recipientName: 'Sierra Valley Foundation',
          recipientEmail: null,
          deliveryMode: 'live_time_bounded_room',
          stage: 'sent',
          sentAt: '2026-12-07T14:00:00Z',
          openedAt: null,
          repliedAt: null,
          revokedAt: null,
          expiresAt: '2026-12-21T14:00:00Z',
        },
        magicUrlPath: '/packet/abc123',
      },
      error: null,
    });
    vi.mocked(revokeSealedPacketAccess).mockResolvedValue({
      data: { threadId: 'thread-1', stage: 'revoked', revokedAt: '2026-12-07T15:00:00Z' },
      error: null,
    });

    render(
      <StakeholderSideInspector
        kind="foundation"
        card={card}
        data={data}
        orgName="East Bay Community Foundation"
        nonprofitId="org-1"
        initialTab="relay"
        onRelaySent={onRelaySent}
      />,
    );

    expect(screen.getByTestId('inspector-redaction-lock-strip')).toHaveTextContent(
      'Excluded: individual donor PII, survivor/client identities, staff home data',
    );
    await waitFor(() => {
      expect(screen.getByText('Sierra Valley Foundation')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('inspector-open-sealed-drawer-btn'));
    const drawer = screen.getByTestId('sealed-packet-send-drawer');
    expect(drawer).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole('button', { name: /Send sealed packet/i }));
    await waitFor(() => {
      expect(sendSealedPacket).toHaveBeenCalledWith(
        expect.objectContaining({
          senderOrgId: 'org-1',
          recipientKind: 'partner_room',
          partnerGrantId: 'bg-sierra-1',
        }),
      );
    });
    expect(onRelaySent).toHaveBeenCalled();

    const revokeButtons = screen.getAllByRole('button', { name: /Revoke Access/i });
    fireEvent.click(revokeButtons[revokeButtons.length - 1]);
    await waitFor(() => {
      expect(revokeSealedPacketAccess).toHaveBeenCalledWith(
        expect.objectContaining({ nonprofitId: 'org-1', threadId: 'thread-1' }),
      );
    });
  });
});
