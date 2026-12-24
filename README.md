# YashFin OS — Personal Money, Receivables & Payables PWA

Fast, credit-card-free personal money PWA for **iPhone (Safari → Add to Home Screen)** and **Laptop (Chrome/Edge/Firefox)**.

## Highlights
- **Unique "YF" Geometric Weave Icon** (`icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png`).
- **Face ID / Touch ID Unlock** (WebAuthn) + PIN fallback + Recovery Code reset + Alt+Tab Grace Window + instant Lock & Logout.
- **Clean Mobile Home**: Zero inline forms eating screen space — tap the floating **`+`** button for a smooth bottom sheet (with **`Today` / `Yesterday`** chips!).
- **Locked 4-Tab iPhone Bottom Nav** (`Home`, `Entries`, `Rec/Pay`, `Settings`) + direct quick-access cards for **Accounts** and **Tips & Alerts**.
- **iOS Safari Polished Inputs**: `16px` minimum font size (no auto-zoom), normalized date boxes, `100dvh`, `overscroll-behavior-y: contain`, and `env(safe-area-inset-bottom)`.
- **Mode × Palette Themes**: `Light` / `Dark` / `System Default` × **Classic Ivory**, **Emerald Mint**, **Royal Indigo**, **Sunset Terracotta**, **Ocean Cobalt**.

## Start on Laptop
```powershell
cd C:\Users\yashb\.gemini\antigravity\scratch\yashfin-os
python -m http.server 5500
```
Open **`http://localhost:5500`** (click **Try with Sample Data · PIN: `1234`** to explore!).
