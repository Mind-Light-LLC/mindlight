import { describe, expect, it } from 'vitest';
import { Activity, Calendar, History, Users } from 'lucide-react';
import {
  PHIL_STEP_ACTION_LABEL,
  PHIL_STEP_TOOL_LABELS,
  PHIL_STEP_VERB_BASE,
} from './philLiveToolStepLabelTable';
import { philLiveToolStepIcon } from './philLiveToolStepIcons';

describe('PHIL_STEP_TOOL_LABELS', () => {
  it('names the thread 1 steps instead of the generic fallbacks (T18)', () => {
    expect(PHIL_STEP_TOOL_LABELS.load_tools).toBe('Finding the right tools');
    expect(PHIL_STEP_TOOL_LABELS.check_org_calendar).toBe('Checking the team calendar');
    expect(PHIL_STEP_TOOL_LABELS.review_grant_application).toBe('Reviewing your application');
    expect(PHIL_STEP_TOOL_LABELS.stage_widget_create).toBe(
      'Preparing a new card for your approval',
    );
    expect(PHIL_STEP_TOOL_LABELS.stage_widget_create).not.toBe(PHIL_STEP_ACTION_LABEL);
  });

  it('names the flag-gated thread reads and gives each an icon (T24)', () => {
    expect(PHIL_STEP_TOOL_LABELS.get_activity_digest).toBe(
      'Reading what changed across workspaces',
    );
    expect(PHIL_STEP_TOOL_LABELS.get_teammate_activity).toBe('Reading the history');
    expect(PHIL_STEP_TOOL_LABELS.who_can_do).toBe('Checking who can do this');
    expect(philLiveToolStepIcon('get_activity_digest', 'read')).toBe(Activity);
    expect(philLiveToolStepIcon('get_teammate_activity', 'read')).toBe(History);
    expect(philLiveToolStepIcon('who_can_do', 'read')).toBe(Users);
    expect(philLiveToolStepIcon('check_org_calendar', 'read')).toBe(Calendar);
  });

  it('leads every label with a verb the failed line can turn into its base form', () => {
    for (const [tool, label] of Object.entries(PHIL_STEP_TOOL_LABELS)) {
      const verb = label.split(' ')[0];
      expect(PHIL_STEP_VERB_BASE[verb], `${tool}: ${label}`).toBeTypeOf('string');
    }
  });
});
