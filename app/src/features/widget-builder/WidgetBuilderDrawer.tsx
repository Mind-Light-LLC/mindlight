// dialog-contract: exempt -- delegates dialog contract to WorkspaceDrawerShell
import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as WApi from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { WorkspaceDrawerShell } from '@components/ui/stencils';
import { trackEvent } from '@lib/monitoring';
import { surface, workspaceAccent } from '@styles/tokens';
import { BuilderRequestForm } from './BuilderRequestForm';
import { CURATED_PROVENANCE, ProposalReview, isValidReviewDescriptor } from './ProposalReview';
import type * as PR from './ProposalReview';
import type * as BT from './builderTypes';
import s from './widgetBuilder.module.css';

type ReviewTuple = [PR.ReviewDescriptor, PR.ReviewDescriptor, BT.BuilderProvenance | null];
type BusyMode = 'idle' | 'proposing' | 'saving';

export type LiveWidgetBuilderDrawerProps = Omit<
  BT.WidgetBuilderDrawerProps,
  'onPropose' | 'onSave'
> & {
  nonprofitId?: string | null;
  initialProposal?: PR.LiveProposalEnvelope | PR.StarterKitDescriptor | null;
  placementKey?: string | null;
  onPropose?: (
    input: Parameters<BT.WidgetBuilderDrawerProps['onPropose']>[0],
  ) => Promise<BT.ProposalOutcome | { ok: true; proposal: PR.LiveProposalEnvelope }>;
  onSave?: (input: BT.SaveWidgetInput) => Promise<BT.SaveOutcome>;
  onConfirmKit?: (input: {
    kit: PR.StarterKitDescriptor;
    provenance: BT.BuilderProvenance | null;
    pageId: string | null;
  }) => Promise<BT.SaveOutcome>;
};

const tabTitle = (t: BT.BuilderTab): string =>
  t === 'financials' ? 'Finances' : `${t[0].toUpperCase()}${t.slice(1)}`;
const CARD_TABS = new Set(['grants', 'donors', 'programs', 'financials']);
const toCardTab = (r: string, fb: BT.BuilderTab): BT.BuilderTab => {
  const t = r.trim().toLowerCase() === 'finances' ? 'financials' : r.trim().toLowerCase();
  return CARD_TABS.has(t) ? (t as BT.BuilderTab) : fb;
};
const toReview = (
  r?: PR.LiveProposalEnvelope | PR.StarterKitDescriptor | null,
): ReviewTuple | null =>
  !r ? null : 'descriptor' in r ? [r.descriptor, r.descriptor, r.provenance ?? null] : [r, r, null];
async function persistPlacements(
  org: string,
  d: PR.ReviewDescriptor,
  tab: BT.BuilderTab,
  pg: string | null,
  hint: string | null,
) {
  const byTab = new Map<BT.BuilderTab, string[]>();
  const items = d.kind === 'kit' ? d.items : [{ tab, workflowKey: hint ?? undefined }];
  for (const i of items) {
    const [t, wk] = [toCardTab(i.tab, tab), i.workflowKey];
    const [cur, keys] = [byTab.get(t) ?? [], WApi.WORKSPACE_CARD_KEYS[t]];
    const k =
      wk && WApi.isWorkspaceCardKey(t, wk) ? wk : (keys.find((x) => !cur.includes(x)) ?? keys[0]);
    if (!cur.includes(k)) cur.push(k);
    byTab.set(t, cur);
  }
  for (const [t, keys] of byTab) {
    const p = t === tab ? pg : null;
    const cur = await WApi.workspaceCardLayoutApi.load(org, t, p);
    if (cur.error || !cur.data) return cur.error?.message || 'Layout read failed.';
    if (!cur.data.arranged) {
      const drafts = keys.map((key) => ({ key }));
      const res = await WApi.workspaceCardLayoutApi.arrange(org, t, p, drafts);
      if (res.error || !res.data) return res.error?.message || 'Starter layout save failed.';
    } else {
      for (const k of keys) {
        const res = await WApi.workspaceWorkflowPlacementApi.keep(org, t, p, k);
        if (res.error || !res.data) return res.error?.message || 'Placement save failed.';
      }
    }
  }
  return null;
}
export function WidgetBuilderDrawer(p: LiveWidgetBuilderDrawerProps) {
  const [programs, initPage, initProp] = [
    p.programs ?? [],
    p.initialPageId ?? null,
    p.initialProposal ?? null,
  ];
  const [[kind, prompt], setForm] = useState<[BT.BuilderKind, string]>(['task', '']);
  const [[pageId, programId], setDest] = useState<[string | null, string]>([initPage, '']);
  const [review, setReview] = useState<ReviewTuple | null>(() => toReview(initProp));
  const [[busy, error], setStatus] = useState<[BusyMode, string | null]>(['idle', null]);
  const seq = useRef(0);
  const fail = (msg: string) => setStatus(['idle', msg]);

  useEffect(() => {
    seq.current += 1;
    if (!p.open) return;
    setForm(['task', '']);
    setDest([initPage, '']);
    setReview(toReview(initProp));
    setStatus(['idle', null]);
    trackEvent('widget_builder_opened', { tab: p.tab, has_initial_proposal: Boolean(initProp) });
  }, [p.open, p.tab, initPage, initProp]);

  async function runTurn(mode: BusyMode, fallback: string, fn: (turn: number) => Promise<void>) {
    const turn = ++seq.current;
    setStatus([mode, null]);
    try {
      await fn(turn);
    } catch {
      if (turn === seq.current) fail(fallback);
    } finally {
      setStatus((cur) => (turn === seq.current ? ['idle', cur[1]] : cur));
    }
  }

  function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fn = p.onPropose;
    const text = prompt.trim();
    if (
      !fn ||
      ((text.length < 8 || text.length > 1200) &&
        (fail('Describe one job in 8 to 1,200 characters.'), true))
    )
      return;
    setReview(null);
    trackEvent('widget_proposal_requested', { tab: p.tab, kind, prompt_char_len: text.length });
    void runTurn('proposing', 'Phil could not draft a widget. Try again.', async (turn) => {
      const out = await fn({ tab: p.tab, kind, prompt: text });
      if (turn !== seq.current) return;
      if (!('proposal' in out)) fail(out.error);
      else {
        const d = out.proposal.descriptor;
        if (d.kind !== 'kit' && (d.tab !== p.tab || d.kind !== kind)) {
          fail('The proposal did not match this workspace. Try again.');
        } else setReview([d, d, out.proposal.provenance ?? null]);
      }
    });
  }

  const [orig, desc, prov] = review ?? [null, null, null];
  const okPage = pageId === null || p.pages.some((i) => i.id === pageId);
  const okDest = Boolean(
    desc && okPage && (desc.kind !== 'tool' || programs.some((i) => i.id === programId)),
  );

  function save() {
    if (!review || !desc || busy !== 'idle') return;
    const orgId = p.nonprofitId?.trim() ?? '';
    if (!isValidReviewDescriptor(desc, okDest)) {
      fail('Review the widget and choose an available page and program before adding it.');
      return;
    }
    if (!orgId && !(desc.kind === 'kit' ? p.onConfirmKit : p.onSave)) {
      fail('Confirmation handler is not configured for this workspace.');
      return;
    }
    void runTurn('saving', 'The widget was not confirmed. Refresh and retry.', async (turn) => {
      const clean = { ...desc, title: desc.title.trim() } as PR.ReviewDescriptor;
      if (orgId) {
        const err = await persistPlacements(orgId, clean, p.tab, pageId, p.placementKey ?? null);
        if (turn !== seq.current || (err && (fail(err), true))) return;
      }
      if (clean.kind === 'kit' && p.onConfirmKit) {
        const res = await p.onConfirmKit({ kit: clean, provenance: prov, pageId });
        if (turn !== seq.current || ('error' in res && (fail(res.error), true))) return;
      } else if (clean.kind !== 'kit' && p.onSave) {
        const prog = clean.kind === 'tool' ? programId : null;
        const provVal = prov ?? CURATED_PROVENANCE;
        const res = await p.onSave({
          descriptor: clean,
          provenance: provVal,
          pageId,
          programId: prog,
        });
        if (turn !== seq.current || ('error' in res && (fail(res.error), true))) return;
      }
      trackEvent('widget_saved', { tab: p.tab, kind: clean.kind });
      p.onClose();
    });
  }

  const [isKit, locked] = [desc?.kind === 'kit', busy !== 'idle'];
  const canSave = Boolean(desc && isValidReviewDescriptor(desc, okDest));
  const confirmLabel = isKit ? 'Confirm starter kit' : 'Add widget';
  const btnText =
    busy === 'saving' ? (isKit ? 'Confirming starter kit…' : 'Adding widget…') : confirmLabel;
  const onCancel = () => (p.onPropose ? (setReview(null), setStatus(['idle', null])) : p.onClose());
  const renderPick = (isPage: boolean) => {
    const [id, lbl] = isPage
      ? ['widget-builder-page', 'Page']
      : ['widget-builder-program', 'Program'];
    const first = isPage ? 'Overview' : 'Choose a program';
    const opts = [
      { value: '', label: first },
      ...(isPage ? p.pages : programs).map((i) => ({ value: i.id, label: i.title })),
    ];
    return (
      <>
        <label className={s.fieldLabel} htmlFor={id}>
          {lbl}
        </label>
        <CustomSelect
          id={id}
          aria-label={lbl}
          style={{ width: '100%' }}
          value={isPage ? (pageId ?? '') : programId}
          disabled={locked}
          onChange={(e) =>
            setDest(isPage ? [e.target.value || null, programId] : [pageId, e.target.value])
          }
          options={opts}
        />
      </>
    );
  };
  const provText = prov
    ? `${prov.provider} ${prov.modelId} · ${new Date(prov.proposedAt).toLocaleString()}`
    : 'Mind Light standard setup';
  const renderMain = () => {
    if (review && desc && orig) {
      return (
        <>
          <div className={s.reviewIntro}>
            <p className={s.eyebrow}>Proposed {desc.kind}</p>
            <h3 className={s.proposalTitle}>{desc.title}</h3>
            <p className={s.copy}>Review what Phil drafted before confirming.</p>
          </div>
          <ProposalReview
            descriptor={desc}
            original={orig}
            disabled={locked}
            onChange={(next) => setReview((c) => (c ? [c[0], next, c[2]] : c))}
          />
          <div className={s.destination}>
            {renderPick(true)}
            {desc.kind === 'tool' ? renderPick(false) : null}
            {desc.kind === 'tool' && !programs.length && (
              <p className={s.helper}>Create a program first.</p>
            )}
          </div>
          <p className={s.provenance}>Proposed by {provText}</p>
          <p className={s.helper}>Nothing is installed until you confirm ({confirmLabel}).</p>
        </>
      );
    }
    if (p.onPropose) {
      return (
        <>
          <p className={s.helper}>Tools are Free. Nothing is installed until you confirm.</p>
          <BuilderRequestForm
            tab={p.tab}
            kind={kind}
            prompt={prompt}
            busy={locked}
            onKindChange={(k) => setForm([k, prompt])}
            onPromptChange={(v) => setForm([kind, v])}
            onSubmit={propose}
          />
        </>
      );
    }
    return (
      <div className={s.reviewIntro}>
        <p className={s.eyebrow}>Starter kit review</p>
        <h3 className={s.proposalTitle}>Starter queue is clear</h3>
        <p className={s.copy}>Nothing is installed until you confirm.</p>
        <button type="button" className={s.secondaryButton} onClick={p.onClose}>
          Close
        </button>
      </div>
    );
  };
  const footer = review ? (
    <div className={s.actions}>
      <button type="button" className={s.secondaryButton} disabled={locked} onClick={onCancel}>
        {p.onPropose ? 'Change request' : 'Cancel'}
      </button>
      <button
        type="button"
        className={s.primaryButton}
        disabled={locked || !canSave}
        onClick={save}
      >
        {btnText}
      </button>
    </div>
  ) : null;

  return (
    <WorkspaceDrawerShell
      open={p.open}
      onClose={() => !locked && p.onClose()}
      title={review ? (isKit ? 'Review starter kit' : 'Review widget') : 'Build with Phil'}
      subtitle={tabTitle(p.tab)}
      eyebrow="Workspace widgets"
      accent={workspaceAccent[p.tab]}
      width="560px"
      style={{ background: surface.raised }}
      footer={footer}
    >
      <div className={s.body}>
        {renderMain()}
        {error ? (
          <p role="alert" className={s.error}>
            {error}
          </p>
        ) : null}
      </div>
    </WorkspaceDrawerShell>
  );
}
