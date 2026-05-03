---
title: Incident Response Runbook
tags: [postmortem, runbook]
---

# Incident Response Runbook

## Severity Levels

| Level | Definition | Response time |
|---|---|---|
| P0 | Complete outage | Immediate |
| P1 | Partial degradation | 15 min |
| P2 | Minor impact | 1 hour |
| P3 | Cosmetic / monitoring | Next business day |

## Steps

1. **Declare** the incident in `#incidents` Slack channel
2. **Assign** Incident Commander (IC), Scribe, and Comms Lead
3. **Diagnose** — check Grafana dashboard, recent deploys, error rates
4. **Mitigate** — rollback, feature flag, or hotfix
5. **Resolve** — confirm metrics back to baseline
6. **Postmortem** — written within 5 business days, blameless format

## On-call rotation

Rotation is managed via PagerDuty. Primary is paged first; secondary escalates after 5 minutes of silence.
