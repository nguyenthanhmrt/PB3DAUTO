import { describe, expect, it } from 'vitest';
import { createLiveAgentHub } from '../../../scripts/live-agent-hub.js';

describe('live-agent-hub', () => {
  it('resolves both CLI short aliases and exact AgentIds', () => {
    const hub = createLiveAgentHub();
    expect(hub.resolveAgentId('pm')).toBe('IdeaAgent');
    expect(hub.resolveAgentId('coder')).toBe('CoderAgent');
    expect(hub.resolveAgentId('reviewer')).toBe('ReviewAgent');
    expect(hub.resolveAgentId('designer')).toBe('UiAgent');
    expect(hub.resolveAgentId('qa')).toBe('QaAgent');
    expect(hub.resolveAgentId('devops')).toBe('GitHubAgent');
    expect(hub.resolveAgentId('CoderAgent')).toBe('CoderAgent');
    expect(hub.resolveAgentId('nonexistent')).toBeNull();
    hub.dispose();
  });

  it('applies hook events, broadcasts SSE updates, and caps logs at 50 entries', () => {
    const hub = createLiveAgentHub();
    const written = [];
    const mockRes = {
      write(chunk) {
        written.push(chunk);
      },
      end() {},
    };
    hub.addSseClient(mockRes);

    const res = hub.applyAgentEvent({
      agentId: 'coder',
      status: 'working',
      task: 'Đang tối ưu API...',
    });
    expect(res.ok).toBe(true);
    expect(res.agent.id).toBe('CoderAgent');
    expect(res.agent.status).toBe('working');
    expect(res.agent.task).toBe('Đang tối ưu API...');
    expect(written.length).toBe(1);
    expect(written[0]).toContain('event: agent_update');
    expect(written[0]).toContain('CoderAgent');

    for (let i = 0; i < 60; i += 1) {
      hub.applyAgentEvent({
        agentId: 'qa',
        status: i % 2 === 0 ? 'working' : 'error',
        task: `Test iteration #${i}`,
      });
    }
    const snap = hub.getSnapshot();
    expect(snap.logs.length).toBe(50);
    expect(snap.activeCount).toBeGreaterThanOrEqual(2);
    hub.dispose();
  });

  it('toggles simulate Demo Mode cleanly and broadcasts state', () => {
    const hub = createLiveAgentHub();
    const events = [];
    hub.addSseClient({
      write(chunk) {
        events.push(chunk);
      },
      end() {},
    });

    const onRes = hub.setSimulating(true);
    expect(onRes.ok).toBe(true);
    expect(onRes.simulating).toBe(true);
    expect(hub.getSnapshot().simulating).toBe(true);

    const offRes = hub.setSimulating(false);
    expect(offRes.simulating).toBe(false);
    expect(hub.getSnapshot().simulating).toBe(false);
    expect(events.some((e) => e.includes('event: simulate_state'))).toBe(true);
    hub.dispose();
  });
});
