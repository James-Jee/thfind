-- Preserve unknown agent capabilities as NULL instead of assuming unsupported.
-- Existing agents are empty at migration time; future ingestion should leave unknown values NULL.
alter table public.agents
  alter column tool_use drop not null,
  alter column tool_use drop default,
  alter column browser_control drop not null,
  alter column browser_control drop default,
  alter column computer_use drop not null,
  alter column computer_use drop default,
  alter column long_term_memory drop not null,
  alter column long_term_memory drop default,
  alter column multi_agent_support drop not null,
  alter column multi_agent_support drop default;
