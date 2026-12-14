import {
  GENESIS_MAX_DESCRIPTION,
  type EditableCard,
  type GenesisCapabilities,
  type GenesisCannotShow,
  type GenesisPhase,
  type GenesisProposalV1,
  type GenesisProposedCard,
  type SheetColumn,
  type SheetPreview,
} from './genesisTypes';
import { GENESIS_COPY } from './genesisCopy';

export interface GenesisTouched {
  name: boolean;
  iconId: boolean;
  colorId: boolean;
}

export interface GenesisState {
  phase: GenesisPhase;
  description: string;
  name: string;
  iconId: string;
  colorId: string;
  touched: GenesisTouched;
  sheet: SheetPreview | null;
  proposal: GenesisProposalV1 | null;
  columns: readonly SheetColumn[];
  cards: readonly EditableCard[];
  cannotShow: readonly GenesisCannotShow[];
  lastAskedDescription: string | null;
  lastAskedSheetName: string | null;
  activeRequestId: number;
  errorCode: string | null;
  errorReturnTo: 'idle' | 'proposed' | 'editing' | null;
  cannotBuildReason: string | null;
  editedFields: readonly string[];
  capabilities: GenesisCapabilities;
}

export type GenesisAction =
  | { type: 'EDIT_DESCRIPTION'; value: string }
  | { type: 'ATTACH_SHEET'; sheet: SheetPreview }
  | { type: 'REMOVE_SHEET' }
  | { type: 'ASK_PHIL'; requestId: number }
  | { type: 'PROPOSAL_OK'; requestId: number; proposal: GenesisProposalV1 }
  | { type: 'PROPOSAL_CANNOT_BUILD'; requestId: number; reason: string }
  | { type: 'PROPOSAL_FAILED'; requestId: number; code: string }
  | { type: 'ABORT' }
  | { type: 'EDIT_NAME'; value: string }
  | { type: 'EDIT_ICON'; iconId: string }
  | { type: 'EDIT_COLOR'; colorId: string }
  | { type: 'EDIT_COLUMN'; index: number; column: SheetColumn }
  | { type: 'TOGGLE_CARD'; key: string; checked: boolean }
  | { type: 'CONVERT_CANNOT_SHOW'; topic: string }
  | { type: 'CREATE' }
  | { type: 'CREATE_OK' }
  | { type: 'CREATE_FAILED'; code: string }
  | { type: 'RETRY'; requestId?: number }
  | { type: 'DISMISS' };

export function createInitialGenesisState(
  capabilities: GenesisCapabilities = { customLists: false },
): GenesisState {
  return {
    phase: 'idle',
    description: '',
    name: '',
    iconId: 'cases',
    colorId: 'cases',
    touched: { name: false, iconId: false, colorId: false },
    sheet: null,
    proposal: null,
    columns: [],
    cards: [],
    cannotShow: [],
    lastAskedDescription: null,
    lastAskedSheetName: null,
    activeRequestId: 0,
    errorCode: null,
    errorReturnTo: null,
    cannotBuildReason: null,
    editedFields: [],
    capabilities,
  };
}

function addEdited(state: GenesisState, field: string): readonly string[] {
  if (state.proposal === null || state.editedFields.includes(field)) return state.editedFields;
  return [...state.editedFields, field];
}

function slugifyTopic(topic: string, existingKeys: ReadonlySet<string>): string {
  const base =
    topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'custom-list';
  const normalized = /^[a-z]/.test(base) ? base : `list-${base}`;
  if (!existingKeys.has(normalized)) return normalized;
  let suffix = 2;
  while (existingKeys.has(`${normalized}-${suffix}`)) suffix += 1;
  return `${normalized}-${suffix}`;
}

function requiresCustomLists(card: GenesisProposedCard): boolean {
  return (
    card.spec.kind === 'list' || card.source.kind === 'new_list' || card.source.kind === 'sheet'
  );
}

function partitionProposalCards(
  proposal: GenesisProposalV1,
  capabilities: GenesisCapabilities,
): { cards: EditableCard[]; cannotShow: GenesisCannotShow[] } {
  const cards: EditableCard[] = [];
  const cannotShow: GenesisCannotShow[] = [...proposal.cannotShow];
  for (const card of proposal.cards) {
    if (!capabilities.customLists && requiresCustomLists(card)) {
      cannotShow.push({
        topic: card.title,
        reason: 'lists_unavailable',
        detail: GENESIS_COPY.starters.cannotShowDisabledTitle,
      });
    } else {
      cards.push({ ...card, checked: true, origin: 'phil' });
    }
  }
  return { cards, cannotShow };
}

function isEditablePhase(phase: GenesisPhase): boolean {
  return (
    phase === 'idle' ||
    phase === 'proposed' ||
    phase === 'editing' ||
    phase === 'cannot_build' ||
    phase === 'error'
  );
}

export function isDescriptionStale(state: GenesisState): boolean {
  if (!state.proposal && state.phase !== 'cannot_build') return false;
  const trimmed = state.description.trim();
  const sheetName = state.sheet?.fileName ?? null;
  return trimmed !== (state.lastAskedDescription ?? '') || sheetName !== state.lastAskedSheetName;
}

function editIdentity(
  state: GenesisState,
  field: 'name' | 'iconId' | 'colorId',
  value: string,
): GenesisState {
  if (!isEditablePhase(state.phase)) return state;
  return {
    ...state,
    phase: state.phase === 'proposed' ? 'editing' : state.phase,
    [field]: value,
    touched: { ...state.touched, [field]: true },
    editedFields: addEdited(state, field),
  };
}

export function genesisReducer(state: GenesisState, action: GenesisAction): GenesisState {
  switch (action.type) {
    case 'EDIT_DESCRIPTION': {
      const description = action.value.slice(0, GENESIS_MAX_DESCRIPTION);
      if (state.phase === 'proposing') {
        return { ...state, phase: 'idle', description, activeRequestId: state.activeRequestId + 1 };
      }
      if (state.phase === 'cannot_build') {
        return { ...state, phase: 'idle', description, cannotBuildReason: null };
      }
      return isEditablePhase(state.phase) ? { ...state, description } : state;
    }

    case 'ATTACH_SHEET':
      return isEditablePhase(state.phase)
        ? { ...state, sheet: action.sheet, columns: [...action.sheet.columns] }
        : state;

    case 'REMOVE_SHEET':
      return isEditablePhase(state.phase) ? { ...state, sheet: null, columns: [] } : state;

    case 'ASK_PHIL': {
      const hasInput = state.description.trim().length > 0 || state.sheet !== null;
      const canAsk =
        state.phase === 'idle' ||
        ((state.phase === 'proposed' || state.phase === 'editing') && isDescriptionStale(state));
      if (!hasInput || !canAsk) return state;
      return {
        ...state,
        phase: 'proposing',
        activeRequestId: action.requestId,
        errorCode: null,
        errorReturnTo: null,
        cannotBuildReason: null,
      };
    }

    case 'PROPOSAL_OK': {
      if (state.phase !== 'proposing' || action.requestId !== state.activeRequestId) return state;
      const { cards, cannotShow } = partitionProposalCards(action.proposal, state.capabilities);
      return {
        ...state,
        phase: 'proposed',
        proposal: action.proposal,
        name: state.touched.name ? state.name : action.proposal.name,
        iconId: state.touched.iconId ? state.iconId : action.proposal.iconId,
        colorId: state.touched.colorId ? state.colorId : action.proposal.colorId,
        cards,
        cannotShow,
        lastAskedDescription: state.description.trim(),
        lastAskedSheetName: state.sheet?.fileName ?? null,
        errorCode: null,
        errorReturnTo: null,
        cannotBuildReason: null,
        editedFields: [],
      };
    }

    case 'PROPOSAL_CANNOT_BUILD': {
      if (state.phase !== 'proposing' || action.requestId !== state.activeRequestId) return state;
      return {
        ...state,
        phase: 'cannot_build',
        cannotBuildReason: action.reason,
        lastAskedDescription: state.description.trim(),
        lastAskedSheetName: state.sheet?.fileName ?? null,
        errorCode: null,
        errorReturnTo: null,
      };
    }

    case 'PROPOSAL_FAILED':
      if (state.phase !== 'proposing' || action.requestId !== state.activeRequestId) return state;
      return { ...state, phase: 'error', errorCode: action.code, errorReturnTo: 'idle' };

    case 'ABORT':
      return state.phase === 'proposing'
        ? { ...state, phase: 'idle', activeRequestId: state.activeRequestId + 1 }
        : state;

    case 'EDIT_NAME':
      return editIdentity(state, 'name', action.value);
    case 'EDIT_ICON':
      return editIdentity(state, 'iconId', action.iconId);
    case 'EDIT_COLOR':
      return editIdentity(state, 'colorId', action.colorId);

    case 'EDIT_COLUMN': {
      if (
        !isEditablePhase(state.phase) ||
        action.index < 0 ||
        action.index >= state.columns.length
      ) {
        return state;
      }
      return {
        ...state,
        phase: state.phase === 'proposed' ? 'editing' : state.phase,
        columns: state.columns.map((col, idx) => (idx === action.index ? action.column : col)),
        editedFields: addEdited(state, 'columns'),
      };
    }

    case 'TOGGLE_CARD': {
      if (
        (state.phase !== 'proposed' && state.phase !== 'editing') ||
        !state.cards.some((c) => c.key === action.key)
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'editing',
        cards: state.cards.map((c) =>
          c.key === action.key ? { ...c, checked: action.checked } : c,
        ),
        editedFields: addEdited(state, 'cards'),
      };
    }

    case 'CONVERT_CANNOT_SHOW': {
      if (
        (state.phase !== 'proposed' && state.phase !== 'editing') ||
        !state.capabilities.customLists
      ) {
        return state;
      }
      const target = state.cannotShow.find((item) => item.topic === action.topic);
      if (!target) return state;
      const newCard: EditableCard = {
        key: slugifyTopic(target.topic, new Set(state.cards.map((c) => c.key))),
        title: target.topic,
        reason: target.detail,
        source: { kind: 'new_list', listName: target.topic },
        spec: { kind: 'list', listName: target.topic, mark: 'table' },
        checked: true,
        origin: 'user',
      };
      return {
        ...state,
        phase: 'editing',
        cannotShow: state.cannotShow.filter((item) => item.topic !== action.topic),
        cards: [...state.cards, newCard],
        editedFields: addEdited(state, 'cards'),
      };
    }

    case 'CREATE': {
      const canCreate =
        state.phase === 'idle' ||
        state.phase === 'proposed' ||
        state.phase === 'editing' ||
        state.phase === 'cannot_build';
      if (!canCreate || !state.name.trim()) return state;
      return { ...state, phase: 'confirming', errorCode: null, errorReturnTo: null };
    }

    case 'CREATE_OK':
      return state.phase === 'confirming'
        ? { ...state, phase: 'saved', errorCode: null, errorReturnTo: null }
        : state;

    case 'CREATE_FAILED':
      return state.phase === 'confirming'
        ? {
            ...state,
            phase: 'error',
            errorCode: action.code,
            errorReturnTo: state.proposal ? 'editing' : 'idle',
          }
        : state;

    case 'RETRY': {
      if (state.phase !== 'error') return state;
      const retryPropose =
        state.errorReturnTo === 'idle' &&
        state.errorCode !== 'create_failed' &&
        (state.description.trim().length > 0 || state.sheet !== null);
      if (retryPropose) {
        return {
          ...state,
          phase: 'proposing',
          activeRequestId: action.requestId ?? state.activeRequestId + 1,
          errorCode: null,
          errorReturnTo: null,
        };
      }
      return {
        ...state,
        phase: state.errorReturnTo ?? 'idle',
        errorCode: null,
        errorReturnTo: null,
      };
    }

    case 'DISMISS':
      return state.phase === 'error'
        ? { ...state, phase: state.errorReturnTo ?? 'idle', errorCode: null, errorReturnTo: null }
        : state;

    default:
      return state;
  }
}
