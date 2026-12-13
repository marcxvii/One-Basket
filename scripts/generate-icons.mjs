import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const rootDir = process.cwd();
const publicIconsDir = path.join(rootDir, 'public', 'icons');
const capAssetsDir = path.join(rootDir, 'assets');

const iconSvgPath = path.join(publicIconsDir, 'icon.svg');

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#7687FF"/>
      <stop offset="52%" stop-color="#6172F3"/>
      <stop offset="100%" stop-color="#4A5CE2"/>
    </linearGradient>
    <linearGradient id="card" x1="128" y1="184" x2="384" y2="384" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="#EEF4FF" stop-opacity="0.94"/>
    </linearGradient>
    <linearGradient id="accent" x1="164" y1="248" x2="348" y2="248" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDE272"/>
      <stop offset="100%" stop-color="#F7C948"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(51.2 51.2) scale(0.8)">
    <path d="M180 206V172C180 130.026 214.026 96 256 96C297.974 96 332 130.026 332 172V206" stroke="#FFFFFF" stroke-width="28" stroke-linecap="round"/>
    <path d="M112 206C112 192.745 122.745 182 136 182H376C389.255 182 400 192.745 400 206L378.8 352.6C374.5 382.1 349.2 404 319.4 404H192.6C162.8 404 137.5 382.1 133.2 352.6L112 206Z" fill="url(#card)"/>
    <rect x="166" y="294" width="38" height="62" rx="14" fill="#6172F3"/>
    <rect x="237" y="250" width="38" height="106" rx="14" fill="#6172F3"/>
    <rect x="308" y="224" width="38" height="132" rx="14" fill="url(#accent)"/>
  </g>
</svg>`;

const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <linearGradient id="card" x1="128" y1="184" x2="384" y2="384" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="#EEF4FF" stop-opacity="0.94"/>
    </linearGradient>
    <linearGradient id="accent" x1="164" y1="248" x2="348" y2="248" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDE272"/>
      <stop offset="100%" stop-color="#F7C948"/>
    </linearGradient>
  </defs>
  <g transform="translate(179.2 179.2) scale(1.3)">
    <path d="M180 206V172C180 130.026 214.026 96 256 96C297.974 96 332 130.026 332 172V206" stroke="#FFFFFF" stroke-width="28" stroke-linecap="round"/>
    <path d="M112 206C112 192.745 122.745 182 136 182H376C389.255 182 400 192.745 400 206L378.8 352.6C374.5 382.1 349.2 404 319.4 404H192.6C162.8 404 137.5 382.1 133.2 352.6L112 206Z" fill="url(#card)"/>
    <rect x="166" y="294" width="38" height="62" rx="14" fill="#6172F3"/>
    <rect x="237" y="250" width="38" height="106" rx="14" fill="#6172F3"/>
    <rect x="308" y="224" width="38" height="132" rx="14" fill="url(#accent)"/>
  </g>
</svg>`;

const splashSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732" fill="none">
  <defs>
    <radialGradient id="sbg" cx="50%" cy="42%" r="72%">
      <stop offset="0%" stop-color="#7687FF"/>
      <stop offset="55%" stop-color="#6172F3"/>
      <stop offset="100%" stop-color="#4A5CE2"/>
    </radialGradient>
    <linearGradient id="card" x1="128" y1="184" x2="384" y2="384" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="#EEF4FF" stop-opacity="0.94"/>
    </linearGradient>
    <linearGradient id="accent" x1="164" y1="248" x2="348" y2="248" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDE272"/>
      <stop offset="100%" stop-color="#F7C948"/>
    </linearGradient>
  </defs>
  <rect width="2732" height="2732" fill="url(#sbg)"/>
  <circle cx="1366" cy="1366" r="560" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2"/>
  <circle cx="1366" cy="1366" r="820" stroke="#FFFFFF" stroke-opacity="0.07" stroke-width="2"/>
  <g transform="translate(1078 1078) scale(1.125)">
    <path d="M180 206V172C180 130.026 214.026 96 256 96C297.974 96 332 130.026 332 172V206" stroke="#FFFFFF" stroke-width="28" stroke-linecap="round"/>
    <path d="M112 206C112 192.745 122.745 182 136 182H376C389.255 182 400 192.745 400 206L378.8 352.6C374.5 382.1 349.2 404 319.4 404H192.6C162.8 404 137.5 382.1 133.2 352.6L112 206Z" fill="url(#card)"/>
    <rect x="166" y="294" width="38" height="62" rx="14" fill="#6172F3"/>
    <rect x="237" y="250" width="38" height="106" rx="14" fill="#6172F3"/>
    <rect x="308" y="224" width="38" height="132" rx="14" fill="url(#accent)"/>
  </g>
</svg>`;

async function main() {
  await fs.mkdir(publicIconsDir, { recursive: true });
  await fs.mkdir(capAssetsDir, { recursive: true });

  const iconSvgBuf = await fs.readFile(iconSvgPath);
  const maskableBuf = Buffer.from(maskableSvg);
  const foregroundBuf = Buffer.from(foregroundSvg);
  const splashBuf = Buffer.from(splashSvg);

  await Promise.all([
    // PWA icons
    sharp(iconSvgBuf).resize(192, 192).png().toFile(path.join(publicIconsDir, 'icon-192.png')),
    sharp(iconSvgBuf).resize(512, 512).png().toFile(path.join(publicIconsDir, 'icon-512.png')),
    sharp(maskableBuf).resize(512, 512).png().toFile(path.join(publicIconsDir, 'icon-maskable-512.png')),
    sharp(maskableBuf).resize(180, 180).png().toFile(path.join(publicIconsDir, 'apple-touch-icon.png')),
    // Capacitor Android source assets
    sharp(maskableBuf).resize(1024, 1024).png().toFile(path.join(capAssetsDir, 'icon-only.png')),
    sharp(foregroundBuf).resize(1024, 1024).png().toFile(path.join(capAssetsDir, 'icon-foreground.png')),
    sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 4,
        background: { r: 97, g: 114, b: 243, alpha: 1 },
      },
    })
      .png()
      .toFile(path.join(capAssetsDir, 'icon-background.png')),
    sharp(splashBuf).resize(2732, 2732).png().toFile(path.join(capAssetsDir, 'splash.png')),
  ]);

  console.log('Generated PWA icons in public/icons/ and Capacitor source assets in assets/.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
