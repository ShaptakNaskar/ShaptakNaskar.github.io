# How to Get an Oracle Cloud Free-Tier ARM Instance When Capacity Is Out

*Shaptak Naskar · 2026-12-17*

![A row of dark server racks with red full indicators and one teal free slot, while a small robot presses a retry button.](/blog-assets/oci-capacity-retry/hero.webp)

Oracle Cloud's Always Free tier includes Ampere A1 ARM compute, enough for a small always-on server. The catch is getting it. Pick `VM.Standard.A1.Flex` in a busy region and there's a good chance the create fails with **Out of host capacity**, and the next try fails the same way.

I wrote [OCI Capacity Retry](https://github.com/ShaptakNaskar/oracle-retry) (repo `oracle-retry`, script `oracle_retry.py`) to keep asking politely until a slot opens. It resubmits an Oracle Resource Manager Apply every 30 minutes, backs off for an hour if Oracle rate-limits you, and stops once an Apply on the stack has succeeded. You can run it on your own machine or leave it to GitHub Actions, with an optional Cloudflare Worker as the scheduler.

> **Key Takeaways**
>
> - Oracle now documents the Always Free Ampere A1 allowance as 1,500 OCPU hours and 9,000 GB hours a month, which works out to 2 OCPUs and 12 GB of memory.
> - Oracle's docs say "out of host capacity" means a temporary shortage of Always Free shapes in your home region. It's a capacity error, so retrying later (or trying another availability domain in that region) is the fix.
> - The tool retries a Resource Manager stack Apply instead of raw API calls, so every attempt applies the same stack configuration you reviewed.
> - It waits 30 minutes after a capacity failure, 60 minutes after an HTTP 429, and stops once any Apply on the stack has succeeded.
> - On GitHub Actions each run handles one cycle, and a Cloudflare Worker cron dispatches a new run every 15 minutes if none is active.

## What "Out of host capacity" means

According to Oracle's [Always Free resources page](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm), the Ampere A1 allowance is the first 1,500 OCPU hours and 9,000 GB hours per month. That's equivalent to 2 OCPUs and 12 GB of RAM, as one or two instances. Some older guides quote larger numbers, so size your stack for what the page says today. The same page says an "out of host capacity" error indicates a temporary lack of Always Free shapes in your home region.

The error means there's no free A1 host in the region right now. Oracle requires Always Free compute instances to be created in your home region, so switching to a quieter region isn't an option. If your home region has more than one [availability domain](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm), you can point the stack at another one. Past that, retrying is what's left, and OCI Capacity Retry automates it.

## Why retry a Resource Manager stack

You could loop on the compute `LaunchInstance` API. OCI Capacity Retry retries a **Resource Manager stack** instead, which is OCI's managed Terraform. You describe the instance, its network and its boot volume once as a stack, review a Terraform Plan, and then each retry submits an Apply job against that stack. An auto-approved Apply plans again when it runs, so check the Plan once to see what the stack will build.

Each retry then attempts the instance your stack defines, with no hand-built API payload to drift out of sync. The job history in the console also records every attempt, with logs. And when an Apply finally succeeds, Terraform has created everything in the stack, not only the instance.

## How the retry loop works

[![Flow diagram: a Cloudflare Worker cron every 15 minutes dispatches a GitHub Actions workflow if none is active; the workflow runs oracle_retry.py once, which submits or monitors a Resource Manager Apply; success stops, an out-of-capacity failure waits 30 minutes, an HTTP 429 cools down for 60 minutes.](/blog-assets/oci-capacity-retry/oci-retry-flow.svg)](/blog-assets/oci-capacity-retry/oci-retry-flow.svg)

The whole tool is one Python file, [`oracle_retry.py`](https://github.com/ShaptakNaskar/oracle-retry/blob/main/oracle_retry.py), on top of the OCI Python SDK. Each cycle:

1. **Reads the stack's job history.** If any Apply has already succeeded, it logs `Successful Apply already exists` and stops. If an Apply is already running, it monitors that one instead of starting a second. If a different operation (a Plan or Destroy) is running, it stops. Because it looks for any successful Apply in the history, it won't run again on a stack that has succeeded before, even after a Destroy. To get a fresh instance later, create a new stack.
2. **Submits an Apply** with `execution_plan_strategy="AUTO_APPROVED"` and a display name starting with `Auto-retry-`.
3. **Polls the job every 60 seconds** until the job finishes.
4. **Reads the job's Terraform log** if it failed. A capacity failure is a log containing `out of host capacity` or `out of capacity for shape`. Anything else ends the run with `Apply stopped unexpectedly`, so a real configuration error doesn't get retried forever. In `--once` mode, later runs see that failed `Auto-retry-` job and stop with `Previous automated Apply needs attention`. Fix the cause in the OCI Console, confirm it with a manual Apply there, and pause the schedule until you have (the steps are under "When it finally works" below).

The timings are constants at the top of the file (comments added here):

```python
RETRY_INTERVAL = 1800      # 30 min after a capacity failure
POLL_INTERVAL = 60         # job status check
MAX_ATTEMPTS = 24          # local loop cap, about 12 hours
THROTTLE_COOLDOWN = 3600   # 60 min after an HTTP 429
```

Two small choices keep it from making things worse. The `create_job` call passes `oci.retry.NoneRetryStrategy()`, so the SDK's own automatic retries can't submit duplicate Apply jobs behind your back. And an HTTP 429 from Oracle starts a full hour of cooldown instead of an immediate retry.

## Running it locally

You need an existing stack, an OCI API signing key and Python. [Create or open the stack](https://docs.oracle.com/en-us/iaas/Content/ResourceManager/Tasks/create-stack.htm) in your home region, run a Plan, and confirm the shape, networking and anything that could cost money. The OCI user needs permission to read the stack and its job logs and to create Apply jobs, and the stack needs permission to manage everything its Terraform defines. Oracle's [Resource Manager IAM guidance](https://docs.oracle.com/en-us/iaas/Content/Security/Reference/resourcemanager_security.htm) lists the policies. Then:

```bash
git clone https://github.com/ShaptakNaskar/oracle-retry.git
cd oracle-retry
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Fill in the `[DEFAULT]` profile in `~/.oci/config` with your user, tenancy, fingerprint, region and key file. Put the stack OCID on one line in `.oci-stack-id` (Git ignores it) or set `OCI_STACK_ID`. Then check access before you let it run:

```bash
.venv/bin/python -u oracle_retry.py --check   # read-only: can it see the stack and its jobs?
.venv/bin/python -u oracle_retry.py           # retry loop, up to 24 attempts
```

`--check` only reads the stack and its job list, so you can confirm your credentials and read access without creating anything. Permission to create Apply jobs is first used on the first real run.

## Running it on GitHub Actions

A laptop has to stay awake for about 12 hours, longer if Oracle rate-limits it, to run the local loop. GitHub Actions doesn't. Fork the repo, open the fork's **Actions** tab and enable workflows if GitHub asks (forks start with them off), then add these repository secrets: `OCI_USER`, `OCI_TENANCY`, `OCI_FINGERPRINT`, `OCI_REGION`, `OCI_PRIVATE_KEY` (the full PEM) and `OCI_STACK_ID`, plus `OCI_PRIVATE_KEY_PASSPHRASE` if your key is encrypted.

A fork of a public repo is public, and so are its Actions logs. The script's log lines don't print OCIDs, keys or job IDs, only states like `Job status: FAILED`, but if you'd rather keep even that private, use a private copy instead of a fork. On a private repo, every minute a run spends sleeping out the 30-minute gap or the 60-minute cooldown is billed runner time. With the Worker dispatching a new run at the next 15-minute tick after the last one ends, that adds up to most of the day, so the included minutes on GitHub's plans ([current amounts](https://docs.github.com/en/billing/concepts/product-billing/github-actions)) can run out within days.

With the secrets in place, open **Actions → Oracle capacity retry → Run workflow**. The **Verify read-only OCI access** box is ticked by default, so the first run only runs `--check`. Untick it to run a real cycle.

On Actions the script runs with `--once` and handles one cycle per run. Because a fresh run might start only minutes after the last failed attempt, `--once` mode looks at when the latest `Auto-retry-` job finished and sleeps out the rest of the 30 minutes first. If Oracle answers with an HTTP 429, the run itself sleeps the full 60 minutes before it exits, so the workflow stays active the whole time. The workflow also sets a `concurrency` group, so two runs never submit Applies against the same stack at the same time.

## Scheduling with a Cloudflare Worker

Something still has to start those runs. The repo uses a small Cloudflare Worker with a [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) of `*/15 * * * *` instead of GitHub's built-in `schedule` trigger, which [GitHub's docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) say can be delayed during periods of high load.

Every 15 minutes the Worker lists the workflow's recent runs. If any is still active, it skips that tick. Otherwise it calls GitHub's `workflow_dispatch` API with `check_only: false`. It authenticates with a fine-grained GitHub token limited to your fork, with only **Actions: read and write**, stored in Cloudflare's Secrets Store as `GH_DISPATCH_TOKEN`. Copy `cloudflare-worker/wrangler.example.jsonc` to `cloudflare-worker/wrangler.jsonc`, set your repository, its default branch (the workflow skips runs on any other branch) and the store ID, and deploy. Note the expiry date you set on the token; once it lapses, the Worker stops dispatching:

```bash
npx wrangler login
npx wrangler deploy --config cloudflare-worker/wrangler.jsonc
```

The Worker only controls how often it checks. The 30-minute retry gap and 60-minute rate-limit cooldown still come from the script: a run waiting out either one is still active, so the Worker skips those ticks. A 15-minute cron doesn't mean an Apply every 15 minutes. This is the same "small job, external schedule" pattern I use for [renewing sideloaded iPhone apps with a systemd timer](/blog/iloader-linux-refresh).

## Which setup to use

| Setup | What has to stay on | How often it tries | Attempt limit | Cost |
| --- | --- | --- | --- | --- |
| Local loop | Your computer, for about 12 hours (longer after 429s) | Every 30 min (60 after a 429) | 24 attempts | Free |
| GitHub Actions, manual runs | Nothing, but you click **Run workflow** each time | One cycle per click | 1 per run | Free on public repos; minutes on private ones |
| GitHub Actions + Cloudflare Worker | Nothing | Checks every 15 min; the script keeps the 30/60-minute gaps | None until you remove the cron | Free on public repos; on a private repo it can use up the included Actions minutes in days |

## When it finally works

The run logs `Success. Your Oracle instance is ready.`, and every run after that exits early because a successful Apply now exists. Turn the schedule off once you're done: remove the Cron Trigger in Cloudflare, or set `triggers.crons` to `[]` and redeploy. Run only one retry loop at a time, and pause other tools that use the same OCI user while it runs, or you risk 429s.

A green GitHub Actions run only means the script ran cleanly. The Apply inside it can still have failed for capacity. The stack's **Jobs** page in the OCI Console has the real answer.

## About the author

I'm Shaptak Naskar (Sappy). I build Android apps, Linux tools, reverse-engineering projects and small games, and I write up how they work here. More of my work is in the [projects section of my portfolio](/#projects) and on the [blog](/#blogs). Problems with the script go to the [repo's issue tracker](https://github.com/ShaptakNaskar/oracle-retry/issues), or [contact me](/#contact).

The header illustration is AI-generated (Gemini 3 Pro Image). The flow diagram is drawn from the project's code.

## Sources

- [Oracle Cloud Infrastructure, "Always Free Resources"](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm)
- [Oracle Cloud Infrastructure, "Creating a Stack" (Resource Manager)](https://docs.oracle.com/en-us/iaas/Content/ResourceManager/Tasks/create-stack.htm)
- [Oracle Cloud Infrastructure, "Regions and Availability Domains"](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm)
- [Oracle Cloud Infrastructure, "Securing Resource Manager" (IAM policies)](https://docs.oracle.com/en-us/iaas/Content/Security/Reference/resourcemanager_security.htm)
- [GitHub Docs, "Events that trigger workflows: schedule"](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
- [GitHub Docs, "GitHub Actions billing"](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [Cloudflare Workers, "Cron Triggers"](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [OCI Capacity Retry source](https://github.com/ShaptakNaskar/oracle-retry)
