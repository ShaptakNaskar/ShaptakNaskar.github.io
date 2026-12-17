# Running a 32-bit Android Live Wallpaper on ARM64 with Unicorn Emulation

*Shaptak Naskar · 2026-12-17*

![A phone showing a beach live wallpaper next to a stack of glowing circuit layers, an old chip nested inside a newer processor.](/blog-assets/dualreboot-arm64-unicorn/hero.webp)

My Beach HD was a live wallpaper I loved. A little animated beach on the home screen, umbrella and all, that panned as you swiped between pages. I still had a copy on my old phone. Then I tried it on my Nothing Phone (2) and it would not run.

The reason is simple and annoying. The app's engine only exists as 32-bit ARM code, and my phone runs an ARM64-only build of Android 16 with no 32-bit runtime at all. So I built [DualReBoot](/#projects), a 64-bit wrapper that runs the original ARMv7 engine inside a CPU emulator, in the app's own process, and redraws its old fixed-function graphics with modern shaders.

> **Key Takeaways**
>
> - A 32-bit `.so` can't be relabeled as `arm64-v8a`. A 64-bit process can't load ARM32 code, so the old engine has to be emulated or rewritten.
> - DualReBoot embeds the original ARMv7 engine as data and runs it in [Unicorn](https://www.unicorn-engine.org/), a CPU emulator library built on QEMU, inside a 128 MiB private guest address space.
> - The engine called OpenGL ES 1 fixed-function APIs, so DualReBoot replays them through a GLES 2 shader pipeline.
> - On the phone, touch-driven panning started at 42.77 FPS. Three CPU fixes took it to 67.99 FPS, with the p95 frame interval down from 33.34 ms to 22.24 ms.
> - You build it from an APK you supply. The repo publishes source and research only, with no APKs or original assets.

## Why a 32-bit app dies on a 64-bit-only phone

Android phones have been dropping 32-bit support since the Pixel 7, which Google announced in 2022 as the first Android phones that run only 64-bit apps ([Android Developers Blog, 2022](https://android-developers.googleblog.com/2022/10/64-bit-only-devices.html)). Removing 32-bit support saves up to 150 MB of RAM, according to the same post. Apps that ship only 32-bit native code stop working on those phones.

My Beach HD 2.2 (`com.dualboot.apps.beach`, version code 15) targets SDK 19 and ships three builds of its native engine, `libdbgengine.so`: `armeabi-v7a` (447,760 bytes), `armeabi` (460,020 bytes) and `x86` (571,140 bytes). There is no ARM64 build. The Java side is ordinary wallpaper code. The C++ engine does the real work: scene loading, animation, cameras and rendering.

Moving the ARM32 library into `lib/arm64-v8a` doesn't help. It still contains ARM and Thumb instructions and a 32-bit ABI, and a 64-bit process can't load it ([Android NDK, "Android ABIs"](https://developer.android.com/ndk/guides/abis)). Recompiling the Java side changes nothing either, because the engine is the part that's stuck in 32-bit.

That left two options:

1. **Rewrite the engine natively for ARM64.** That means recovering scene structures, serializers, the renderer and the animation logic as real source code. The Ghidra export alone came to about 1,478 ARMv7 function entries, and decompiler pseudocode does not compile.
2. **Run the original engine in an emulator inside the app.** It's slower, but it keeps the original behavior and gets a working wallpaper much sooner.

I went with option 2.

## How the emulator fits inside a wallpaper

[![Diagram: the ARM64 app process on the left with the original Java code, a new JNI library, a host bridge and a GLES 2 shader pipeline; a Unicorn guest on the right holding the original ARMv7 engine, import trampolines and guest memory.](/blog-assets/dualreboot-arm64-unicorn/dualreboot-architecture.svg)](/blog-assets/dualreboot-arm64-unicorn/dualreboot-architecture.svg)

Android only sees a normal 64-bit app. The new `arm64-v8a` library implements all 18 JNI methods the original Java code declares (`LoadFile`, `Update`, the preference setters and so on). Behind those methods, the original ARMv7 engine runs as guest code in Unicorn.

The guest gets its own 128 MiB address space. The ELF loader in the new library copies the engine's loadable segments to `0x00010000`, applies its relocations (`R_ARM_RELATIVE`, `R_ARM_ABS32`, `R_ARM_GLOB_DAT`, `R_ARM_JUMP_SLOT`) and runs its initializers in the guest. The heap starts at `0x00500000`, the stack sits below `0x00400000`, and a synthetic JNI environment lives at `0x00110000`. The emulated CPU is a Cortex-A15 with VFP, and it runs both ARM and Thumb code.

When the engine calls an imported function such as `malloc`, `fopen` or `glDrawElements`, it lands on a trampoline address. A hook catches it, runs a C++ implementation on the host, and returns to the guest. Unsupported imports fail loudly instead of guessing.

## The pointer problem

The original Java API passes the engine handle around as a Java `int`. On the 32-bit build, native `Create` returned a raw `EngineInterface*`, and `Destroy` cast the int back into a pointer. Recompile that pattern for ARM64 and you truncate every 64-bit pointer.

In DualReBoot those ints are **guest** addresses. A 32-bit guest pointer always fits, and host pointers never leave the host side. The Java signatures stay exactly as they were.

Calls into the guest also need their arguments laid out by hand. The JNI `Update` method has the descriptor `(IIIFFJDFZ)I`, and on ARM32 the 64-bit `long` and `double` arguments must be 8-byte aligned. The seventh 32-bit argument word is padding, so the `long` timestamp starts on an even register pair. If you copied the signature a decompiler guessed, you would put the timestamp in the wrong registers. The JNI header generated from the Java declarations gives the real layout.

## Redrawing fixed-function GL with shaders

The manifest says the app needs OpenGL ES 2.0, but the engine imports `libGLESv1_CM.so` and draws with fixed-function calls. My first bridge forwarded those calls to the legacy GL path. That rendered fine with desktop OpenGL. On the Android Emulator (an AVD on my PC), the same calls threw invalid-operation errors and the beach came out corrupted.

So DualReBoot reimplements the subset the scene uses as a GLES 2 pipeline: model-view and projection matrices, per-texture transforms, vertex colors, three texture stages with their combiner modes, and alpha testing done with a fragment `discard`. It does not implement all of OpenGL ES 1. The beach's materials are unlit, so lighting and fog are left out and fail explicitly if anything calls them.

Two old EGL bugs needed fixing too:

1. The original code compared `EGL_RENDERABLE_TYPE` against the exact values 1 and 4, but modern configs report a bitmask such as `0x45`. DualReBoot asks for an ES 2 config and passes `EGL_CONTEXT_CLIENT_VERSION=2`.
2. The original framebuffer was RGB565, which turned the night sky into visible bands. RGBA8888 smooths the gradients out.

## Making it smooth on a real phone

The first build worked on my Nothing Phone (2), but panning stuttered in a way the original app never did.

### What the profiler showed

The measurement script reads real presentation timestamps from SurfaceFlinger, not engine timings. The very first sweep recorded **36.47 FPS** with a 66.70 ms p95 frame interval. That early harness could sample a stale wallpaper layer or let the camera sweep expire during loading, so I fixed it to wait for a fresh, advancing surface. With the corrected harness, the same unoptimized build measured 42.84 FPS, and that's the baseline for everything below.

Simpleperf showed where the time went. The compatibility library, which includes Unicorn, took 54.76% of sampled CPU time, and the Android dynamic linker took 15.21%. `do_dlsym` alone was 8.69%, because the bridge looked up GL function addresses again on every call.

### What I changed

I tested one change at a time with the same harness, keeping the ones that helped and reverting the ones that didn't. Each bar is a single sequential run:

[![Bar chart of panning FPS: baseline 42.84; caching GL function targets 55.71, kept; letting guest bx lr stubs return 60.68, kept; uniform upload cache 57.50, reverted; native math subset 59.86, kept for correctness with no FPS gain; restricting executable guest memory 67.67, kept; virtual TLB mode 46.83, reverted.](/blog-assets/dualreboot-arm64-unicorn/dualreboot-fps.svg)](/blog-assets/dualreboot-arm64-unicorn/dualreboot-fps.svg)

- **Cache the 51 GL function targets.** The `dlsym` cost disappeared from the profile, and FPS went from about 43 to 56.
- **Let the import stubs return on their own.** The trampolines already contained `bx lr`. Before, every host call wrote the guest program counter and forced Unicorn to exit its run loop. Letting the stub return naturally brought it to about 61.
- **Mark only code pages executable.** All guest RAM had been read/write/execute, so Unicorn treated every heap and stack write as possible self-modifying code and invalidated translated blocks. With execute permission limited to the ELF code segments and the stub region, that hotspot vanished and FPS reached about 68.

Two ideas made things worse. A uniform-upload cache had worse tail frame times, and an alternate virtual-TLB mode pushed CPU time per frame to about 20 ms. Both got reverted. I also rewrote six math routines (vertex blending, three-bone skinning and four matrix products) as native C++. They pass 2,200 differential test cases against the original ARM32 code on the phone, but they didn't produce a measurable FPS gain by themselves.

### Before and after

To check the gain held up, I ran fresh controlled repeats of the first and final builds on the same phone. These repeat numbers are slightly different from the single runs in the chart:

| Build | Average FPS | p95 interval | Intervals over 25 ms |
| --- | ---: | ---: | ---: |
| Original ARM64 bridge | 42.77 | 33.34 ms | 14.86% |
| Optimized build | 67.99 | 22.24 ms | 0% |

That's roughly 59% more frames in the same stress test. Frame intervals still alternate between about 11.1 and 22.2 ms during high-refresh touch input, so it isn't perfectly even, and I haven't measured battery or thermal behavior over long sessions. Those numbers come from one phone and an injected `input swipe`, not a real finger.

## Building it yourself

DualReBoot doesn't ship an APK, the original engine or any of the original art. You bring your own copy of My Beach HD 2.2 from a legitimate source, and the build script does the rest on Linux x86-64 (WSL2 works):

```sh
git clone https://github.com/ShaptakNaskar/MyBeachDecompHD.git
cd MyBeachDecompHD
python3 scripts/build.py \
  --apk "/path/to/My Beach HD 2.2.apk" \
  --sdk "/path/to/Android/Sdk"
```

It checks the APK's payload hashes, downloads checksum-pinned Apktool and a pinned Unicorn release, decodes the app locally, compiles the ARM64 runtime, patches a temporary copy (min and target SDK 24, ES 2 EGL, RGBA8888) and signs the result. The output is `dist/my-beach-hd-arm64.apk`, with the native segments aligned to 16 KB. The build verifies that all 102 original assets survive byte for byte. Your APK never leaves your machine.

The engine bytes end up embedded in the new library as data, in a generated header that is blocked from Git. The new runtime and build tooling are GPL v2. The original app code and assets still belong to DualBoot Games. The repo publishes decompiled code as reference material only, and it doesn't touch the app's purchase or licensing logic.

## What's still open

The beach works on my phone again, and it pans at a decent frame rate. A fully native port would still need the engine's real types, serializers, animation and logic rebuilt as source, and the six math routines are a small start on that. Perfect high-refresh pacing, battery life and a physical 16 KB-page device are all still untested.

The project lives in a repo called `MyBeachDecompHD` (its original working name). The [technical deep dive](https://github.com/ShaptakNaskar/MyBeachDecompHD/blob/main/docs/TECHNICAL-DEEP-DIVE.md), [research journal](https://github.com/ShaptakNaskar/MyBeachDecompHD/blob/main/docs/RESEARCH-JOURNAL.md) and [performance notes](https://github.com/ShaptakNaskar/MyBeachDecompHD/blob/main/docs/PERFORMANCE.md) in the repo have every measurement and every dead end. If you have an old 32-bit app you miss, the same approach should work for it: load the old code as guest data, implement only the imports it actually calls, and measure on the real device.

## About the author

I'm Shaptak Naskar (Sappy). I build Android apps, Linux tools, reverse-engineering projects and small games, and I write up how they work here. More of my work is in the [projects section of my portfolio](/#projects), and the rest of my posts are on the [blog](/#blogs). If you're into Android internals, you might also like how I [filtered GPS glitches out of a speedometer app](/blog/speedome-kalman-filter). Questions or bug reports about DualReBoot go to the [repo's issue tracker](https://github.com/ShaptakNaskar/MyBeachDecompHD/issues), or [contact me](/#contact).

The header illustration is AI-generated (Gemini 3 Pro Image). The diagram and chart are drawn from the repo's own docs and measurements.

## Sources

- [Android Developers Blog, "64-bit-only devices" (October 2022)](https://android-developers.googleblog.com/2022/10/64-bit-only-devices.html)
- [Android NDK, "Android ABIs"](https://developer.android.com/ndk/guides/abis)
- [Unicorn CPU emulator](https://www.unicorn-engine.org/)
- [DualReBoot source, build guide and measurements](https://github.com/ShaptakNaskar/MyBeachDecompHD)
