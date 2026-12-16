---
repo: [kickoff, iamskcr, argocd-configs, cognito-authent, envoy-gateway, gatus, grafana-dashboards]
mr: [iamskcr!1461, argocd-configs!596, cognito-authent!288, envoy-gateway!80, gatus!82, grafana-dashboards!221, kickoff!162]
verified_at: 2026-12-16
source: [https://skillcorner.slack.com/archives/C021LB81B0C/p1797420592960969?thread_ts=1796914058.156199&cid=C021LB81B0C]
---

# Kickoff service bootstrap MRs (match-lifecycle, Dec 2026)

A new service generated with `kickoff` comes with one bootstrap MR per infra repo:

| Repo | What it adds |
|---|---|
| devops/awsidentity/iamskcr | `roles/prod-account/<project>/{gitlab,gitlab-mr,gitlab-preview}` + `policies/prod-account/<project>-{irsa,kargo-project}-role-boundary` (needs an approval) |
| devops/argocd-configs | `clusters/workloads-prod/argocd-conf/applications/software/<project>/` — kargo, mr, preprod, prod, stable apps |
| devops/infra-iac/cognito-authent | client in `pulumi/app_clients_skillcorner.py` |
| devops/argocd/envoy-gateway | `projects:` entries `<project>` and `<project>-mr` in `environments/prod/values.yaml` |
| devops/argocd/gatus | health check in `environments/workloads-prod/values.yaml` (merge after prod is live) |
| devops/monitoring/grafana-dashboards | `workloads-prod/org-1/App Workloads/<project>/` dashboard |

## How to review them fast

All files are rendered from the kickoff template, so diff each one against a sibling service
already on `main` (modric: no DB; orion / football-metadata-service: Aurora) after replacing the
project name. Only the real deviations remain: project id, name suffixes, and the optional blocks
(Aurora, SQS events consumer, EC2 security groups). Then read the new service's own Pulumi code
(GitLab API, the workspace mirror may be stale) to check the CI role covers what it creates.

## Template IAM gaps found on match-lifecycle (iamskcr!1461 threads)

Both come from `kickoff/src/kickoff/_template/iam_role_subtree/inline.json` (kickoff 2.7.0):

- **SNS consumer**: `SNSSubscribeOwnQueuesToProducerTopics` grants only `sns:Subscribe`. The
  `aws.sns.TopicSubscription` in `events_config.py` also needs `sns:Unsubscribe` and
  `sns:SetSubscriptionAttributes` on `*-events:*` (delete / replace / attribute change). Other
  consumer roles (wilson, basketball-metadata, skcr-aft) have them.
- **CloudWatch**: resource `alarm:<project>-*-events-*` misses the Aurora alarms
  (`<project>-prod-cluster - ACUUtilization > 80% 15m`, from `alarms_config.py`). Both alarm sets
  turn on with the same `ALARM_TOPIC_ARN`, so prod `pulumi up` fails then. orion, FMS and supporter
  use `alarm:<project>-*`.

Also fixed by hand on iamskcr!1461 and in the template by kickoff!162: the `gitlab` and
`gitlab-preview` roles need the `pulumi-backend-project` tag (iamskcr ADR 0008,
`test_pulumi_backend_tag`); the `gitlab-mr` role does not reach the state bucket and has no tag.

## kickoff CHANGELOG process

Feature MRs add entries under the top `## [x.y.z]` heading even when that version is already
tagged: the accumulated-release bot renames the heading when it cuts the next release, and the
`changelog-version-guard` job requires the top heading to equal the pyproject version.
