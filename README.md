# VacheToro — Bulls & Cows Arcade

A responsive **VacheToro** (Bulls & Cows) web game built for **phone and PC**, featuring:

- **vs Robot (4 AI Tiers)**: Easy, Medium, Hard, and **Elite (Very Hard)** — pure minimax & information-theory math with **zero scriptage / zero cheating** (the AI never sees your secret).
- **Online Multiplayer (1–8 Players)**: Real-time WebSocket rooms with room codes & invite links.
  - **Ring Mode (`1 → 2 → 3 → 1`)**: Crack the next player's secret first.
  - **Shared Secret Race**: Everyone races to crack a shared code first (other players' digits are masked during play).
  - **Free-for-All Duel**: Pick which opponent to attack; cracking their code eliminates them.
  - Supports **Turn-Based** or **Real-Time Simultaneous** pacing, plus **adding Robot players** to online rooms.
- **Local Pass & Play (2–8 Players)**: Play on one device with privacy screens between turns.
- **Solo Challenge**: Crack a hidden secret with live timer & attempts counter.
- **Rules & Variants**: Classic (4 unique digits), Repeats Chaos, 5-Digit Pro, **10-Digit Master**, and **Custom Sandbox** (length 2–10, repeats ON/OFF, leading 0 ON/OFF, custom digit pool, max attempts).
- **Bilingual UI**: English & French (`EN / FR`), built-in digit scratchpad, physical keyboard + mobile touch keypad, and Web Audio sound effects.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` on PC or the printed LAN IP on your phone.

## Build & Production

```bash
npm run build
npm start
```

## Test

```bash
npm run typecheck
npm test
```
