import type { AgentName, LogLevel } from './schemas';
import { getSupabaseServerClient } from './supabase-server';

export const logger = {
  async log(
    sessionId: string,
    agent: AgentName,
    level: LogLevel,
    message: string,
    meta: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      const supabase = getSupabaseServerClient();
      const { error } = await supabase.from('agent_events').insert({
        session_id: sessionId,
        agent,
        level,
        message,
        meta,
      });
      if (error) {
        console.error('[logger] failed to insert agent_event:', error.message);
      }
    } catch (err) {
      console.error('[logger] unexpected error:', err);
    }
  },
};
