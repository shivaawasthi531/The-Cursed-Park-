<div align="center">

# 🌙 The Cursed Park: Escape Before 4

### A first-person spooky escape & puzzle game for the browser.

**Arav wakes up in a locked, abandoned park at midnight. No weapons. No way out.**
**Find the hammer, the door lock, and the master key — and escape before 4 a.m.**

<br/>

![Status](https://img.shields.io/badge/STATUS-EARLY%20DEVELOPMENT-orange?style=for-the-badge)
![Platform](https://img.shields.io/badge/PLATFORM-BROWSER-blue?style=for-the-badge&logo=googlechrome&logoColor=white)
![Genre](https://img.shields.io/badge/GENRE-HORROR%20%7C%20PUZZLE-black?style=for-the-badge)

<br/>

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier-FF6B6B?style=for-the-badge&logo=rust&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Howler.js](https://img.shields.io/badge/Howler.js-FFCA28?style=for-the-badge&logo=javascript&logoColor=black)
![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)

<br/>

[**🚀 Getting Started**](#-getting-started) •
[**🎮 Controls**](#-controls) •
[**🕹️ How to Play**](#️-how-to-play) •
[**🗺️ Roadmap**](#️-roadmap) •
[**🤝 Contributing**](#-contributing)

<br/>

> ⚠️ **Early Development:** Player, park, and several puzzles are implemented.
> The real enemy, night clock, sound, and remaining puzzles are still on the way.

</div>

---

## 🎮 What Is This?

**The Cursed Park** is a browser-based horror escape game built with **TypeScript**, **Three.js**, and **Rapier physics**. You play as **Arav**, trapped in a 140 × 140 meter abandoned park at midnight. The clock is ticking. The park is watching. You have until **4 a.m.** to find what you need and get out.

- 🧠 **No backend** — pure client-side game
- 📦 **No installs** — just open the browser and run
- 🎨 **Procedural everything** — textures, lighting, shadows, and fog generated in code
- 🕹️ **Physics-driven** — powered by Rapier for real collisions and movement

---

## ✨ Features

<table>
<tr>
<td width="50%">

### 🚶 Movement & Stealth
- First-person walking
- Running and crouching
- Hiding mechanics
- Smooth mouse-look camera

</td>
<td width="50%">

### 🌲 The Park
- 140 × 140 m open world
- Trees, houses, and gates
- Pole lights with night shadows
- Procedural code-generated textures
- Full moon and atmospheric fog

</td>
</tr>
<tr>
<td width="50%">

### 🧩 Puzzles & Story
- Garden shed plant puzzle
- Tunnel exploration
- Gate lock puzzle
- Diary pages to collect
- Multiple endings

</td>
<td width="50%">

### 🦇 Living World
- Bats that fly off every 6 seconds
- Ambient environmental details
- Built-in performance overlay
- Development test keys

</td>
</tr>
</table>

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Language** | ![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?logo=typescript&logoColor=white) | Type-safe game logic |
| **Rendering** | ![Three.js](https://img.shields.io/badge/-Three.js-000000?logo=three.js&logoColor=white) | 3D graphics and scene |
| **Physics** | ![Rapier](https://img.shields.io/badge/-Rapier-FF6B6B) | Collisions and movement |
| **Bundler** | ![Vite](https://img.shields.io/badge/-Vite-646CFF?logo=vite&logoColor=white) | Dev server and build |
| **Audio** *(planned)* | ![Howler.js](https://img.shields.io/badge/-Howler.js-FFCA28?logo=javascript&logoColor=black) | Sound effects and music |
| **Mobile** *(planned)* | ![Capacitor](https://img.shields.io/badge/-Capacitor-119EFF?logo=capacitor&logoColor=white) | Android build |

---

## 🚀 Getting Started

### Prerequisites

- [![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
- [![Git](https://img.shields.io/badge/Git-latest-F05032?logo=git&logoColor=white)](https://git-scm.com)

### Install & Run

```bash
# 1. Clone the repository
git clone https://github.com/shivaawasthi531/cursed-park.git

# 2. Enter the project
cd cursed-park

# 3. Install dependencies
npm install

# 4. Start the dev server
npm run dev
