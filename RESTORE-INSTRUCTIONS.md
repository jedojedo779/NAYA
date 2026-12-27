# NAYA source restoration package

This package preserves the intended Vite project layout. The application entry files and source modules belong under `src/`; `package.json`, `package-lock.json`, `index.html`, and Vite/Tailwind/PostCSS configuration stay at the repository root.

## Restore to GitHub
1. Download and extract this ZIP on your computer.
2. Open `jedojedo779/NAYA` on GitHub, branch `main`.
3. Upload/replace the extracted project contents at the repository root, preserving the `src/` and `supabase/` folders. Do not upload the ZIP itself as a replacement for the source tree.
4. Confirm that `src/main.jsx`, `src/App.jsx`, `src/lib/auth.js`, `src/lib/db.js`, and the complete `src/lib/` directory are present.
5. Commit the restored files. Then run a Vercel Preview build before production deployment.

## Validation performed
- Archive structure inspected: 204 ZIP entries.
- Static relative-import scan of JS/JSX/TS/TSX source: 0 unresolved relative imports after excluding comments.
- A full `npm run build` was not completed in this environment because dependency installation (`npm ci`) timed out; do not treat this package as build-tested.
