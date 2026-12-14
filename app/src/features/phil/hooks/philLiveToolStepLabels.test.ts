import { describe, expect, it } from 'vitest';
import {
  deriveToolClass,
  failedToolLabel,
  friendlyToolLabel,
  isPhilLiveToolClass,
  philLiveToolStepText,
} from './philLiveToolStepLabels';
import { PHIL_STEP_TOOL_LABELS, PHIL_STEP_VERB_BASE } from './philLiveToolStepLabelTable';
import { philLiveToolStepIcon } from './philLiveToolStepIcons';
import {
  Award,
  BookOpen,
  Calendar,
  ClipboardCheck,
  HeartHandshake,
  History,
  Sparkles,
  UserMinus,
  Users,
  Wallet,
} from 'lucide-react';

describe('friendlyToolLabel', () => {
  it('maps known tools to the Tools board copy, in sentence case', () => {
    expect(friendlyToolLabel('list_open_grants')).toBe('Checking your open grants');
    expect(friendlyToolLabel('get_burn_summary')).toBe('Checking your monthly spending');
    expect(friendlyToolLabel('list_top_donors')).toBe('Ranking your top donors');
    expect(friendlyToolLabel('list_lapsed_donors')).toBe("Finding donors who've lapsed");
    expect(friendlyToolLabel('search_knowledge')).toBe('Searching your Memory');
    expect(friendlyToolLabel('run_computer_sandbox')).toBe('Running a sandbox calculation');
    expect(friendlyToolLabel('generate_workspace_file')).toBe('Building your workspace file');
    expect(friendlyToolLabel('schedule_cloud_agent')).toBe('Starting a background watch');
    expect(friendlyToolLabel('propose_background_task')).toBe('Planning a background task');
    expect(friendlyToolLabel('generate_visual_asset')).toBe('Drafting your visual asset');
    expect(friendlyToolLabel('record_workspace_walkthrough')).toBe('Building a screen walkthrough');
    expect(friendlyToolLabel('discover_org_programs')).toBe('Finding your programs');
    expect(friendlyToolLabel('discover_org_financials')).toBe(
      'Pulling your Form 990 financial records',
    );
    expect(friendlyToolLabel('match_initial_grants')).toBe('Finding matching grant opportunities');
    expect(friendlyToolLabel('delegate_to_programs')).toBe('Finding your programs');
    expect(friendlyToolLabel('delegate_to_auditor')).toBe('Reviewing your financial records');
  });

  it('labels an unmapped write verb as an action for approval, never the raw name', () => {
    expect(friendlyToolLabel('stage_board_minutes')).toBe('Preparing an action for your approval');
    expect(friendlyToolLabel('create_event')).toBe('Preparing an action for your approval');
  });

  it('never shows an unmapped tool name', () => {
    expect(friendlyToolLabel('get_widget_status')).toBe('Checking your records');
    expect(friendlyToolLabel('get_widget_status')).not.toMatch(/widget_status|widget status/i);
  });

  it('never returns empty for a blank tool name', () => {
    expect(friendlyToolLabel('')).toBe('Working');
  });

  it('every mapped label is sentence case, unpunctuated, and starts with a known verb', () => {
    for (const label of Object.values(PHIL_STEP_TOOL_LABELS)) {
      const verb = label.split(' ')[0] ?? '';
      expect(PHIL_STEP_VERB_BASE[verb], `no base verb for "${label}"`).toBeTruthy();
      expect(label).not.toMatch(/[.…]$/);
      expect(label).not.toMatch(/—/);
    }
  });
});

describe('failedToolLabel', () => {
  it('reads "Couldn\'t" plus the base verb', () => {
    expect(failedToolLabel('list_top_donors')).toBe("Couldn't rank your top donors");
    expect(failedToolLabel('list_recent_donations')).toBe("Couldn't read recent donations");
    expect(failedToolLabel('get_widget_status')).toBe("Couldn't check your records");
    expect(failedToolLabel('propose_background_task')).toBe("Couldn't plan a background task");
    expect(failedToolLabel('')).toBe("Couldn't finish this step");
  });
});

describe('philLiveToolStepText', () => {
  const base = { toolName: 'list_top_donors', label: 'Ranking your top donors' };

  it('adds an ellipsis while running and drops it when done', () => {
    expect(philLiveToolStepText({ ...base, status: 'running' })).toBe('Ranking your top donors…');
    expect(philLiveToolStepText({ ...base, status: 'done', ok: true })).toBe(
      'Ranking your top donors',
    );
  });

  it('switches to the failure line when the step failed', () => {
    expect(philLiveToolStepText({ ...base, status: 'done', ok: false })).toBe(
      "Couldn't rank your top donors",
    );
  });
});

describe('deriveToolClass', () => {
  it('classifies read-verb tools as read', () => {
    expect(deriveToolClass('list_open_grants')).toBe('read');
    expect(deriveToolClass('get_burn_summary')).toBe('read');
    expect(deriveToolClass('search_knowledge')).toBe('read');
    expect(deriveToolClass('recall_memory')).toBe('read');
  });

  it('classifies write-verb tools as action', () => {
    expect(deriveToolClass('create_event')).toBe('action');
    expect(deriveToolClass('update_program')).toBe('action');
    expect(deriveToolClass('stage_loi')).toBe('action');
  });

  it('classifies skill tools as skill (override + suffix heuristic)', () => {
    expect(deriveToolClass('run_skill')).toBe('skill');
    expect(deriveToolClass('grant_writing_playbook')).toBe('skill');
    expect(deriveToolClass('generate_loi')).toBe('skill');
    expect(deriveToolClass('research_skill')).toBe('skill');
  });

  it('defaults to read for an unmapped name with no known prefix', () => {
    expect(deriveToolClass('frobnicate_widget')).toBe('read');
    expect(deriveToolClass('')).toBe('read');
  });

  it('is case-insensitive on the tool name', () => {
    expect(deriveToolClass('CREATE_Event')).toBe('action');
  });
});

describe('isPhilLiveToolClass', () => {
  it('narrows the three valid classes and rejects anything else', () => {
    expect(isPhilLiveToolClass('read')).toBe(true);
    expect(isPhilLiveToolClass('action')).toBe(true);
    expect(isPhilLiveToolClass('skill')).toBe(true);
    expect(isPhilLiveToolClass('write')).toBe(false);
    expect(isPhilLiveToolClass(undefined)).toBe(false);
    expect(isPhilLiveToolClass(3)).toBe(false);
  });
});

describe('philLiveToolStepIcon', () => {
  it('uses the Tools board icon, including the ones it changed', () => {
    expect(philLiveToolStepIcon('list_open_grants', 'read')).toBe(Award);
    expect(philLiveToolStepIcon('get_burn_summary', 'read')).toBe(Wallet);
    expect(philLiveToolStepIcon('list_top_donors', 'read')).toBe(Users);
    expect(philLiveToolStepIcon('list_lapsed_donors', 'read')).toBe(UserMinus);
    expect(philLiveToolStepIcon('list_unthanked_gifts', 'read')).toBe(HeartHandshake);
    expect(philLiveToolStepIcon('recall_memory', 'read')).toBe(History);
    expect(philLiveToolStepIcon('list_events', 'read')).toBe(Calendar);
  });

  it('falls back to the class icon for unknown tools', () => {
    expect(philLiveToolStepIcon('create_widget', 'action')).toBe(ClipboardCheck);
    expect(philLiveToolStepIcon('frobnicate', 'skill')).toBe(Sparkles);
    expect(philLiveToolStepIcon('frobnicate', 'read')).toBe(BookOpen);
  });
});
