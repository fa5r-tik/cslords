// Converts wallpapers to WebP, crops the logo, writes favicon/apple icon. Skips silently if PNGs are missing.
import sharp from "sharp";
import fs from "fs";
const f = (n) => `public/bg/${n}.png`;
for (const n of ["phone", "tablet", "desktop"]) {
  if (!fs.existsSync(f(n))) { console.warn(`skip ${n}.png (missing)`); continue; }
  await sharp(f(n)).webp({ quality: 80 }).toFile(`public/bg/${n}.webp`);
}
if (fs.existsSync(f("desktop"))) {
  // Center logo crop from the 1672x941 desktop image. Adjust left/top/size if needed.
  const crop = { left: 576, top: 150, width: 520, height: 520 };
  await sharp(f("desktop")).extract(crop).resize(512, 512).png().toFile("public/logo.png");
  await sharp("public/logo.png").resize(64, 64).png().toFile("app/icon.png");
  await sharp("public/logo.png").resize(180, 180).png().toFile("app/apple-icon.png");
}
