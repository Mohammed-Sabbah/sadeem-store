// Aliases affect the preview only. Variant selection and image lookup use the original value.
const palette = [
  // Whites, neutrals and metals
  ['#FAF7F2', 'أبيض', 'أبيض عاجي', 'white'],
  ['#F8F9FA', 'أبيض لؤلؤي', 'لؤلؤي', 'pearl white'],
  ['#FFFFFF', 'أبيض ناصع', 'pure white'],
  ['#FFFFF0', 'عاجي', 'ivory'],
  ['#F4EFEB', 'أوف وايت', 'أوفوايت', 'off white', 'offwhite'],
  ['#D9CEBC', 'بيج', 'بيج الفخار العاجي', 'beige'],
  ['#EFE4D2', 'بيج فاتح', 'light beige'],
  ['#B6A28A', 'بيج غامق', 'بيج داكن', 'dark beige'],
  ['#FFFDD0', 'كريمي', 'كريم', 'cream'],
  ['#FDFBF7', 'سكري', 'سكرى'],
  ['#E8D8BC', 'شامبين', 'شامبانيا', 'champagne'],
  ['#C2B280', 'رملي', 'sand', 'sand beige'],
  ['#CCB59B', 'نود', 'nude'],
  ['#BC987E', 'كشمير', 'كاشمير', 'cashmere'],
  ['#17172A', 'أسود', 'أسود مطفي', 'black', 'matte black', 'أسود فاحم', 'jet black'],
  ['#2B2420', 'أسود منجنيزي فاخر'],
  ['#333333', 'فحمي', 'رمادي فحمي', 'charcoal', 'charcoal gray'],
  ['#383E42', 'أنثراسيت', 'anthracite'],
  ['#41424C', 'جرافيت', 'غرافيت', 'graphite'],
  ['#6B6D80', 'رمادي', 'رمادى', 'gray', 'grey'],
  ['#D1D5DB', 'رمادي فاتح', 'light gray', 'light grey'],
  ['#4B5563', 'رمادي غامق', 'رمادي داكن', 'dark gray', 'dark grey'],
  ['#6B7280', 'رصاصي', 'رصاصى', 'slate gray'],
  ['#C0C0C0', 'فضي', 'فضى', 'سيلفر', 'silver'],
  ['#E5E4E2', 'بلاتيني', 'platinum'],
  ['#B08D57', 'ذهبي', 'ذهبى', 'جولد', 'gold', 'golden'],
  ['#B76E79', 'ذهبي وردي', 'روز جولد', 'روز غولد', 'rose gold'],
  ['#CD7F32', 'برونزي', 'bronze'],
  ['#B87333', 'نحاسي', 'copper'],

  // Browns and warm earth tones
  ['#A85A3C', 'صلصال', 'طيني', 'تراب الصلصال الدافئ', 'clay'],
  ['#C65D3B', 'قرميدي', 'طوبي', 'تيراكوتا', 'terracotta'],
  ['#6E473B', 'بني', 'بنى', 'brown'],
  ['#AB7852', 'بني فاتح', 'light brown'],
  ['#422C22', 'بني غامق', 'بني داكن', 'dark brown'],
  ['#3E2723', 'بني محروق', 'espresso', 'إسبريسو'],
  ['#4E3629', 'شوكولاتة', 'شوكولا', 'شوكولاته', 'chocolate'],
  ['#B8621B', 'عسلي', 'honey'],
  ['#C19A6B', 'جملي', 'جملى', 'camel'],
  ['#A65E2E', 'هافان', 'هافانا', 'havana', 'havana brown'],
  ['#A67B5B', 'كافيه', 'كافي', 'cafe', 'café'],
  ['#6F4E37', 'قهوي', 'بني قهوة', 'coffee'],
  ['#967259', 'موكا', 'mocha'],
  ['#604439', 'موكا غامق', 'dark mocha'],
  ['#C68E47', 'كراميل', 'caramel'],
  ['#954535', 'كستنائي', 'chestnut'],
  ['#8B5A2B', 'بندقي', 'hazelnut'],
  ['#8B8589', 'تاوب', 'تاوب رمادي', 'taupe'],
  ['#D2B48C', 'تان', 'tan'],

  // Greens
  ['#107A50', 'أخضر', 'green'],
  ['#5E6B4A', 'زيتي', 'زيتوني', 'أخضر زيتي', 'أخضر زيتي ملكي', 'olive', 'olive green'],
  ['#414C29', 'زيتي غامق', 'dark olive'],
  ['#A4AC75', 'زيتي فاتح', 'light olive'],
  ['#78866B', 'كاكي', 'كاكى', 'khaki'],
  ['#4B5320', 'عسكري', 'أخضر عسكري', 'جيشي', 'army green'],
  ['#2D5A42', 'أخضر صنوبري', 'pine green'],
  ['#14532D', 'أخضر غامق', 'أخضر داكن', 'dark green'],
  ['#228B22', 'أخضر غابة', 'forest green'],
  ['#10B981', 'أخضر زمردي', 'زمردي', 'emerald', 'emerald green'],
  ['#86EFAC', 'أخضر فاتح', 'light green'],
  ['#A3E635', 'فستقي', 'فسدقي', 'pistachio'],
  ['#6EE7B7', 'مينت', 'منت جرين', 'mint green'],
  ['#98FF98', 'نعناعي', 'أخضر نعناعي', 'mint'],
  ['#B2AC88', 'مريمي', 'أخضر مريمي', 'sage', 'sage green'],
  ['#8DB600', 'تفاحي', 'أخضر تفاحي', 'apple green'],
  ['#BFFF00', 'أخضر ليموني', 'lime', 'lime green'],
  ['#39FF14', 'أخضر فسفوري', 'أخضر نيون', 'neon green'],
  ['#008080', 'بترولي مخضر', 'teal'],
  ['#2E8B57', 'أخضر بحري', 'sea green'],
  ['#00A86B', 'أخضر يشم', 'jade'],

  // Blues
  ['#2563EB', 'أزرق', 'blue'],
  ['#1D4ED8', 'أزرق ملكي', 'ملكي', 'royal blue'],
  ['#0B1120', 'كحلي', 'كحلى', 'أزرق كحلي', 'navy', 'navy blue'],
  ['#050B18', 'كحلي داكن', 'كحلي غامق', 'dark navy', 'dark navy blue'],
  ['#1E293B', 'أزرق داكن', 'أزرق غامق', 'dark blue'],
  ['#38BDF8', 'سماوي', 'أزرق سماوي', 'sky blue'],
  ['#ADD8E6', 'أزرق فاتح', 'لبني', 'لبنى', 'light blue'],
  ['#B9D9EB', 'بيبي بلو', 'أزرق طفل', 'baby blue'],
  ['#312E81', 'نيلي', 'نيلى', 'indigo'],
  ['#06B6D4', 'فيروزي', 'فيروزى', 'فيروز'],
  ['#40E0D0', 'تركواز', 'تركوازي', 'turquoise'],
  ['#2DD4BF', 'تيفاني', 'تيفاني بلو', 'tiffany blue'],
  ['#00FFFF', 'أكوا', 'سيان', 'aqua', 'cyan'],
  ['#7FFFD4', 'أكوامارين', 'aquamarine'],
  ['#005F6A', 'بترولي', 'بترولى', 'أزرق بترولي', 'petrol', 'petrol blue'],
  ['#0047AB', 'كوبالت', 'أزرق كوبالت', 'cobalt blue'],
  ['#4682B4', 'أزرق فولاذي', 'steel blue'],
  ['#1560BD', 'جينز', 'جينز أزرق', 'دنيم', 'denim', 'denim blue'],
  ['#007FFF', 'أزرق لازوردي', 'azure'],
  ['#0F52BA', 'أزرق ياقوتي', 'sapphire blue'],

  // Reds, pinks and purples
  ['#C63855', 'أحمر', 'red'],
  ['#B91C1C', 'أحمر قاني', 'crimson'],
  ['#7C1E2D', 'ياقوتي', 'ruby'],
  ['#800020', 'عنابي', 'burgundy'],
  ['#722F37', 'خمري', 'نبيتي', 'نبيذي', 'wine', 'wine red'],
  ['#800000', 'ماروني', 'مارون', 'maroon'],
  ['#8B0000', 'أحمر داكن', 'أحمر غامق', 'dark red'],
  ['#FF6666', 'أحمر فاتح', 'light red'],
  ['#DE3163', 'كرزي', 'أحمر كرزي', 'cherry red'],
  ['#B22222', 'أحمر طوبي', 'brick red'],
  ['#FF7F50', 'مرجاني', 'كورال', 'coral'],
  ['#FA8072', 'سلموني', 'سالمون', 'salmon'],
  ['#F472B6', 'وردي', 'وردى', 'pink'],
  ['#EC4899', 'زهري', 'زهرى', 'rose'],
  ['#FFB6C1', 'وردي فاتح', 'زهري فاتح', 'light pink'],
  ['#F4C2C2', 'بيبي بينك', 'وردي طفولي', 'baby pink'],
  ['#DB2777', 'وردي غامق', 'زهري غامق', 'dark pink'],
  ['#C08081', 'وردي غباري', 'روز غامق', 'dusty rose'],
  ['#F7CAC9', 'روز', 'وردي باهت', 'blush'],
  ['#FF1493', 'فوشي', 'فوشيا', 'فوشيا غامق', 'fuchsia', 'hot pink'],
  ['#FF00FF', 'ماجنتا', 'ماجينتا', 'magenta'],
  ['#7253E8', 'بنفسجي', 'purple', 'violet'],
  ['#4C1D95', 'بنفسجي غامق', 'بنفسجي داكن', 'dark purple'],
  ['#D8B4FE', 'بنفسجي فاتح', 'light purple'],
  ['#C084FC', 'ليلكي', 'ليلكى', 'lilac'],
  ['#E9D5FF', 'لافندر', 'خزامي', 'lavender'],
  ['#C8A2C8', 'موف', 'mauve'],
  ['#824C71', 'موف غامق', 'dark mauve'],
  ['#614051', 'باذنجاني', 'باذنجانى', 'eggplant'],
  ['#8E4585', 'برقوقي', 'plum'],
  ['#9966CC', 'جمشت', 'amethyst'],

  // Yellows and oranges
  ['#FFD700', 'أصفر', 'yellow'],
  ['#FFF9A6', 'أصفر فاتح', 'light yellow'],
  ['#FFF44F', 'ليموني', 'أصفر ليموني', 'lemon', 'lemon yellow'],
  ['#D99B26', 'خردلي', 'أصفر خردلي', 'mustard', 'mustard yellow'],
  ['#FFBF00', 'كهرماني', 'amber'],
  ['#FFDB58', 'أصفر ذهبي', 'golden yellow'],
  ['#E6FF00', 'أصفر فسفوري', 'أصفر نيون', 'neon yellow'],
  ['#EA580C', 'برتقالي', 'برتقالى', 'orange'],
  ['#FF8C00', 'برتقالي شمسي', 'solar orange'],
  ['#FB923C', 'مشمشي', 'apricot'],
  ['#FFDAB9', 'خوخي', 'خوخى', 'peach'],
  ['#FFB347', 'برتقالي فاتح', 'light orange'],
  ['#CC5500', 'برتقالي محروق', 'برتقالي غامق', 'burnt orange'],
  ['#F28500', 'يوسفي', 'tangerine'],
] as const;

export type ColorSwatch =
  | { kind: 'solid'; color: string }
  | { kind: 'transparent' | 'multicolor' | 'unknown' };

function normalizeLabel(value: string) {
  return value.normalize('NFC').toLowerCase()
    .replace(/[\u0640\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[\s_-]+/g, ' ').trim();
}

const swatches = new Map<string, ColorSwatch>();
for (const [color, ...names] of palette) {
  for (const name of names) swatches.set(normalizeLabel(name), { kind: 'solid', color });
}
for (const name of ['شفاف', 'شفافة', 'transparent', 'clear']) {
  swatches.set(normalizeLabel(name), { kind: 'transparent' });
}
for (const name of ['متعدد الألوان', 'متعدد', 'ملون', 'ألوان متعددة', 'multicolor', 'multi color', 'multicolour', 'multi colour', 'rainbow']) {
  swatches.set(normalizeLabel(name), { kind: 'multicolor' });
}

const channel = String.raw`(?:\d+(?:\.\d+)?|\.\d+)%?`;
const rgb = new RegExp(
  `^rgba?\\(\\s*${channel}(?:\\s*,\\s*${channel}){2}(?:\\s*,\\s*${channel})?\\s*\\)$`, 'i',
);
const modernRgb = new RegExp(
  `^rgba?\\(\\s*${channel}(?:\\s+${channel}){2}(?:\\s*/\\s*${channel})?\\s*\\)$`, 'i',
);

export function resolveColorSwatch(value: string): ColorSwatch {
  const raw = value.trim();
  // Preserve existing hex and RGB inputs without accepting arbitrary CSS.
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(raw) ||
      rgb.test(raw) || modernRgb.test(raw)) {
    return { kind: 'solid', color: raw };
  }
  return swatches.get(normalizeLabel(raw)) ?? { kind: 'unknown' };
}
