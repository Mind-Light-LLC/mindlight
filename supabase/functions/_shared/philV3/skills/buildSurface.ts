/**
 * Phil build_surface skill (Edge / Deno runtime).
 *
 * The "view composer": a `read_only` skill that turns "give me a dashboard for
 * the canopy program" into a `surface` block, which the client renders through
 * the surface protocol's component catalog.
 *
 * It emits DATA, never code. The model chooses which components to arrange and
 * what to bind them to; it never chooses a colour, a radius or a font, because
 * appearance lives entirely in `SurfaceRenderer`. That is what lets a surface
 * composed today still be correct after the design system moves.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * THE HONESTY RULE, AND WHY IT ABSTAINS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Every number in a surface is a BINDING to a fact the port supplied, never a
 * literal. The prompt says so twice and the schema pushes the same way. So the
 * failure mode is a tile that renders "Not yet" rather than a tile that renders
 * a plausible invented figure, and a reader can tell the difference.
 *
 * With no facts at all the skill ABSTAINS instead of composing. A surface of
 * entirely unresolved tiles looks like a working dashboard from a distance and
 * contains nothing, which is worse than saying there is nothing to show yet.
 *
 * read_only: `commit()` writes nothing. A surface is a view; the only
 * behaviour it can carry is an `ActionButton` naming an ALREADY REGISTERED
 * action, executed through the existing governed path, not by rendering.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`.
 */

import type {
  PhilV3Block,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { modelForTier } from '../mod.ts';
import { BUILD_SURFACE_CONTRACT } from './contracts.generated.ts';
import {
  buildSurfacePrompt,
  matchesBuildSurfaceIntent,
  SURFACE_PROPOSAL_SCHEMA,
} from './buildSurface.io.ts';

import { generateReviewed } from './generationReview.ts';
import { reviewSurface } from './surfaceReview.ts';

/** Abstain copy. Asserts nothing about the org; names no domain, URL, or email. */
const ABSTAIN_NO_FACTS =
  'There is not enough recorded yet for me to lay that out. ' +
  'Once the program has numbers on it, ask again and I will compose a view.';

const ABSTAIN_NO_SURFACE =
  'I could not compose a usable view for that. Try naming the program or the ' +
  'numbers you want to see together.';

const ABSTAIN_FACTS_UNAVAILABLE =
  'I could not load the records for this view. Reopen your workspace and try the view again.';

/** The completed-turn message: a structural acknowledgment, not an org claim. */
const SURFACE_READY_TEXT = 'Here is that view.';

/**
 * The facts a surface may bind to. The port resolves them from real rows; the
 * skill never reads the database itself and never accepts facts from the model.
 */
export interface SurfaceFactsPort {
  loadFacts(args: {
    nonprofitId: string;
    request: string;
  }): Promise<{ orgName: string; facts: Record<string, unknown> }>;
}

function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    cards: [],
    abstained: { reason },
  };
}

export interface CreateBuildSurfaceSkillOptions {
  factsPort: SurfaceFactsPort;
}

export function createBuildSurfaceSkill(options: CreateBuildSurfaceSkillOptions): Skill {
  const { factsPort } = options;

  return {
    contract: BUILD_SURFACE_CONTRACT,

    // Registered AFTER build_card: "build a form" is a card request, and the
    // negative guard in the predicate keeps form / letter / grant phrasing with
    // the skills that own it.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesBuildSurfaceIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const request = args.message.text;
      const nonprofitId = args.session.nonprofitId ?? '';
      if (!nonprofitId) return abstainDraft(ABSTAIN_NO_SURFACE);

      // (1) Resolve the facts FIRST. Composing before knowing what is real is
      // how a generator ends up inventing a number to fill a tile.
      let orgName = 'your organization';
      let facts: Record<string, unknown> = {};
      try {
        const loaded = await factsPort.loadFacts({ nonprofitId, request });
        orgName = loaded.orgName || orgName;
        facts = loaded.facts ?? {};
      } catch (_err) {
        return abstainDraft(ABSTAIN_FACTS_UNAVAILABLE);
      }

      if (Object.keys(facts).length === 0) {
        return abstainDraft(ABSTAIN_NO_FACTS);
      }

      const prompt = buildSurfacePrompt({ request, orgName, facts });
      const reviewed = await generateReviewed({
        provider: args.provider,
        request: {
          model: modelForTier(BUILD_SURFACE_CONTRACT.tier),
          system:
            'Compose a useful workspace view as JSON using only supplied data and supported components. Never write executable code or invent organization facts.',
          messages: [{ role: 'user', content: prompt }],
          jsonMode: true,
          responseSchema: SURFACE_PROPOSAL_SCHEMA,
          maxTokens: 2048,
        },
        review: (text) => reviewSurface(text, facts),
      });
      if (!reviewed.value)
        return {
          ...abstainDraft(ABSTAIN_NO_SURFACE),
          tokens: reviewed.tokens,
          modelId: reviewed.modelId,
        };
      const proposal = reviewed.value;

      const block: PhilV3Block = {
        kind: 'surface',
        ...(proposal.title ? { title: proposal.title } : {}),
        surface: {
          version: 1,
          root: proposal.root,
          nodes: proposal.nodes,
          // The facts travel WITH the surface, so re-rendering it later needs no
          // second model call and the bindings resolve against what was true.
          data: facts,
        },
      };

      return {
        text: SURFACE_READY_TEXT,
        reasoningSummary: null,
        tokens: reviewed.tokens,
        modelId: reviewed.modelId,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: null,
        cards: [],
        blocks: [block],
        abstained: null,
      };
    },

    // No-op commit: read_only writes nothing. Carries the block through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: null,
        cards: [],
        blocks: draft.blocks ?? [],
      });
    },
  };
}
