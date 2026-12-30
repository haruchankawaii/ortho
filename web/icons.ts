/**
 * Ortho Drafting Glyphs - Bespoke Swiss International Typographic SVG Icon System.
 * Every glyph is drawn on a 16x16 architectural drafting grid (stroke-width 1.5, square caps, miter joins),
 * matching the left CAD toolrail without external icon fonts, Lucide clones, emojis, or generic AI cliches.
 */

const GLYPHS: Record<string, string> = {
  // Topbar context & actions
  housePlan:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2.5 8H9M9 2.5V8M9 11V13.5" stroke="currentColor" stroke-width="1.3"/>',
  floors:
    '<path d="M8 2.2L14 5.2L8 8.2L2 5.2L8 2.2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 8.2L8 11.2L14 8.2M2 11.2L8 14.2L14 11.2" stroke="currentColor" stroke-width="1.4"/>',
  pin:
    '<path d="M8 14L3.8 8.8A4.6 4.6 0 1 1 12.2 8.8L8 14Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="6.7" y="5.3" width="2.6" height="2.6" fill="currentColor"/>',
  folder:
    '<path d="M2 3.5H6.5L8 5.2H14V13H2V3.5Z" stroke="currentColor" stroke-width="1.5"/>',
  autoGrid:
    '<rect x="2" y="2" width="5" height="6.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="9" y="2" width="5" height="4" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="2" y="10.5" width="5" height="3.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="9" y="8" width="5" height="6" stroke="currentColor" stroke-width="1.5"/>',
  blueprint:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5.5 3V13M10.5 3V13M2 8H14" stroke="currentColor" stroke-width="1.15" stroke-dasharray="1.8 1.5"/>' +
    '<rect x="6.8" y="6.2" width="2.4" height="3.6" stroke="currentColor" stroke-width="1.3"/>',
  undo:
    '<path d="M5.5 4.2L2.3 7.2L5.5 10.2" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M3 7.2H10.5C12.4 7.2 13.7 8.4 13.7 10.2C13.7 12 12.4 13 10.5 13H6.5" stroke="currentColor" stroke-width="1.5"/>',
  redo:
    '<path d="M10.5 4.2L13.7 7.2L10.5 10.2" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M13 7.2H5.5C3.6 7.2 2.3 8.4 2.3 10.2C2.3 12 3.6 13 5.5 13H9.5" stroke="currentColor" stroke-width="1.5"/>',
  fit:
    '<path d="M2.2 5.5V2.2H5.5M10.5 2.2H13.8V5.5M13.8 10.5V13.8H10.5M5.5 13.8H2.2V10.5" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="6.3" y="6.3" width="3.4" height="3.4" fill="currentColor"/>',
  sun:
    '<circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M8 1.5V3.3M8 12.7V14.5M1.5 8H3.3M12.7 8H14.5M3.4 3.4L4.7 4.7M11.3 11.3L12.6 12.6M12.6 3.4L11.3 4.7M4.7 11.3L3.4 12.6" stroke="currentColor" stroke-width="1.4"/>',
  sunPath:
    '<path d="M2 12.5A6 6 0 0 1 14 12.5" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 1.4"/>' +
    '<circle cx="10.8" cy="6.4" r="1.9" fill="currentColor"/>' +
    '<path d="M1.5 13H14.5" stroke="currentColor" stroke-width="1.3"/>',
  texture:
    '<rect x="2" y="2" width="12" height="12" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 6H14M2 10H14M6 2V6M10 6V10M6 10V14" stroke="currentColor" stroke-width="1.2"/>',
  command:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M4.8 6.4L7 8.2L4.8 10M8.2 10H11.5" stroke="currentColor" stroke-width="1.4"/>',
  moon:
    '<path d="M12.8 10.3A5.3 5.3 0 0 1 5.7 3.2A5.5 5.5 0 1 0 12.8 10.3Z" stroke="currentColor" stroke-width="1.5"/>',
  pdfExport:
    '<path d="M3 2H9.5L13 5.5V14H3V2Z" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M9.5 2V5.5H13M6 10H10M8 8V12" stroke="currentColor" stroke-width="1.3"/>',
  chevronDown:
    '<path d="M4 6.2L8 10.2L12 6.2" stroke="currentColor" stroke-width="1.6"/>',

  // File & Export menu items
  save:
    '<path d="M2.5 2.5H11.2L13.5 4.8V13.5H2.5V2.5Z" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="5" y="2.5" width="5" height="3.6" stroke="currentColor" stroke-width="1.2"/>' +
    '<rect x="5" y="8.8" width="6" height="4.7" stroke="currentColor" stroke-width="1.2"/>',
  open:
    '<path d="M2 4H6.5L8 5.5H13.5V8H2V4Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 8H14L12.6 13H3.4L2 8Z" stroke="currentColor" stroke-width="1.4"/>',
  projects:
    '<rect x="2" y="2.5" width="8.5" height="8.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M5.5 13.5H13.5V5.5" stroke="currentColor" stroke-width="1.5"/>',
  shareLink:
    '<path d="M6.8 9.2L9.2 6.8" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M8.5 4.8L10.3 3A2.4 2.4 0 0 1 13.7 6.4L11.9 8.2" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M7.5 11.2L5.7 13A2.4 2.4 0 0 1 2.3 9.6L4.1 7.8" stroke="currentColor" stroke-width="1.5"/>',
  sheetPack:
    '<rect x="2" y="4" width="9.5" height="9.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M4.5 2H14V11.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M4.5 7.5H9M4.5 10H8" stroke="currentColor" stroke-width="1.2"/>',
  vector:
    '<path d="M3 13L8 3L13 13" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="6.7" y="1.7" width="2.6" height="2.6" fill="currentColor"/>' +
    '<rect x="1.7" y="11.7" width="2.6" height="2.6" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="11.7" y="11.7" width="2.6" height="2.6" stroke="currentColor" stroke-width="1.3"/>',
  dxfCad:
    '<path d="M2 13.5H14M2.5 2V14" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5.5 10.5L12.5 3.5M9.5 3.5H12.5V6.5" stroke="currentColor" stroke-width="1.4"/>',
  bimIfc:
    '<path d="M8 2L13.5 5.1V11L8 14L2.5 11V5.1L8 2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 8V14M8 8L13.5 5.1M8 8L2.5 5.1" stroke="currentColor" stroke-width="1.2"/>',
  gallery4:
    '<rect x="2" y="2" width="5" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="9" y="2" width="5" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="2" y="9" width="5" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="9" y="9" width="5" height="5" stroke="currentColor" stroke-width="1.4"/>',
  showcase360:
    '<rect x="2" y="2.5" width="12" height="8.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M5.5 13.5H10.5M8 11V13.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="8" cy="6.8" r="2.2" stroke="currentColor" stroke-width="1.2"/>',
  imageHd:
    '<rect x="2" y="2.5" width="12" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2.5 11.2L6 7.8L8.8 10.4L11 8.5L13.5 11.2" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="9.6" y="4.8" width="1.8" height="1.8" fill="currentColor"/>',
  xlsx:
    '<rect x="2" y="2.5" width="12" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2 6H14M2 9.8H14M6.5 6V13.5M10.5 6V13.5" stroke="currentColor" stroke-width="1.2"/>',
  csv:
    '<rect x="2.5" y="2" width="11" height="12" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5 5.5H11M5 8.2H11M5 10.9H9" stroke="currentColor" stroke-width="1.3"/>',
  rulerScale:
    '<rect x="1.8" y="5.5" width="12.4" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M5 5.5V8.3M8 5.5V9.2M11 5.5V8.3" stroke="currentColor" stroke-width="1.3"/>',

  // View modes & layers
  view2d:
    '<rect x="2" y="2" width="12" height="12" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2 7.5H8.5M8.5 2V10.5" stroke="currentColor" stroke-width="1.3"/>',
  viewElev:
    '<path d="M2 7.2L8 2.5L14 7.2" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M3.5 6.3V13.5H12.5V6.3" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="6.5" y="9" width="3" height="4.5" stroke="currentColor" stroke-width="1.2"/>',
  viewIso:
    '<path d="M8 2L13.5 5.2V10.8L8 14L2.5 10.8V5.2L8 2Z" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M8 8V14M8 8L13.5 5.2M8 8L2.5 5.2" stroke="currentColor" stroke-width="1.2"/>',
  view3d:
    '<path d="M8 2L13.5 5.2V10.8L8 14L2.5 10.8V5.2L8 2Z" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M8 8L13.5 5.2V10.8L8 14V8Z" fill="currentColor" fill-opacity="0.24"/>' +
    '<path d="M8 8V14M8 8L13.5 5.2M8 8L2.5 5.2" stroke="currentColor" stroke-width="1.2"/>',
  viewSplit:
    '<rect x="1.8" y="2.5" width="12.4" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="8" y1="2.5" x2="8" y2="13.5" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="9.8" y="5" width="2.6" height="6" fill="currentColor" fill-opacity="0.28"/>',
  climate:
    '<circle cx="5.2" cy="5.2" r="2.2" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 11.2H11.5L9.8 9.5M4.5 13.5H13.5L11.8 11.8" stroke="currentColor" stroke-width="1.4"/>',
  layers:
    '<path d="M8 2.2L13.8 5.2L8 8.2L2.2 5.2L8 2.2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2.2 8.3L8 11.3L13.8 8.3M2.2 11.1L8 14.1L13.8 11.1" stroke="currentColor" stroke-width="1.4"/>',
  layerGrid:
    '<path d="M2 5.5H14M2 10.5H14M5.5 2V14M10.5 2V14" stroke="currentColor" stroke-width="1.2"/>',
  layerFond:
    '<path d="M2 13H14M3.5 13L5.5 7.5H10.5L12.5 13M6.5 7.5V3H9.5V7.5" stroke="currentColor" stroke-width="1.4"/>',
  layerRoof:
    '<path d="M1.8 9L8 3.2L14.2 9M4 7V13H12V7" stroke="currentColor" stroke-width="1.4"/>',
  layerRcp:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.2 1.6"/>' +
    '<circle cx="8" cy="8" r="2.2" stroke="currentColor" stroke-width="1.3"/>',
  layerCol:
    '<rect x="4.5" y="4.5" width="7" height="7" fill="currentColor"/>' +
    '<path d="M2 8H14M8 2V14" stroke="currentColor" stroke-width="1.2"/>',
  layerMep:
    '<path d="M3 12V6H8V10H13V4" stroke="currentColor" stroke-width="1.5"/>' +
    '<circle cx="3" cy="12" r="1.4" fill="currentColor"/><circle cx="13" cy="4" r="1.4" fill="currentColor"/>',
  layerFurn:
    '<rect x="2.5" y="4" width="11" height="8" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2.5 7.2H13.5M5.5 4V7.2M10.5 4V7.2" stroke="currentColor" stroke-width="1.2"/>',
  layerDim:
    '<path d="M2 10.5H14M3.2 4.5V12M12.8 4.5V12M2 11.8L4.5 9.2M11.5 11.8L14 9.2" stroke="currentColor" stroke-width="1.3"/>',
  layerNote:
    '<circle cx="8" cy="8" r="3.8" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 8H14M8 2V14" stroke="currentColor" stroke-width="1.2"/>',
  layerHatch:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2.5 7.5L7.5 2.5M2.5 12.5L12.5 2.5M7.5 13.5L13.5 7.5" stroke="currentColor" stroke-width="1.2"/>',
  layerAudit:
    '<path d="M8 2L13 4V8.2C13 11.2 10.8 13 8 14C5.2 13 3 11.2 3 8.2V4L8 2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M5.6 8.2L7.3 9.9L10.6 6.4" stroke="currentColor" stroke-width="1.5"/>',

  // 3D Toolbar & Studio
  walk:
    '<path d="M2 8C3.8 4.8 6 3.8 8 3.8C10 3.8 12.2 4.8 14 8C12.2 11.2 10 12.2 8 12.2C6 12.2 3.8 11.2 2 8Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="8" cy="8" r="2" fill="currentColor"/>',
  orbit:
    '<ellipse cx="8" cy="8" rx="6" ry="2.8" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="8" cy="8" r="2.2" stroke="currentColor" stroke-width="1.4"/>',
  xray:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.4 1.6"/>' +
    '<path d="M5.5 2.5V13.5M10.5 2.5V13.5M2.5 8H13.5" stroke="currentColor" stroke-width="1.3"/>',
  measure3d:
    '<path d="M3 13L13 3" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="1.8" y="11.8" width="2.6" height="2.6" fill="currentColor"/>' +
    '<rect x="11.6" y="1.8" width="2.6" height="2.6" fill="currentColor"/>' +
    '<path d="M5.5 7.5L7 9M8.5 4.5L10 6" stroke="currentColor" stroke-width="1.2"/>',
  brush3d:
    '<rect x="2.5" y="2.5" width="9.5" height="4" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M12 4.5H13.8V8.5H8V10.2" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="6.6" y="10.2" width="2.8" height="3.8" stroke="currentColor" stroke-width="1.4"/>',
  eyedropper:
    '<path d="M10.5 2.3L13.7 5.5L6.5 12.7L3 13.2L3.5 9.7L10.5 2.3Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8.5 4.3L11.7 7.5" stroke="currentColor" stroke-width="1.4"/>',
  cutRoof:
    '<path d="M2 8H14" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 1.5"/>' +
    '<path d="M3.5 5.5L8 2.2L12.5 5.5M4 10.5V13.5H12V10.5" stroke="currentColor" stroke-width="1.4"/>',
  sliders:
    '<path d="M2 4.2H14M2 8H14M2 11.8H14" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="4.5" y="2.8" width="2.4" height="2.8" fill="var(--surface, #fff)" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="9.5" y="6.6" width="2.4" height="2.8" fill="var(--surface, #fff)" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="5.5" y="10.4" width="2.4" height="2.8" fill="var(--surface, #fff)" stroke="currentColor" stroke-width="1.4"/>',
  present:
    '<rect x="2" y="2.5" width="12" height="9" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M6.8 5.2L10.2 7L6.8 8.8V5.2Z" fill="currentColor"/>' +
    '<path d="M5 13.8H11" stroke="currentColor" stroke-width="1.5"/>',
  camera:
    '<path d="M2 5H5L6.2 3.2H9.8L11 5H14V13H2V5Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="8" cy="8.8" r="2.3" stroke="currentColor" stroke-width="1.4"/>',
  bpShell:
    '<rect x="2.5" y="3" width="11" height="10" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2.5 3L13.5 13M13.5 3L2.5 13" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 2"/>',
  bpExplode:
    '<path d="M8 1.8L13 4.2L8 6.6L3 4.2L8 1.8Z" stroke="currentColor" stroke-width="1.3"/>' +
    '<path d="M3 8L8 10.4L13 8M3 11.6L8 14L13 11.6" stroke="currentColor" stroke-width="1.3"/>',
  bpOrtho:
    '<rect x="2.5" y="4.5" width="7" height="7" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2.5 4.5L6.2 2H13.2V9L9.5 11.5M9.5 4.5L13.2 2" stroke="currentColor" stroke-width="1.3"/>',
  pano360:
    '<ellipse cx="8" cy="8" rx="6" ry="3.2" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 2.5V13.5M10.5 10.6L8 11.5L9.8 9.2" stroke="currentColor" stroke-width="1.3"/>',
  video:
    '<rect x="2" y="4" width="8.5" height="8" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M10.5 6.8L14 4.8V11.2L10.5 9.2V6.8Z" stroke="currentColor" stroke-width="1.4"/>',
  compass:
    '<circle cx="8" cy="8" r="5.8" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 3.6L9.6 8L8 12.4L6.4 8L8 3.6Z" stroke="currentColor" stroke-width="1.2"/>' +
    '<path d="M8 3.6L9.6 8H6.4L8 3.6Z" fill="currentColor"/>',
  bulb:
    '<path d="M5.5 9.8A3.6 3.6 0 1 1 10.5 9.8L10 11.5H6L5.5 9.8Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M6.2 13.5H9.8" stroke="currentColor" stroke-width="1.5"/>',
  reno:
    '<rect x="2" y="3" width="5.5" height="10" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 1.5"/>' +
    '<rect x="8.5" y="3" width="5.5" height="10" stroke="currentColor" stroke-width="1.6"/>',
  bookmark:
    '<path d="M4 2.2H12V13.8L8 10.8L4 13.8V2.2Z" stroke="currentColor" stroke-width="1.4"/>',
  compareAb:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 1.8V14.2" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="2" y="3" width="6" height="10" fill="currentColor" fill-opacity="0.16"/>',
  refresh:
    '<path d="M13 8A5 5 0 1 1 11.3 4.3" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M11.6 2V4.8H8.8" stroke="currentColor" stroke-width="1.5"/>',

  // Inspector tabs & sub-navigation
  rab:
    '<rect x="2.5" y="2" width="11" height="12" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5 5.2H11M5 8H8.5M10 8H11M5 10.8H8.5M10 10.8H11" stroke="currentColor" stroke-width="1.3"/>',
  schedule:
    '<path d="M2.5 2.5V13.5H13.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M4.5 5H9.5M6.5 8H12M8.5 11H13" stroke="currentColor" stroke-width="1.8"/>',
  assets:
    '<path d="M8 2.2L13.5 5.2V10.8L8 13.8L2.5 10.8V5.2L8 2.2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 8V13.8M8 8L13.5 5.2M8 8L2.5 5.2" stroke="currentColor" stroke-width="1.3"/>',
  info:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5 5.5H11M5 8.2H11M5 10.9H8.8" stroke="currentColor" stroke-width="1.3"/>',
  building:
    '<path d="M2 7.5L8 2.5L14 7.5V13.5H2V7.5Z" stroke="currentColor" stroke-width="1.4"/>',
  interior:
    '<rect x="2.5" y="6.5" width="11" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M4 6.5V4H12V6.5M3.5 11.5V13.5M12.5 11.5V13.5" stroke="currentColor" stroke-width="1.4"/>',
  shopping:
    '<path d="M3 4.5H13L12.2 13.5H3.8L3 4.5Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M5.5 4.5V3.5A2.5 2.5 0 0 1 10.5 3.5V4.5" stroke="currentColor" stroke-width="1.4"/>',
  finance:
    '<path d="M2.5 13H13.5M4.5 13V9M8 13V6M11.5 13V3.5" stroke="currentColor" stroke-width="1.8"/>',
  custom3d:
    '<rect x="3" y="5" width="7" height="8" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M3 5L6.5 2.5H13.5V10.5L10 13M10 5L13.5 2.5" stroke="currentColor" stroke-width="1.3"/>',

  // Asset categories
  catAll:
    '<rect x="2.2" y="2.2" width="4.6" height="4.6" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="9.2" y="2.2" width="4.6" height="4.6" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="2.2" y="9.2" width="4.6" height="4.6" stroke="currentColor" stroke-width="1.4"/>' +
    '<rect x="9.2" y="9.2" width="4.6" height="4.6" stroke="currentColor" stroke-width="1.4"/>',
  catBed:
    '<rect x="2" y="5.5" width="12" height="6.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 8H14M4.5 5.5V4H7.5V5.5M8.5 5.5V4H11.5V5.5" stroke="currentColor" stroke-width="1.2"/>',
  catLiving:
    '<rect x="2" y="6.5" width="12" height="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M3.5 6.5V4H12.5V6.5M3 11.5V13.2M13 11.5V13.2" stroke="currentColor" stroke-width="1.3"/>',
  catKitchen:
    '<rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="6" cy="6" r="1.4" stroke="currentColor" stroke-width="1.2"/>' +
    '<circle cx="10.2" cy="6" r="1.4" stroke="currentColor" stroke-width="1.2"/>' +
    '<path d="M2.5 9.8H13.5" stroke="currentColor" stroke-width="1.2"/>',
  catBath:
    '<path d="M8 2.2C8 2.2 3.8 6.8 3.8 9.8A4.2 4.2 0 1 0 12.2 9.8C12.2 6.8 8 2.2 8 2.2Z" stroke="currentColor" stroke-width="1.4"/>',
  catElec:
    '<rect x="2" y="4.5" width="12" height="5.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M4.5 8H11.5M5 12.5H7.2M8.8 12.5H11" stroke="currentColor" stroke-width="1.3"/>',
  catExterior:
    '<path d="M8 2.5L3.5 9H12.5L8 2.5Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 9V13.5M4.5 13.5H11.5" stroke="currentColor" stroke-width="1.5"/>',

  // Bottom command & status bar + modals
  copilot:
    '<rect x="2" y="2.5" width="12" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M4.8 6L7.3 8L4.8 10M8.5 10H11.2" stroke="currentColor" stroke-width="1.5"/>',
  ortho:
    '<path d="M3 2.5V13H13.5" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M3 9.2H6.8V13" stroke="currentColor" stroke-width="1.3"/>',
  polar:
    '<path d="M3 13H13.5M3 13L11.8 4.2" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M7.8 13A4.8 4.8 0 0 0 6.4 9.6" stroke="currentColor" stroke-width="1.3"/>',
  osnap:
    '<rect x="4.5" y="4.5" width="7" height="7" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M8 1.8V4.5M8 11.5V14.2M1.8 8H4.5M11.5 8H14.2" stroke="currentColor" stroke-width="1.3"/>',
  grid:
    '<path d="M2.5 5.8H13.5M2.5 10.2H13.5M5.8 2.5V13.5M10.2 2.5V13.5" stroke="currentColor" stroke-width="1.3"/>',
  download:
    '<path d="M8 2.5V10.2M5 7.5L8 10.5L11 7.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2.5 10.8V13.5H13.5V10.8" stroke="currentColor" stroke-width="1.5"/>',
  rotate:
    '<path d="M12.5 8A4.8 4.8 0 1 1 10.5 4.1" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M10.8 2V4.8H8" stroke="currentColor" stroke-width="1.5"/>',
  copy:
    '<rect x="5" y="5" width="8.5" height="8.5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M11 5V2.5H2.5V11H5" stroke="currentColor" stroke-width="1.4"/>',
  trash:
    '<path d="M3 4.5H13M6 2.5H10M4.5 4.5V13.5H11.5V4.5M6.8 7V11.2M9.2 7V11.2" stroke="currentColor" stroke-width="1.4"/>',
  flip:
    '<path d="M8 2V14" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 2"/>' +
    '<path d="M6 4.2L2.5 8L6 11.8V4.2Z" stroke="currentColor" stroke-width="1.3"/>' +
    '<path d="M10 4.2L13.5 8L10 11.8V4.2Z" fill="currentColor"/>',
  door:
    '<path d="M3.5 13V3" stroke="currentColor" stroke-width="1.7"/>' +
    '<path d="M3.5 3C8.5 3 12.5 7 12.5 13" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 1.8"/>' +
    '<path d="M2 13H14" stroke="currentColor" stroke-width="1.4"/>',
  window:
    '<rect x="2" y="5" width="12" height="6" stroke="currentColor" stroke-width="1.4"/>' +
    '<line x1="2" y1="8" x2="14" y2="8" stroke="currentColor" stroke-width="1.2"/>',
  offset:
    '<line x1="2.5" y1="4.8" x2="13.5" y2="4.8" stroke="currentColor" stroke-width="1.6"/>' +
    '<line x1="2.5" y1="11.2" x2="13.5" y2="11.2" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 1.6"/>',
  alignLeft:
    '<path d="M2.5 2V14" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="5" y="4" width="8" height="3" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="5" y="9" width="5" height="3" stroke="currentColor" stroke-width="1.3"/>',
  alignCenter:
    '<path d="M8 2V14" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 1.5"/>' +
    '<rect x="3" y="4" width="10" height="3" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="5" y="9" width="6" height="3" stroke="currentColor" stroke-width="1.3"/>',
  alignRight:
    '<path d="M13.5 2V14" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="3" y="4" width="8" height="3" stroke="currentColor" stroke-width="1.3"/>' +
    '<rect x="6" y="9" width="5" height="3" stroke="currentColor" stroke-width="1.3"/>',
  distribute:
    '<path d="M2.5 2.5V13.5M13.5 2.5V13.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="6.3" y="4.5" width="3.4" height="7" fill="currentColor"/>',
  panelRight:
    '<rect x="2" y="2.5" width="12" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="10" y1="2.5" x2="10" y2="13.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M5.5 6.2L7.5 8L5.5 9.8" stroke="currentColor" stroke-width="1.3"/>',
  panelRightOpen:
    '<rect x="2" y="2.5" width="12" height="11" stroke="currentColor" stroke-width="1.5"/>' +
    '<line x1="10" y1="2.5" x2="10" y2="13.5" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M7.5 6.2L5.5 8L7.5 9.8" stroke="currentColor" stroke-width="1.3"/>',
  sectionBox:
    '<path d="M2.5 5.2L8 2.2L13.5 5.2V10.8L8 13.8L2.5 10.8V5.2Z" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M2 8H14" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 1.6"/>',
  ceiling:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.5"/>' +
    '<rect x="4.5" y="5.5" width="7" height="5" stroke="currentColor" stroke-width="1.2"/>' +
    '<circle cx="8" cy="8" r="1.2" fill="currentColor"/>',
  millwork:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2 7.5H14M6 7.5V13M10 7.5V13M8 3V7.5" stroke="currentColor" stroke-width="1.2"/>',
  pool:
    '<rect x="2" y="3" width="12" height="10" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M4 6.5C5.3 5.5 6.7 7.5 8 6.5C9.3 5.5 10.7 7.5 12 6.5" stroke="currentColor" stroke-width="1.2"/>' +
    '<path d="M4 9.8C5.3 8.8 6.7 10.8 8 9.8C9.3 8.8 10.7 10.8 12 9.8" stroke="currentColor" stroke-width="1.2"/>',
  history:
    '<path d="M3.2 8A4.8 4.8 0 1 0 4.8 4.4" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M2.2 3.2V5.6H4.6" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 5.2V8.2L10.2 9.5" stroke="currentColor" stroke-width="1.4"/>',
  zipPack:
    '<path d="M3 2H10L13 5V14H3V2Z" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M7.5 4.5H9M6.5 6.8H8M7.5 9.1H9M6.5 11.4H8" stroke="currentColor" stroke-width="1.3"/>',
}

export type IconName = keyof typeof GLYPHS

/** Render a crisp inline Swiss drafting SVG icon string (`aria-hidden="true"`). */
export function ico(name: IconName, size = 14, cls = ""): string {
  const inner = GLYPHS[name] ?? GLYPHS.info
  const classAttr = cls ? ` class="ortho-ico ${cls}"` : ` class="ortho-ico"`
  return `<svg${classAttr} width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${inner}</svg>`
}

/** Hydrate all static `<span data-ico="name" data-sz="14"></span>` placeholders inside `root`. */
export function hydrateIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-ico]").forEach(el => {
    const name = el.dataset.ico as IconName | undefined
    if (!name || !GLYPHS[name]) return
    const sz = Number(el.dataset.sz) || 14
    el.innerHTML = ico(name, sz)
  })
}

/** Map asset catalog category names to architectural drafting glyphs. */
export function categoryIcon(cat: string): IconName {
  switch (cat) {
    case "Kamar Tidur": return "catBed"
    case "Ruang Tamu": return "catLiving"
    case "Dapur": return "catKitchen"
    case "Kamar Mandi": return "catBath"
    case "Elektronik": return "catElec"
    case "Eksterior": return "catExterior"
    default: return "catAll"
  }
}
