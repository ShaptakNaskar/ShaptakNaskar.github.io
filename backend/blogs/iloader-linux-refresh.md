# Refresh Sideloaded iPhone Apps Automatically from Linux with a systemd Timer

*Shaptak Naskar · 2026-12-17*

![A laptop with a terminal and a penguin figurine sends Wi-Fi arcs to a phone on the desk, with a refresh arrow and a seven-day calendar strip.](/blog-assets/iloader-linux-refresh/hero.webp)

If you sideload iPhone apps with a free Apple account, you know the routine. Seven days after you install an app it stops opening, and you have to plug the phone back in and sign it again. Miss the day and you find out when you tap the icon.

I built [iLoader Linux Refresh](/#projects) to take that chore off my Linux desktop. A systemd user timer checks the phone over Wi-Fi every hour and renews any app profile with less than 24 hours left, using the Apple login you already saved in [iLoader](https://github.com/nab138/iloader). Once it's set up you can close iLoader and forget about it.

> **Key Takeaways**
>
> - Apple's free Personal Team profiles expire 7 days after they're issued, with a limit of 3 apps per device.
> - The project glues together three pieces: iLoader for the first install and saved login, [AltKeeper](https://github.com/BartolomeoRusso9/altkeeper) for profile renewal, and a systemd timer plus a Python wrapper to run it unattended.
> - It finds the apps to renew by asking the phone what's installed, so new apps get picked up on the next hourly check with no config edits.
> - The Apple password stays in your desktop keyring. Each run copies it into a mode-600 file in a private runtime directory that's deleted afterwards.
> - If it can't read the phone's app list, it stops before signing in to Apple, instead of guessing and renewing the wrong things.

## Why sideloaded apps stop after seven days

Apple lets anyone with an Apple ID install their own builds on their own phone through a free Personal Team. Apple's [membership comparison](https://developer.apple.com/support/compare-memberships/) spells out the limits. You can install up to 3 apps per device, and the provisioning profiles that let those apps run "will expire 7 days from issuance."

Sideloading tools sign an app with your account and install it along with that 7-day profile. After that, the app needs a fresh profile from Apple. Renewing it doesn't need the original IPA. The sideloading tool signs in as you, gets a new profile for the same app ID and installs it on the phone. That's the step this project automates.

## The three pieces

- **iLoader** does the first install and the initial pairing with the phone. It keeps your Apple login in the desktop's Secret Service keyring when you tick **Save Credentials**.
- **AltKeeper** talks to the phone, signs in to Apple and renews provisioning profiles.
- **iLoader Linux Refresh** reuses iLoader's saved login and pairing, runs AltKeeper on a schedule and handles the credentials safely in between.

You need:

| Requirement | Minimum |
| --- | --- |
| Linux | x86-64, glibc 2.35+, a systemd user session |
| Python | 3.10+ |
| Keyring | A working Secret Service keyring (such as KWallet) and `secret-tool` from libsecret |
| iLoader | 2.4.1, with **Save Credentials** on |
| iPhone | iOS 17.4+, Developer Mode on, paired once |

The systemd units are named `altserver-refresh.*` and the patched AltKeeper binary is `altkeeper-ilr`, because the project grew out of an AltServer setup for Arch. That's what you'll see in `systemctl` output.

## How the hourly check works

[![Timeline from day 0 to day 7 of one profile. Hourly checks run all week but find nothing due; renewal happens only in the final 24 hours before the seven-day expiry.](/blog-assets/iloader-linux-refresh/iloader-timeline.svg)](/blog-assets/iloader-linux-refresh/iloader-timeline.svg)

The timer is nine lines:

```ini
[Unit]
Description=Check hourly for iPhone app profiles that need renewal

[Timer]
OnCalendar=hourly
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` tells systemd to remember when the timer last fired. If the machine was off or your session wasn't running at the top of the hour, the missed check runs as soon as your session starts again ([`systemd.timer` manual](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html)). Nothing runs while the machine is off, and the phone has to be on the same network and recently unlocked during the last 24 hours.

Each tick starts `altserver-refresh.service`, a `oneshot` unit that runs the `refresh-apps` script with `UMask=0077`, `NoNewPrivileges=true`, a private `RuntimeDirectory` with mode `0700`, and a 5-minute timeout. Its `ConditionPathExists=` lines skip the run quietly until setup has written the account and pairing files.

The script then:

1. **Takes a lock** with `fcntl.flock`, so two runs can never overlap.
2. **Reads the Apple password** from the keyring with `secret-tool lookup service iloader username <your Apple ID>`.
3. **Writes a temporary `account.json`** for AltKeeper in a fresh private directory under the runtime directory. It's deleted when the run ends, errors or times out.
4. **Asks the phone what's installed.** A patched AltKeeper has a read-only `inventory` command that lists the installed apps signed by your Apple developer team, as one JSON record. The script checks the record's version and team ID, and checks every bundle ID against a strict pattern.
5. **Renews each app separately** with `altkeeper-ilr renew --bundle <id> --min-days 0`, so one app's failure doesn't stop the others from being tried. All of this shares a 4-minute budget.

`--min-days 0` is how "less than 24 hours left" works. AltKeeper rounds remaining days down, so an app shows 0 days once it's past about day six. Until then every hourly check finds nothing due and exits.

## Failing closed

[AltKeeper 0.5.6](https://github.com/BartolomeoRusso9/altkeeper) has an `--installed-only` mode, but if its lookup of installed apps fails, upstream falls back to renewing every known profile for the team, regardless of expiry. That fallback is described in [`native/UPSTREAM.md`](https://github.com/ShaptakNaskar/iloader-linux-refresh/blob/main/native/UPSTREAM.md), which pins the exact upstream commit. On an hourly timer, every failed lookup would renew every known profile, including ones for apps you've since deleted, and each renewal is another request to Apple on your account.

The `0.5.6-ilr.1` build fixes that with a small patch. Its inventory command is read-only and doesn't sign in to Apple, and a failed lookup stops the run before any sign-in or renewal. The [patch](https://github.com/ShaptakNaskar/iloader-linux-refresh/blob/main/native/fail-closed.patch), the exact upstream commit and the build script are all in the repo's `native/` folder. The CI workflow runs the upstream Rust tests and regression cases for this behavior: a failed lookup stays an error, an empty phone stays empty, and a newly installed app shows up in the list.

## Setting it up

In iLoader, turn off **Settings → Don't use keyring**, sign in and enable **Save Credentials**. Then:

```sh
git clone https://github.com/ShaptakNaskar/iloader-linux-refresh.git
cd iloader-linux-refresh
python3 install.py
```

The installer imports iLoader's Anisette identity and pairing record, or asks you to plug in and unlock the phone over USB to pair. It walks you through AltKeeper's password and two-factor prompts, and asks which developer team signed your apps. It downloads only the checksum-pinned integration build, and doesn't install system packages. Before enabling the timer it does a dry run. Unplug the USB cable and run it once more to make sure Wi-Fi works:

```sh
~/.local/bin/refresh-apps --dry-run
```

After that, day-to-day use is plain systemd:

```sh
systemctl --user list-timers altserver-refresh.timer      # next check
systemctl --user start altserver-refresh.service          # check now
journalctl --user -u altserver-refresh.service -n 30      # what happened
systemctl --user disable --now altserver-refresh.timer    # stop for good
```

To add an app, install it through iLoader with the same account. The next hourly check finds it. Uninstall an app and it drops out of the list, even if an old profile is still on the phone.

## Limits

I tested it on CachyOS with KDE, Python 3.14, iLoader 2.4.1 and iOS 27.0.1, including Apple sign-in and a new profile installed and read back over Wi-Fi. Other desktops and long-term behavior after the old profile expires haven't been tested yet. Some limits come from Apple and can't be scripted away:

- Your desktop session has to be running with the keyring unlocked.
- Renewal uses the same developer team that signed the apps. It can't recover a revoked certificate or get around Apple's 3-app limit.
- It renews profiles only. It doesn't update apps or re-sign arbitrary IPAs, and AltStore may keep showing the old expiry date.
- AltKeeper uses private Apple APIs, so an Apple change can break it.
- The first release supports one phone and one account. ARM Linux and Flatpak installs aren't supported yet.

> **Warning:** `~/.local/share/altserver-refresh/` holds your pairing keys and Anisette state. Don't upload it or attach it to a bug report.

## When a check fails

Every run logs to the journal, so `journalctl --user -u altserver-refresh.service -n 30` is the first place to look. A normal run prints `Discovered N installed app(s) for the configured signing team.` and then AltKeeper's per-app result. Failures start with `Refresh failed:` followed by the reason. The ones you're most likely to hit:

| Message | What to do |
| --- | --- |
| `Unlock your Secret Service keyring and save this account's password in iLoader first.` | Unlock KWallet (or your keyring) and check that iLoader saved the password. |
| `App discovery failed: …` | The phone wasn't reachable. Check it's on the same Wi-Fi and was unlocked recently, then run `systemctl --user start altserver-refresh.service`. |
| `App inventory does not match the configured Apple team.` | The apps on the phone were signed by a different team than the one setup recorded. Rerun `python3 install.py`. |
| `Another refresh is already running.` | A previous run still holds the lock. Wait for it to finish. |

None of these renew anything, so a failed check is safe to retry. If you're stuck, open an issue on the [repo's issue tracker](https://github.com/ShaptakNaskar/iloader-linux-refresh/issues) with account names and device IDs removed from the log.

## About the author

I'm Shaptak Naskar (Sappy). I build Android apps, Linux tools, reverse-engineering projects and small games, and I write up how they work here. More of my work is in the [projects section of my portfolio](/#projects) and on the [blog](/#blogs). If you sideload [SpeedoME's unsigned iPhone build](/blog/speedome-kalman-filter), this timer keeps it alive too. You can also [contact me](/#contact).

The header illustration is AI-generated (Gemini 3 Pro Image). The timeline is drawn from the project's code and unit files.

## Sources

- [Apple Developer, "Choosing a Membership" (Personal Team limits)](https://developer.apple.com/support/compare-memberships/)
- [freedesktop.org, `systemd.timer` manual](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html)
- [iLoader](https://github.com/nab138/iloader)
- [AltKeeper](https://github.com/BartolomeoRusso9/altkeeper)
- [iLoader Linux Refresh source](https://github.com/ShaptakNaskar/iloader-linux-refresh)
