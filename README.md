# CineSandbox

**CineSandbox** is a browser-based 2D-first virtual film studio, previs, and techvis sandbox for directors, cinematographers, and gaffers. Stage actors, cameras, cinema lights, grip flags, and modular sets on a tactile **Matte Studio Hardware** top-down blueprint—or switch to **Real Location** mode to scout and light real streets anywhere in the world—while watching a live 3D optical **Director's Viewfinder** update in real time.

> **100% Free & Zero API Keys Required** — Satellite imagery, geocoding, 3D building footprints, solar angles, and optional street-level photo backdrops all use free public data sources.

---

## Features

### 1. Dual-Mode 2D Top-Down Tactical Map
- **Studio Blueprint Mode:** Full-bleed matte dark drafting grid with 0.5m snapping and modular set pieces (Standard Wall, Window Wall, Doorway Wall, Floor Tile, Stairs) plus **Wild Wall** toggles (hidden in camera, kept on the 2D plot).
- **Real Location (Satellite) Mode:** Full-bleed Esri World Imagery satellite map locked 1:1 to real-world meters-per-pixel at street-level zoom (`19`), defaulting to the Arts District in Los Angeles (`34.0405, -118.2345`). Search any street or city via OpenStreetMap Nominatim.
- **Direct On-Map Manipulation:**
  - Drag any object body to reposition.
  - Drag the **Gaffer Yellow aim handle** in front of selected Cameras, Lights, or Actors to rotate them directly on the map.
  - Drag the **Cyan FOV cone edges** on a selected Camera to adjust focal length (`14mm–200mm`) visually.
  - Drag the **Mint Focus Band bar** forward/backward inside the cone to rack focus in real time.
  - **2D Raycast Light Occlusion:** Kelvin/RGB light beams are physically clipped by solid walls (while streaming through window and doorway cutouts) and Negative Fill Flags.

### 2. Live 3D Director's Viewfinder (SmallHD-Style Field Monitor)
- **True Cinema Optics & DOF:** Real-world formulas for HFOV, VFOV, Hyperfocal Distance, Near/Far Focus Limits, and Total Depth of Field across **Full Frame**, **Super 35**, **ARRI 65 / IMAX**, **16mm**, and **Smartphone** sensors (`14mm–200mm`, `T/1.4–T/22`, `1x / 1.33x / 2x` anamorphic).
- **Click-to-Focus & Monitoring Tools:** Click any subject in the Viewfinder to raycast and lock focus distance. Toggle Aspect Ratio Mattes (`2.39:1`, `1.85:1`, `16:9`, `4:3`, `9:16`), Rule of Thirds, Crosshair, Monitoring LUTs (`Rec.709`, `Noir B&W`, `Teal & Orange`, `Warm Film`), Film Grain, and simulated False Color.
- **Real Location 3D Street Engine:**
  - Projects a `5×5` stitched Esri satellite ground texture (`~315m × 315m`) aligned 1:1 to the map.
  - Fetches real surrounding **OpenStreetMap 3D buildings** (`150m` radius), street trees, streetlights, and traffic signals via Overpass API mirrors, textured with procedural architectural facades and warm dusk/night glowing windows.
  - Renders a GLSL **Atmospheric Sky Dome** driven by real-world **SunCalc** solar azimuth and elevation.
  - Includes a **`STREET` toggle** that queries free **KartaView** street-level photography to composite your 3D actors and shadows over a real street photo when available.

### 3. Side-Profile Elevation & Tilt Widget
- Appears above the Viewfinder whenever a Camera or Light is selected.
- Drag vertically (`0.3m Ground` to `4.5m Crane`) to change height and drag the yellow tilt handle (`-45°` to `+45°`) to adjust pitch.
- **Auto-Target Lock (ON by default):** Keeps the nearest actor's face centered in the Viewfinder as you raise or lower the camera.

### 4. Blocking, Animation & Production Techvis Exports
- **Dolly Tracks & Blocking Paths:** Draw smooth Catmull-Rom spline dolly tracks (rendered with Gaffer Yellow railway ties) and actor paths directly on the map.
- **Timeline Sequencer (`Animate`):** Collapsible 0–15s (24fps) timeline with multi-camera live switching, Camera Cut markers, and keyframe interpolation for Dolly Position, Rack Focus, Actor Path, and Light Dimmer Cues.
- **Smart Set Checks:** `180° Rule` Line-of-Action visualizer with crossing warnings and a **Gear-in-Frame** detector badge in the Viewfinder.
- **Exports & Persistence:** Auto-save to `localStorage`, Save/Load `.json` scene files, **Storyboard Frame PNG** (with stamped slate bar), printable **Overhead Lighting Plot PNG** with legend, and a copyable **Production Gear List**.

---

## Prerequisites (What to Install)

Before running CineSandbox locally, install:

1. **Node.js (v18+ or v20/v22 LTS)** — includes `npm`
   - Download from [nodejs.org](https://nodejs.org/)
   - Verify in your terminal:
     ```bash
     node -v
     npm -v
     ```
2. **Git** (optional, if cloning via terminal)
   - Download from [git-scm.com](https://git-scm.com/)
3. **A Modern WebGL2 Browser** — Chrome, Edge, Firefox, or Safari with hardware acceleration enabled.

> All JavaScript/TypeScript dependencies (`react`, `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `zustand`, `leaflet`, `suncalc`, `lucide-react`, `tailwindcss`, `vite`) are installed automatically by `npm install`.

---

## Download & Run Locally

### 1. Download the Repository
Clone with Git:
```bash
git clone https://github.com/Pavan186186/cine-sandbox.git
cd cine-sandbox
```
*(Or click **Code → Download ZIP** on GitHub and extract the folder.)*

### 2. Install Dependencies
```bash
npm install
```

### 3. Start the Development Server
```bash
npm run dev
```
Open the local URL printed in your terminal (typically `http://localhost:5173`).

### 4. Build for Production (Optional)
```bash
npm run build
npm run preview
```

---

## How to Use

### Controls & Shortcuts
| Action | Control |
| :--- | :--- |
| **Place Objects** | Click a bottom hotbar slot or press **`1`–`6`** (`1` Actor, `2` Cam, `3` Light, `4` Wall, `5` Grip, `6` Prop), then click the map to drop (`Shift+Click` to place multiple) |
| **Cancel Placement / Deselect** | **`Esc`** or **Right-Click** |
| **Pan Map** | **Right-Drag**, **Middle-Drag**, or **`Space` + Left-Drag** |
| **Zoom Map** | **Mouse Scroll Wheel** or **`+` / `-`** controls on the right edge |
| **Move Object** | **Left-Drag** object body |
| **Rotate Camera / Light / Actor** | Drag the **Gaffer Yellow aim handle** |
| **Adjust Lens Focal Length** | Drag the **Cyan diamond handles** on the selected camera's FOV cone edges |
| **Rack Focus** | Drag the **Mint `FOCUS` bar** on the map, or click any subject inside the Viewfinder |
| **Toggle 0.5m Grid Snap** | Press **`G`** |
| **Delete Selected Object** | Press **`Delete`** or **`Backspace`** |

### Quick Workflow
1. **Studio Mode:** Pick a starter set from **Set Presets** (`Empty Soundstage`, `Interrogation Room`, `Night Alley`) or drop your own walls, actors, lights, and cameras using keys `1`–`6`.
2. **Real Location Mode:** Switch the top bar to **Real Location**, search any street or intersection, drag the **Time-of-Day** slider to preview real sunlight angles, and click **Sync 3D Buildings** to load surrounding OSM architecture into the Viewfinder (or toggle **`STREET`** in the Viewfinder for a KartaView street photo backdrop).
3. **Adjust Height & Tilt:** Select a Camera or Light to use the **Floating Context Pill** above the hotbar and the **Side-Profile Elevation Widget** above the Viewfinder.
4. **Animate & Export:** Click **Animate** to reveal the timeline and switch cameras/cuts, then use **Export** to download a stamped Storyboard PNG, Overhead Lighting Plot PNG, or copyable Production Gear List.

---

## Tech Stack & Free Data Sources

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Zustand, Lucide Icons
- **3D & Optics:** Three.js, React Three Fiber, Drei, `@react-three/postprocessing`
- **Mapping & Solar Math:** Leaflet, SunCalc
- **Free Zero-Key APIs:**
  - **Esri World Imagery** (satellite map & 3D ground tiles)
  - **OpenStreetMap Nominatim** (location search)
  - **OpenStreetMap Overpass API** (3D building footprints, trees, streetlights, traffic signals)
  - **KartaView / OpenStreetCam** (optional street-level photo backdrop)
