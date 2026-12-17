# Building a GPS Speedometer That Shows Your Real Speed: A Kalman Filter for Spike Rejection

*Shaptak Naskar · 2026-12-17*

![A phone on a car dashboard at night showing a glowing speedometer, with a jagged spike in a glowing line being smoothed out above the road.](/blog-assets/speedome-kalman-filter/hero.webp)

I've always loved GPS speedometer apps. A big dial, a needle, your speed from satellites. What I didn't love was watching the number jump to 200 km/h while I was sitting in traffic.

[SpeedoME](/#projects) is my answer to that. It's a speedometer and trip computer for Android and iOS that shows the speed your GPS chip measures, cleaned by a small Kalman filter that throws out impossible readings. It never caps real speed, so a train at 300 km/h still reads 300.

> **Key Takeaways**
>
> - A common cause of 200 km/h glitches is working out speed by differencing two positions. A 50 m position jump in one second reads as 180 km/h.
> - SpeedoME uses the chip's own speed (typically Doppler-derived) and its reported accuracy, with position-derived speed only as a fallback.
> - A Kalman filter over speed and acceleration predicts each next reading. Readings more than 4σ from the prediction, or implying more than 1.5 g, get rejected.
> - Three consistent rejected readings in a row reset the filter to the new value, so it can't get stuck on a wrong speed.
> - A zero clamp with hysteresis keeps a parked phone at a steady 0.

## Where 200 km/h spikes come from

The obvious way to get speed from GPS is to take two positions, measure the distance between them and divide by the time. It's also a common source of spikes. Position fixes wander, and they wander most in cities and under trees. If one fix lands 50 m away from the last one, a 1-second difference reads 180 km/h, even if the car hasn't moved.

GNSS chips (GPS plus Galileo, GLONASS and BeiDou) can also measure velocity directly, from the Doppler shift of the satellite signals. Android exposes the raw Doppler measurement as the pseudorange rate in [`GnssMeasurement`](https://developer.android.com/reference/android/location/GnssMeasurement#getPseudorangeRateMetersPerSecond()). For `GPS_PROVIDER` fixes, chipsets typically fill `Location.getSpeed()` from their velocity solution, though Android's docs don't specify the method. Since Android 8.0 the chip can report how accurate it is through `getSpeedAccuracyMetersPerSecond()` ([Android `Location` reference](https://developer.android.com/reference/android/location/Location#getSpeedAccuracyMetersPerSecond())). Doppler speed doesn't depend on where the position fix landed, so a wandering fix doesn't turn into a fake speed.

So SpeedoME turns every source into a value with an uncertainty:

| Source | When it's used | How speed is computed | Uncertainty used |
| --- | --- | --- | --- |
| Chip speed (shown as `DOPPLER`) | Chip reports speed and speed accuracy | The chip's own value | The reported accuracy |
| Chip speed, no accuracy | Chip reports speed only | The chip's own value | A cautious value derived from position accuracy |
| Position-derived speed | No speed field at all | Displacement over the last 2 to 3 s; tiny movements count as 0 | (hAcc₁ + hAcc₂) × 0.35 ÷ Δt |
| Steps (walking mode) | Cadence above 0 | Cadence times a learned stride length | 0.3 m/s when GPS is weak, 0.6 m/s otherwise |

Location comes straight from `LocationManager.GPS_PROVIDER` at the fastest rate the chip supports. The app has no Google Play Services dependency.

## The filter: predict, gate, update

Even Doppler speed has bad readings, so every reading goes through a filter before it reaches the needle. The filter tracks two numbers, speed and acceleration, plus a 2×2 covariance matrix that says how sure it is of each.

Each fix runs three steps:

1. **Predict.** Move the state forward by the time since the last fix: speed grows by acceleration × time, and acceleration decays toward zero with a 3-second time constant. Uncertainty grows with a jerk noise term (q = 6), which sets how fast the filter lets acceleration change.
2. **Gate.** Compare the new reading with the prediction. Reject it if it sits more than **4σ** (four standard deviations of the expected error) from the prediction, or if reaching it from the last estimate would take more than **1.5 g** of acceleration.
3. **Update.** If the reading passes, blend it in with the standard Kalman gain, weighted by how uncertain the prediction and the reading are.

This is the gate in `SpeedFilter.kt`, lightly trimmed:

```kotlin
val p = predicted(dt)
val y = z - p.v                        // innovation: reading minus prediction
val s = p.p00 + r                      // its variance
val sigmas = abs(y) / sqrt(s)
val impliedAccel = abs(z - vPrev) / dt
if (sigmas > GATE_SIGMA || impliedAccel > MAX_ACCEL) {
    val streak = (p.rejectStreak + z).takeLast(RESET_STREAK)
    val consistent = streak.size >= RESET_STREAK &&
        streak.max() - streak.min() <= max(RESET_MIN_SPREAD, 3 * sqrt(r))
    if (consistent) return Update(p.reset(z, r, p.tNanos, p.rejectTotal + 1), true)
    return Update(p.copy(rejectStreak = streak, rejectTotal = p.rejectTotal + 1), false)
}
```

The 1.5 g limit is generous. Ordinary driving stays well below it, even hard braking is around 1 g, and a phone that's genuinely in a train or a plane changes speed gradually, so real high speeds pass the gate. The design plan states the rule as "Never reject a reading for being fast; reject only impossible jumps." A hard speed cap would break the app on a 300 km/h train or an 850 km/h flight.

## Recovering when the filter is wrong

A filter that rejects readings can lock itself out. Suppose you start the app in a tunnel, the first good fix arrives at 100 km/h, and the filter still thinks you're at 20. Every honest reading now looks like an impossible jump.

The reject streak handles that. The filter remembers the last three rejected readings. If all three agree with each other (their spread is within 2 m/s or 3σ, whichever is larger), the filter concludes the world really changed and resets to the latest reading. One wild spike never forms a consistent streak, but a real change in speed does within three fixes. There's a [unit test](https://github.com/ShaptakNaskar/SpeedoME/blob/main/engine/src/jvmTest/kotlin/com/sappy/speedome/engine/SpeedFilterTest.kt) for each side: `rejects a single impossible reading` and `accepts a real jump after three consistent rejects`.

## A steady zero when you're parked

GPS noise near zero speed makes a needle twitch between 0 and 3 km/h while you're parked. SpeedoME clamps the output to exactly 0 below 0.45 m/s (1.6 km/h). To leave zero, both the filtered estimate and the raw reading must stay above 0.8 m/s for two updates in a row. The gap between the two thresholds keeps the needle from flickering.

## What it looks like on a drive

To show the filter at work, I ported `SpeedFilter.kt` line by line to Python, used the same tuning constants, and fed it a synthetic 60-second drive at 1 Hz: parked, then speeding up to 90 km/h, then cruising. I added three bad readings: a 200 km/h spike, a 220 km/h spike, and a dropout to 11 km/h straight after it.

[![Line chart over 60 seconds. The raw readings follow a park, accelerate and cruise profile with spikes to 200 and 220 km/h and a drop to 11 km/h. The filtered speed tracks the real acceleration and stays near 90 km/h through all three bad readings, which are circled as rejected.](/blog-assets/speedome-kalman-filter/speedome-filter-sim.svg)](/blog-assets/speedome-kalman-filter/speedome-filter-sim.svg)

The filter rejected all three bad readings, and its highest output was 92.7 km/h, against a raw maximum of 219.6 km/h. Once it left zero, it followed the real 0 to 90 km/h climb without lag, because those readings stayed within the gates. The zero clamp shows up too. At 9 seconds the true speed is 9 km/h but the output still reads 0, because the clamp waits for a second reading above the threshold. The input is simulated, so the chart shows how the logic behaves on made-up noise. The [Python port and scenario](/blog-assets/speedome-kalman-filter/speedfilter-sim.py) are next to this post if you want to rerun it or try your own glitches.

## What the filter can't fix

The gates catch readings that disagree with recent history. A Doppler reading that's wrong but consistent, for example from signals bouncing off tall buildings, passes every gate. After a tunnel or a cold start, the reset needs three agreeing fixes, so the display can hold the old speed for about 3 seconds at 1 Hz. And a real change sharper than 1.5 g is held back until the streak resets, which only matters in a crash or on a roller coaster.

## Smooth needle, honest distance

GPS fixes arrive about once a second, but the screen redraws far more often. Between fixes, the needle chases the filter's prediction (speed plus acceleration × time since the fix), extrapolated for at most 1.5 s and never below 0, through a spring tuned per theme. Digital readouts only change when the value moves more than 0.6 of a display unit (km/h or mph) away from the number on screen, so the last digit doesn't flicker.

Distance comes from integrating the filtered speed, not from adding up position jumps, so a parked car doesn't creep up the odometer. Max speed also comes only from the filtered value. A single glitch can't set your trip's top speed to 200 km/h.

[![Four SpeedoME screens on a mock 88 km/h drive: the Retro analog dial, the Modern arc gauge, the Speed Tape view, and the Nerd page with raw and filtered speed, Doppler source and a count of 17 rejected readings.](/blog-assets/speedome-kalman-filter/speedome-themes.webp)](/blog-assets/speedome-kalman-filter/speedome-themes.webp)

The Nerd page on the right shows the filter's working: raw speed with its accuracy (`88.0 ±1.1`), filtered speed, the source (`DOPPLER`) and how many readings it has rejected. These screenshots come from an emulator fed mock GPS, which is why the page shows a MOCK badge.

[![SpeedoME's Nerd page: a satellite sky plot, raw speed 88.0 ±1.1, filtered speed 88.0 km/h, source DOPPLER, fix age 363 ms and FILTER 17 rejected.](/blog-assets/speedome-kalman-filter/speedome-nerd.webp)](/blog-assets/speedome-kalman-filter/speedome-nerd.webp)

## Testing without driving

The engine is pure Kotlin with no Android imports. It lives in a Kotlin Multiplatform module and runs JVM unit tests for the filter, trip stats, auto-range and arrival times. The same code runs in the iOS build. The filter is an immutable, serializable data class, and every update returns a new copy. Because of that, the engine's full state, filter included, goes into the trip snapshot. A trip killed by the system resumes with the filter exactly where it was.

For anything that needs a phone, the debug build can act as Android's mock location provider. `tools/mockstream.py --synthetic 60` drives every theme at 60 km/h from a PC, `tools/mockstream.py drive.gpx` replays a recorded track, and `--nospeed` strips the Doppler field to test the position fallback. A raw GPS logger in developer options records real drives that replay into engine tests.

## Try SpeedoME or tune the filter

SpeedoME 1.0.2 is on GitHub as a [signed Android APK](https://github.com/ShaptakNaskar/SpeedoME/releases/latest) (Android 8.0+) and an unsigned iPhone IPA you sign yourself. If you sign it with a free Apple account on Linux, my post on [renewing sideloaded apps with a systemd timer](/blog/iloader-linux-refresh) saves you the weekly re-sign. It's GPL-3.0, with no Play Services, no account and no analytics. If you want to tune the filter for your own app, the constants are in `Model.kt`, and the [design plan](https://github.com/ShaptakNaskar/SpeedoME/blob/main/docs/plan.md) explains each number.

## About the author

I'm Shaptak Naskar (Sappy). I build Android apps, Linux tools, reverse-engineering projects and small games, and I write up how they work here. More of my work is in the [projects section of my portfolio](/#projects) and on the [blog](/#blogs). Found a bug or have a question about SpeedoME? Open an issue on the [SpeedoME repo](https://github.com/ShaptakNaskar/SpeedoME/issues), or [contact me](/#contact).

The header illustration is AI-generated (Gemini 3 Pro Image). The screenshots are real app captures, and the chart's data comes from the simulation script linked above.

## Sources

- [Android `Location` reference (`getSpeed`, `getSpeedAccuracyMetersPerSecond`)](https://developer.android.com/reference/android/location/Location)
- [Android `GnssMeasurement` reference (pseudorange rate)](https://developer.android.com/reference/android/location/GnssMeasurement)
- [SpeedoME source, filter and design plan](https://github.com/ShaptakNaskar/SpeedoME)
- [`SpeedFilter.kt`](https://github.com/ShaptakNaskar/SpeedoME/blob/main/engine/src/commonMain/kotlin/com/sappy/speedome/engine/SpeedFilter.kt) and [`Model.kt` tuning constants](https://github.com/ShaptakNaskar/SpeedoME/blob/main/engine/src/commonMain/kotlin/com/sappy/speedome/engine/Model.kt)
