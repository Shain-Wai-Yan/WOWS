# Database backup and recovery

WOWS creates a consistent logical backup by blocking application writes while
`mongodump` runs. It is not point-in-time recovery: data written after the last
successful archive can be lost.

The backup first drains writes that already hold a permit. Its change-stream
observer treats those drain events as expected, then requires MongoDB to return
an empty change-stream batch from a poll started after the permit count reached
zero. That server-confirmed catch-up point, rather than a network timing delay,
arms the observer immediately before the gate is frozen. Further server-confirmed
catch-up follows the dump and collection snapshot. Any application change during
that capture interval invalidates the run, including writes that bypass the permit
system. The gate is released before encryption and R2 transfer because those steps
operate only on the completed local artifacts.

MongoDB TTL indexes can delete expired documents without acquiring an application
permit. If a TTL sweep overlaps the short capture interval, the observer rejects
that attempt and the job retries capture up to three times. No attempt containing
a detected change is ever encrypted or promoted.

Set `BACKUP_GATE_ENABLED=true` in every production process that can write the
application database: the Next.js app, paper worker, Inngest job host, backup
job, and watchdog. Keep R2 credentials and the `age` recipient limited to the
backup job; keep the `age` identity offline for restore drills only.

## Read availability during a freeze

The portfolio page skips its opportunistic order and margin evaluation when a
write permit is denied, then serves its read-only snapshot normally. All user
mutations instead return a short maintenance message that asks the user to
retry. Do not enable Better Auth rolling sessions (for example, a session
`updateAge`) without first making session reads degrade safely during a freeze:
rolling sessions can turn a page read into a guarded database write.

## Northflank jobs

Create two independent cron jobs from `services/database-backup-job/Dockerfile`:

| Job | Command | Schedule | Required policy |
| --- | --- | --- | --- |
| Database backup | `npm start` | `30 17 * * *` UTC (`00:00` Myanmar time) | `activeDeadlineSeconds: 360`, forbid concurrency |
| Backup watchdog | `npm run watchdog` | `* * * * *` UTC | Separate job/service and credentials |

The backup lease is 300 seconds. The extra 60 seconds in the job deadline is
only for process cleanup and status reporting. The write freeze covers drain,
dump, collection snapshot, and the final observer checkpoint; encryption,
staging upload, verification, and promotion continue after writes resume.

Daily, Sunday-weekly, and first-of-month-monthly tier selection uses the
`Asia/Yangon` calendar. The UTC cron runs at 17:30 on the preceding UTC day so
that the job begins at midnight in Myanmar.

## R2 setup

Use one private bucket with final prefixes `daily/`, `weekly/`, and `monthly/`.
Configure Bucket Lock minimum retention of 35, 91, and 731 days respectively,
then lifecycle expiration for the same prefixes. Keep `staging/` unlocked with a
short lifecycle. Test overwrite/delete denial and short-retention expiry in a
disposable bucket first.

The backup job never deletes final objects. It only removes its local temporary
directory; failed staging objects are isolated below their run ID and expire by
lifecycle policy.

### Apply lifecycle rules atomically

If the Cloudflare dashboard replaces a lifecycle rule instead of adding one,
use `npm run configure:r2-backup-lifecycle -- --commit`. It applies and then
verifies all five rules together: abort incomplete multipart uploads after 7
days, expire `daily/` after 35 days, `weekly/` after 91 days, `monthly/` after
731 days, and `staging/` after 7 days.

Create a temporary Cloudflare **Account → Workers R2 Storage → Edit/Write**
token scoped to this account and set `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_R2_CONFIG_TOKEN` only for this command. Run the command once with
no `--commit` to inspect its plan, then with `--commit`; revoke the temporary
token immediately after its verification succeeds. Do not put this token in a
production service.

Set `BACKUP_ALERT_WEBHOOK_URL` to the operations alert endpoint. Northflank
failed-job notifications remain enabled as a second, independent signal.

## Restore drill

Each backup run owns the write gate through its unique run ID. Acquisition,
freezing and release must use that same ID. A job that loses acquisition or
resumes after its lease expires cannot release a replacement job's gate.
Deploy the updated backup job together with the shared gate implementation;
an already-running job using older code must finish before the rollout.

Use an isolated Atlas target and an offline `age` identity:

```bash
npm run restore:database -- \
  --snapshot=daily/2026-09-02/<run-id> \
  --target-uri='mongodb+srv://…/wows_restore' \
  --identity=/secure/offline/wows-backup.agekey \
  --commit
```

The command rejects the configured production URI and target URIs containing
`prod` or `production`. Follow it with collection/index comparisons, Better
Auth test login, and paper-trading balance, position, order, fill, P&L, and
ledger-invariant checks.
