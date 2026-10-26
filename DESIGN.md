# Lumea Design Direction & Architecture System

> Official visual identity and design contracts for Lumea Web Utilities.  
> Governed by antislop rules and human-grade craftsmanship standards.

---

## 1. Core Identity & Philosophy
- **Product:** Lumea — 34 Client-Side Web Utilities for PDF, images, text, and code.
- **Core Value:** Zero cloud uploads. 100% of compute executes inside browser memory (`ArrayBuffer`, WebAssembly, Web Workers, WebGL).
- **Tone & Mood:** Precision engineering tool (reminiscent of native desktop utilities like CyberChef, DevToys, and macOS Utilities).
- **Aesthetic Direction:** Utilitarian, fast, high-contrast, unbloated, distraction-free.

---

## 2. Antislop Dials
| Dial | Setting | Concrete Manifestation |
| :--- | :---: | :--- |
| **ENERGY** | **2 (Balanced)** | Confident and clear. Avoids screaming neon gradients, avoids flat sterile boredom. Uses crisp functional typography and purposeful data density. |
| **RHYTHM** | **2 (Structured Breaks)** | Breaks monotonous equal-width grids with an asymmetric Flagship Spotlight section, live telemetry metrics, and a View Mode switcher (Grid vs Dense Data Table). |
| **MOTION** | **1 (Restrained)** | Restrained micro-interactions only: hover elevations (`hover:border-zinc-400`), smooth tab transitions, and focus rings. Zero decorative floating animations or template bounce effects. |

---

## 3. Typography Contracts
- **Display & Headings:** `Outfit` (sans-serif, geometric-humanist, weights: 600, 700). Used exclusively for section titles and brand markers.
- **Body & Controls:** `Inter` (sans-serif, weights: 400, 500, 600). Used for all prose, descriptions, and interactive labels.
- **Metrics & Technical Runtimes:** `font-mono tabular-nums` (system mono / Inter mono). Used for tool counts, engine badges (`PDF-Lib WASM`, `MediaPipe WebGL`), and telemetry values.

---

## 4. Color Palette & Hierarchy
- **Neutrals (Zinc System):**
  - Light mode: `bg-white`, surfaces `bg-zinc-50`, borders `border-zinc-200`, text `text-zinc-900`.
  - Dark mode: `bg-zinc-950`, surfaces `bg-zinc-900`, borders `border-zinc-800`, text `text-zinc-50`.
- **Primary Functional Accent:**
  - `Emerald` (`#10b981` / `#059669`): Exclusively reserves meaning for "Local / Secure / Verified Sandbox".
- **Secondary Warning Accent:**
  - `Amber` (`#d97706`): Used only for external tool indicators.
- **Strict Rule:** Maximum 2 functional accents. Zero decorative purple/indigo gradient blobs.

---

## 5. Component & Radius Hierarchy
- **Outermost Panels & Cards:** `rounded-xl` (12px) or `rounded-2xl` (16px).
- **Controls, Buttons & Inputs:** `rounded-lg` (8px). Inner controls must never have a larger radius than their parent container.
- **Pills & Badges:** `rounded-md` (6px) or `rounded-full` for status indicators.
- **Focus Rings:** `focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none` on every keyboard-reachable element.
