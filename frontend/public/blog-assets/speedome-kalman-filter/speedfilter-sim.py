"""Line-by-line Python port of SpeedoME's SpeedFilter.kt, run on a synthetic 1 Hz drive.

Constants are copied from engine/.../Model.kt (object Tuning). Output: sim.json
"""
import json
import math
import random
from dataclasses import dataclass, replace, field

G = 9.81
JERK_Q, ACCEL_DECAY_S, GATE_SIGMA, MAX_ACCEL = 6.0, 3.0, 4.0, 1.5 * G
RESET_STREAK, RESET_MIN_SPREAD = 3, 2.0
ZERO_ENTER, ZERO_EXIT, ZERO_RELEASE_UPDATES = 0.45, 0.8, 2


@dataclass(frozen=True)
class F:
    v: float = 0.0
    a: float = 0.0
    p00: float = 25.0
    p01: float = 0.0
    p10: float = 0.0
    p11: float = 4.0
    t: float = 0.0
    init: bool = False
    streak: tuple = field(default_factory=tuple)
    rejects: int = 0
    zero: bool = True
    release: int = 0

    @property
    def output(self):
        return 0.0 if self.zero else self.v

    def predicted(self, dt):
        e = math.exp(-dt / ACCEL_DECAY_S)
        f00 = self.p00 + dt * self.p10
        f01 = self.p01 + dt * self.p11
        f10 = e * self.p10
        f11 = e * self.p11
        return replace(self, v=self.v + self.a * dt, a=self.a * e,
                       p00=f00 + dt * f01 + JERK_Q * dt ** 3 / 3,
                       p01=e * f01 + JERK_Q * dt ** 2 / 2,
                       p10=f10 + dt * f11 + JERK_Q * dt ** 2 / 2,
                       p11=e * f11 + JERK_Q * dt)

    def reset(self, z, r, t, rejects):
        return replace(self, v=z, a=0.0, p00=r + 1, p01=0.0, p10=0.0, p11=4.0, t=t, init=True,
                       streak=(), rejects=rejects, zero=z < ZERO_EXIT, release=0)

    def clamp_zero(self, z):
        if self.zero and self.v >= ZERO_EXIT and z is not None and z >= ZERO_EXIT:
            if self.release + 1 >= ZERO_RELEASE_UPDATES:
                return replace(self, zero=False, release=0)
            return replace(self, release=self.release + 1)
        if self.zero:
            return replace(self, release=0)
        if self.v < ZERO_ENTER:
            return replace(self, zero=True, release=0)
        return self

    def update(self, z, r, t):
        if not self.init:
            return self.reset(z, r, t, self.rejects), True
        dt = max(1e-3, t - self.t)
        v_prev = self.v
        p = replace(self.predicted(dt), t=max(t, self.t))
        y = z - p.v
        s = p.p00 + r
        sigmas = abs(y) / math.sqrt(s)
        implied = abs(z - v_prev) / dt
        if sigmas > GATE_SIGMA or implied > MAX_ACCEL:
            streak = (p.streak + (z,))[-RESET_STREAK:]
            consistent = len(streak) >= RESET_STREAK and \
                max(streak) - min(streak) <= max(RESET_MIN_SPREAD, 3 * math.sqrt(r))
            if consistent:
                return p.reset(z, r, p.t, p.rejects + 1), True
            return replace(p, streak=streak, rejects=p.rejects + 1).clamp_zero(None), False
        k0 = p.p00 / s
        k1 = p.p10 / s
        return replace(p, v=max(0.0, p.v + k0 * y), a=p.a + k1 * y,
                       p00=(1 - k0) * p.p00, p01=(1 - k0) * p.p01,
                       p10=p.p10 - k1 * p.p00, p11=p.p11 - k1 * p.p01,
                       streak=()).clamp_zero(z), True


def truth(t):
    """Parked 0-8 s, accelerate at 2.5 m/s^2 to 25 m/s (90 km/h), cruise."""
    if t < 8:
        return 0.0
    return min(25.0, 2.5 * (t - 8))


rng = random.Random(7)
SPEED_ACC = 0.5  # m/s, a typical reported Doppler speed accuracy for a good fix
spikes = {32: 55.6, 46: 61.0, 47: 3.0}  # 200 km/h, 220 km/h, then a dropout-style low read
rows, f = [], F()
for t in range(0, 61):
    z = spikes.get(t, max(0.0, truth(t) + rng.gauss(0, 0.25)))
    f, accepted = f.update(z, SPEED_ACC ** 2, float(t))
    rows.append({"t": t, "truth_kmh": round(truth(t) * 3.6, 1), "raw_kmh": round(z * 3.6, 1),
                 "filtered_kmh": round(f.output * 3.6, 1), "accepted": accepted})

json.dump(rows, open("sim.json", "w"), indent=1)
for r in rows:
    flag = "" if r["accepted"] else "  REJECTED"
    if r["t"] < 3 or r["t"] in (8, 9, 10, 17, 18, 31, 32, 33, 45, 46, 47, 48, 60) or flag:
        print(r, flag)
print("max raw", max(r["raw_kmh"] for r in rows), "max filtered", max(r["filtered_kmh"] for r in rows))
print("rejected", sum(not r["accepted"] for r in rows))
