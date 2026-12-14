import { describe, expect, it } from 'vitest';
import {
  ALWAYS_ON_AGENT_CAPABILITIES,
  ALWAYS_ON_TOOL_SURFACE_LABELS,
  classifyClientToolNecessityTier,
  resolveAlwaysOnCapabilityForTool,
  resolveAlwaysOnSurfaceLabel,
} from './alwaysOnCapabilities';

describe('alwaysOnCapabilities', () => {
  it('registers all 12 work-tool boxes across Workspace and iMessage', () => {
    expect(ALWAYS_ON_AGENT_CAPABILITIES).toHaveLength(12);
    const ids = ALWAYS_ON_AGENT_CAPABILITIES.map((c) => c.id);
    expect(ids).toEqual([
      'memory',
      'skills',
      'web_search',
      'browser',
      'app_connectors',
      'desktop',
      'shell',
      'files',
      'helper_agents',
      'cloud_agents',
      'image_generation',
      'screen_recording',
    ]);
    for (const spec of ALWAYS_ON_AGENT_CAPABILITIES) {
      expect(spec.workspaceCapability.length).toBeGreaterThan(10);
      expect(spec.imessageCapability.length).toBeGreaterThan(10);
      expect(spec.primaryTools.length).toBeGreaterThan(0);
    }
  });

  it('resolves capability specs and surface labels for Always-On Agent tools', () => {
    expect(resolveAlwaysOnCapabilityForTool('run_computer_sandbox')?.id).toBe('shell');
    expect(resolveAlwaysOnCapabilityForTool('generate_workspace_file')?.id).toBe('files');
    expect(resolveAlwaysOnCapabilityForTool('schedule_cloud_agent')?.id).toBe('cloud_agents');
    expect(resolveAlwaysOnCapabilityForTool('generate_visual_asset')?.id).toBe('image_generation');
    expect(resolveAlwaysOnCapabilityForTool('record_workspace_walkthrough')?.id).toBe(
      'screen_recording',
    );
    expect(resolveAlwaysOnCapabilityForTool('unknown_tool')).toBeNull();

    expect(resolveAlwaysOnSurfaceLabel('run_computer_sandbox')).toBe('Computer Sandbox');
    expect(resolveAlwaysOnSurfaceLabel('generate_workspace_file')).toBe('Workspace Files');
    expect(resolveAlwaysOnSurfaceLabel('schedule_cloud_agent')).toBe('Cloud Agent');
    expect(resolveAlwaysOnSurfaceLabel('generate_visual_asset')).toBe('Visual Studio');
    expect(resolveAlwaysOnSurfaceLabel('record_workspace_walkthrough')).toBe('Screen Walkthrough');
    expect(Object.keys(ALWAYS_ON_TOOL_SURFACE_LABELS)).toHaveLength(5);
  });

  it('classifies prompts into the 5-Tier Tool Necessity Hierarchy', () => {
    expect(classifyClientToolNecessityTier('what does restricted fund mean')).toBe('0_zero_tool');
    expect(classifyClientToolNecessityTier('what is our current cash balance')).toBe(
      '1_memory_world_model',
    );
    expect(classifyClientToolNecessityTier('search the web for 990-PF youth foundations')).toBe(
      '2_web_connectors',
    );
    expect(
      classifyClientToolNecessityTier(
        'calculate our 990 functional expense allocation and export a csv',
      ),
    ).toBe('3_compute_subagents');
    expect(
      classifyClientToolNecessityTier(
        'generate an event flyer and alert me when the grant deadline is 7 days away',
      ),
    ).toBe('4_heavy_media_cloud');
  });
});
