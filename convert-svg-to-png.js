// Renders the Marketplace / extension page icon ("icon" in package.json) from its SVG.
// The activity bar uses vs-leet-logo.svg directly (monochrome, VS Code tints it), so it needs no PNG.
const sharp = require('sharp');
const path = require('path');

const svg = path.join(__dirname, 'resources', 'vs-leet-logo-color.svg');
const png = path.join(__dirname, 'resources', 'vs-leet-logo-color.png');

sharp(svg, { density: 300 })
  .resize(256, 256)
  .png()
  .toFile(png)
  .then(() => console.log('✓ PNG created at:', png))
  .catch((error) => console.error('Error converting', svg, 'to PNG:', error));
