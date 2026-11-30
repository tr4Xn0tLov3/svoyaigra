# Score-zero impact VFX source

Reference selected by the user: https://pin.it/587iGP0GS
Pinterest pin: “EXPLOSION_VFX var.01” by Ivan Boyko (VFX). Original animation: https://i.pinimg.com/originals/96/f0/b6/96f0b6d6c66a335d7f2c463932de719b.gif

The game uses the original 711×400 animation re-encoded as an animated WebP at higher quality, retaining all 124 source frames and a 2.64-second one-shot playback, plus a 711×400 still companion for reduced-motion settings. The replicated zero-out event triggers the full-screen effect on the host and each connected player view.

## Fire charge frame (2026-11-30)

The user supplied a 768×432 / 67-frame neon arena GIF as the reference for the frame that lights up on the victim's card before the blast. Only the glowing orb in the centre is used: it is keyed out of the dark magenta background by its green channel, colour-unmultiplied, stripped of the purple grid, and re-framed on a 512×512 transparent canvas. The result is `score-zero-orb-loop.webm` (VP9 with alpha, 384×384, 33 fps, seamless 2 s loop) and is shown over the victim's target button in `screen` blend mode, so the GIF's own background never appears.
