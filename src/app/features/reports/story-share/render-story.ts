import { Report, Shop, monthLabel, scores } from '../../../core/model';

const font = '"DM Sans Variable", sans-serif';

async function loadPicture(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function mix(left: string, right: string, ratio: number) {
  const channels = [1, 3, 5].map((i) => {
    const a = parseInt(left.slice(i, i + 2), 16),
      b = parseInt(right.slice(i, i + 2), 16);
    return Math.round(a * (1 - ratio) + b * ratio);
  });
  return 'rgb(' + channels.join(',') + ')';
}

// Arte independente da tela. Nenhum contato ou recado é desenhado na imagem.
export async function renderStory(report: Report, shop: Shop, source: string): Promise<File> {
  const [photo, logo] = await Promise.all([
    loadPicture(source),
    shop.logo ? loadPicture(shop.logo).catch(() => null) : null,
    document.fonts.load('800 114px ' + font, report.pet),
    document.fonts.load('600 34px ' + font, 'Banho e tosa'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas indisponível');
  const c = ctx;
  c.imageSmoothingQuality = 'high';
  const [primary, secondary, accent] = shop.cores;
  const ink = mix(primary, '#1b1826', 0.63);
  const muted = mix(primary, '#302536', 0.47);
  const gold = '#ffc638';
  const ratings = scores(report);
  const day = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(report.inicio));

  function box(x: number, y: number, w: number, h: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function ellipse(x: number, y: number, w: number, h: number, angle: number, color: string) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  function words(
    value: string,
    x: number,
    y: number,
    max: number,
    size: number,
    weight: number,
    color: string,
    align: CanvasTextAlign = 'center',
  ) {
    let line = value.replace(/\s+/g, ' ').trim();
    const min = Math.max(25, Math.floor(size * 0.5));
    const set = () => {
      c.font = weight + ' ' + size + 'px ' + font;
    };
    set();
    while (c.measureText(line).width > max && size > min) {
      size -= 2;
      set();
    }
    if (c.measureText(line).width > max) {
      const letters = Array.from(line);
      while (letters.length && c.measureText(letters.join('') + '…').width > max) letters.pop();
      line = letters.join('') + '…';
    }
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(line, x, y);
  }
  function paw(x: number, y: number, scale: number, angle: number, color: string) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    for (const d of [-1, 1]) {
      ellipse(12 * d, -22, 9, 14, 0.19 * d, color);
      ellipse(31 * d, -6, 8, 12, 0.45 * d, color);
    }
    c.fillStyle = color;
    c.fill(
      new Path2D(
        'M0 -4 C14 -4 17 7 25 16 C34 31 20 38 9 34 Q0 30 -9 34 C-20 38 -34 31 -25 16 C-17 7 -14 -4 0 -4Z',
      ),
    );
    c.restore();
  }
  function sparkle(x: number, y: number, r: number, color: string) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.fillStyle = color;
    c.fill(new Path2D('M0 -1 Q.14 -.12 .77 0 Q.14 .12 0 1 Q-.14 .12 -.77 0 Q-.14 -.12 0 -1'));
    c.restore();
  }
  function shadow(strength: number) {
    c.shadowColor = strength ? '#34172726' : 'transparent';
    c.shadowOffsetY = strength / 3;
    c.shadowBlur = strength;
  }
  function star(x: number, y: number, r: number, filled: boolean) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        dist = i % 2 ? r * 0.53 : r;
      c.lineTo(x + Math.cos(a) * dist, y + Math.sin(a) * dist);
    }
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.fillStyle = filled ? gold : '#fffefa';
    c.strokeStyle = filled ? '#ec9b17' : '#c7c7c9';
    c.fill();
    c.stroke();
  }
  function medal(x: number, y: number) {
    c.save();
    c.translate(x, y);
    c.rotate(0.22);
    shadow(12);
    c.fillStyle = '#ed8b23';
    c.fill(new Path2D('M-70 22 L-78 151 L-42 126 L-14 151 L0 50 L24 154 L51 126 L88 145 L67 18Z'));
    shadow(0);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      ellipse(80 * Math.cos(a), 80 * Math.sin(a), 23, 23, 0, gold);
    }
    ellipse(0, 0, 88, 88, 0, gold);
    ellipse(0, 0, 78, 78, 0, '#db8a17');
    ellipse(0, 0, 74, 74, 0, '#fff1af');
    paw(0, 0, 1.38, -0.34, '#974c1b');
    c.restore();
  }

  const ground = c.createLinearGradient(0, 0, 830, 1920);
  ground.addColorStop(0, mix(secondary, '#fffaf0', 0.6));
  ground.addColorStop(0.52, mix(primary, '#fffdf9', 0.88));
  ground.addColorStop(1, mix(accent, '#fff8ec', 0.77));
  c.fillStyle = ground;
  c.fillRect(0, 0, 1080, 1920);
  c.fillStyle = mix(primary, '#fffdf8', 0.78);
  c.fill(new Path2D('M0 0 H530 C428 170 240 27 175 191 Q94 371 0 337Z'));
  c.fill(new Path2D('M1080 1920 H429 C477 1790 828 1871 868 1722 Q910 1593 1080 1555Z'));
  c.save();
  c.globalAlpha = 0.13;
  paw(95, 132, 1.75, -0.48, ink);
  paw(995, 1500, 1.52, 0.47, ink);
  paw(102, 1785, 2.25, -0.51, ink);
  c.restore();
  // Margens para os controles que os apps de Stories sobrepõem à imagem.
  c.translate(48.6, 81);
  c.scale(0.91, 0.91);
  sparkle(907, 248, 63, mix(accent, '#f18a28', 0.55));
  sparkle(967, 198, 26, muted);
  sparkle(115, 380, 42, muted);
  sparkle(70, 424, 22, '#e8a51d');
  box(336, 151, 408, 65, 33, ink);
  paw(389, 183, 0.48, -0.26, '#ffffff');
  words('BOLETIM DO PET', 571, 186, 287, 31, 800, '#ffffff');
  words(report.pet, 540, 309, 790, 126, 900, ink);
  words(report.mes ? monthLabel(report.mes) : report.servico, 540, 414, 845, 43, 650, muted);

  // O espaço das notas ausentes volta para a fotografia.
  const extra = (5 - ratings.length) * 41;
  const height = 631 + extra;
  const captionY = height + 74;
  c.save();
  c.translate(95, 516);
  c.rotate(-0.042);
  shadow(36);
  box(0, 0, 864, height + 126, 37, '#fffefa');
  shadow(0);
  c.save();
  c.beginPath();
  c.roundRect(23, 23, 818, height, 22);
  c.clip();
  const scale = Math.max(818 / photo.naturalWidth, height / photo.naturalHeight);
  const w = photo.naturalWidth * scale,
    h = photo.naturalHeight * scale;
  c.drawImage(photo, 23 + (818 - w) / 2, 23 + (height - h) * 0.4, w, h);
  c.restore();
  words(report.humor || (report.mes ? 'Boletim mensal' : day), 368, captionY, 604, 46, 800, muted);
  c.save();
  c.translate(444, 2);
  c.rotate(0.13);
  box(-131, -24, 262, 56, 3, '#ffdf86e8');
  c.beginPath();
  c.rect(-131, -24, 262, 56);
  c.clip();
  c.strokeStyle = '#ffedb7a6';
  c.lineWidth = 12;
  for (let i = -170; i < 160; i += 25) {
    c.beginPath();
    c.moveTo(i, 33);
    c.lineTo(i + 39, -27);
    c.stroke();
  }
  c.restore();
  c.restore();
  medal(927, 1144 + extra);
  sparkle(87, 1025, 38, '#fff');
  sparkle(55, 960, 18, muted);
  const top = 1314 + extra;
  box(117, top, 846, 326 - extra, 38, '#ffffffdc');
  const spacing = (270 - extra) / ratings.length;
  ratings.forEach((item, i) => {
    const y = top + 28 + spacing * (i + 0.5);
    words(item.nome, 174, y + 2, 395, 35, 650, ink, 'left');
    for (let k = 0; k < 5; k++) star(638 + k * 61, y, Math.min(22, spacing * 0.42), k < item.nota!);
  });
  c.font = '850 48px ' + font;
  const brandWidth = Math.min(c.measureText(shop.nome).width, 755);
  const iconX = 540 - brandWidth / 2 - 19;
  if (logo) {
    const ratio = Math.min(84 / logo.naturalWidth, 80 / logo.naturalHeight);
    const w = logo.naturalWidth * ratio,
      h = logo.naturalHeight * ratio;
    c.drawImage(logo, iconX - w / 2, 1718 - h / 2, w, h);
  } else {
    paw(iconX, 1718, 0.7, -0.22, muted);
  }
  words(shop.nome, 592, 1720, 755, 48, 850, ink);
  words('por PetFeito', 540, 1786, 590, 30, 650, muted);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Falha ao criar imagem'))), 'image/png'),
  );
  const slug = report.pet
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 45);
  return new File([blob], 'boletim-' + (slug || 'pet') + '.png', { type: blob.type });
}
