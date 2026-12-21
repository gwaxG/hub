---
repo: [wilson]
mr: []
verified_at: 2026-12-21
---

# Connect to the physical ClickHouse (prod)

The public URL `clickhouse.skillcorner.com` does not exist. Connection details live in a secret.

## Steps
1. Read the secret `/prod/wilson/CLICKHOUSE_CREDS` in `eu-central-1`. Use the AWS profile `Production.Skcr-Software-Common-Role`. The default credentials fail with "Unable to locate credentials".
2. Use the `public_host` field from the secret. It is `q1myvoucxx.us-east-1.aws.clickhouse.cloud` as of 2026-11-20. The `host` field is a VPC endpoint (`...vpce.aws.clickhouse.cloud`) and is only reachable from inside the VPC, which is what wilson uses.
3. Connect over HTTPS on port 8443. Use the `user` and `password` fields from the same secret.
4. Database: `football`. Physical tables: `physical_3_0_2`, `physical_3_0_3` (plus `*_refresh`), `physical_4_0_0`, `physical_scope`. The `_new` names from older docs do not exist on this cluster (checked 2026-11-20). Use SELECT only.

## Check with curl
Read the secret into shell variables so the password is never printed:

```bash
export AWS_PROFILE=Production.Skcr-Software-Common-Role
SECRET=$(aws secretsmanager get-secret-value --region eu-central-1 --secret-id /prod/wilson/CLICKHOUSE_CREDS --query SecretString --output text)
CH_HOST=$(echo "$SECRET" | jq -r .public_host)
CH_USER=$(echo "$SECRET" | jq -r .user)
CH_PASS=$(echo "$SECRET" | jq -r .password)
curl -s "https://$CH_HOST:8443/" -u "$CH_USER:$CH_PASS" --data-binary "SELECT version()"
```

## Traps
- The wilson client (`server/phys_clickhouse/client.py`) reads the `host` field, not `public_host`. That works only inside the VPC. From a laptop, use `public_host`.
- The field names in [physical-v4-icebergkamp-flow.md](physical-v4-icebergkamp-flow.md) match the secret, but its hostname is not written down. Do not hard-code the hostname. Read it from the secret.
- Non-prod environments fall back to dev credentials (`settings_base.py`). Only prod and dev clusters exist.
- ClickHouse Cloud has an IP access list. A non-allowed IP gets a TLS reset even on `/ping` (`SSL: UNEXPECTED_EOF_WHILE_READING` / curl error 35), not an auth error. Seen on 2026-12-21 from a laptop with `SKILLCORNER_ENV=dev` (Physical v4 `PHYSICAL_CLICKHOUSE_CREDS` → same `q1myvoucxx` host). Fix: an allowlisted network, or run the SQL in the ClickHouse Cloud console.
- Physical v4 reads `wemby/prod/clickhouse-physical-credentials` (keys `host`, `private_host`, `username`, `password`, `database`) in every env, dev included: the dev cluster has no v4 tables.
- Bastion route (bonmati `EU_CENTRAL_1` bastion `i-0c9b381e97ffee6c6`, same VPC `vpc-c57d5aac` as the vpce): an SSM `AWS-StartPortForwardingSessionToRemoteHost` tunnel to `private_host:8443` opens, but connections hang. The vpce SG `clickhouse-sg` (`sg-0727b6517e7a890eb`) allows 8443/443 only from the ECS task SGs (wilson pulumi `add_ecs_security_group_ingress_to_clickhouse_vpce`), not from the bastion SG `sg-032d33027bc9471d7` (checked 2026-12-21). It needs an ingress rule from #platform. Bonmati has no ClickHouse command.
- In-VPC query that works (2026-12-21): `aws ecs run-task` on wilson-dev with task definition `wilson-update_players_metadata-dev` (Common-Role may not RunTask the service ones such as `wilson-physical-dev`), the physical service's network config (SG `sg-098ac3216c520f0b4`, on the vpce allow list), and a command override `python manage.py shell -c "$SCRIPT"` with the script in an env var. Output in log group `wilson-dev`, stream `update_players_metadata-dev/update_players_metadata/<task id>`. ECS exec is off on wilson-dev services.
- Do not record the password in notes or chat.
