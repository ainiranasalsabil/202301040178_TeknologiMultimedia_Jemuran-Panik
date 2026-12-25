// JEMURAN PANIK — angkat jemuran kering, lindungi dari hujan, usir kucing
const W = 360, H = 640, KEY = 'jemuran_panik_v1';
const INK = '#22304A', KUNING = '#FFC93C', MERAH = '#E4572E', KERTAS = '#FFFDF5';
const WARNA = ['#E4572E', '#2E86AB', '#8E5BB5', '#F29E4C', '#3BA57A', '#E86A92'];

let mode = 'menu';            // menu | cara | main | jeda | kalah | error
let sc = 1, ox = 0, oy = 0;   // skala & posisi agar pas di semua layar HP
let data = { nama: '', suara: true, top: [] };
let tombol = [], teks = [], g = null, input, pesanError = '', yakinKeluar = false, ac = null;

// ---------- PENYIMPANAN (aman kalau data rusak / storage diblokir) ----------
function muat() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (!d) return;
    if (typeof d.nama === 'string') data.nama = d.nama.slice(0, 12);
    data.suara = d.suara !== false;
    if (Array.isArray(d.top))
      data.top = d.top.filter(s => s && typeof s.n === 'string' && Number.isFinite(s.s)).slice(0, 5);
  } catch (e) { console.warn('Data lama tidak terbaca', e); }
}
function simpan() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch (e) { console.warn('Gagal menyimpan', e); }
}
// ---------- VALIDASI ----------
function cekNama(v) {
  const n = String(v || '').replace(/\s+/g, ' ').trim();
  if (!n) return { err: 'Isi namamu dulu ya.' };
  if (n.length < 2 || n.length > 12) return { err: 'Nama harus 2 sampai 12 karakter.' };
  if (!/^[A-Za-z0-9 ]+$/.test(n)) return { err: 'Pakai huruf, angka, dan spasi saja.' };
  return { nama: n };
}
// ---------- SUARA ----------
function bunyi(f, dur = 0.12, tipe = 'triangle') {
  if (!data.suara) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
    o.type = tipe; o.frequency.value = f;
    v.gain.setValueAtTime(0.12, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* game tetap jalan tanpa suara */ }
}

// ---------- LOGIKA GAME ----------
function bajuBaru(i) {
  return { x: 65 + (i % 3) * 115, y: i < 3 ? 235 : 390, jenis: floor(random(3)),
    warna: random(WARNA), kering: random(0, 30), basah: 0, laju: random(7, 12), tunggu: 0 };
}
function mulai() {
  g = { skor: 0, nyawa: 3, level: 1, waktu: 0, combo: 1, cuaca: 'cerah', sisa: 8,
    terpal: false, energi: 100, kucing: null, jedaKucing: 9,
    baju: [0, 1, 2, 3, 4, 5].map(bajuBaru) };
  teks = []; mode = 'main';
}
function info(t, x, y, w = KUNING) { teks.push({ t, x, y, w, umur: 1 }); }

function kurangiNyawa(alasan, x, y) {
  g.nyawa--; g.combo = 1;
  info(alasan, x, y, MERAH); bunyi(140, 0.35, 'sawtooth');
  if (g.nyawa <= 0) {
    mode = 'kalah';
    data.top.push({ n: data.nama, s: g.skor });
    data.top.sort((a, b) => b.s - a.s);
    data.top = data.top.slice(0, 5);
    simpan();
  }
}

function update(dt) {
  g.waktu += dt;
  const lv = 1 + floor(g.waktu / 25);
  if (lv > g.level) { g.level = lv; info('Level ' + lv, 180, 140); bunyi(880, 0.3); }

  g.sisa -= dt;
  if (g.sisa <= 0) {
    if (g.cuaca === 'cerah') { g.cuaca = 'mendung'; g.sisa = max(1.2, 2.6 - g.level * 0.2); bunyi(220, 0.4); }
    else if (g.cuaca === 'mendung') { g.cuaca = 'hujan'; g.sisa = random(4, 6); }
    else { g.cuaca = 'cerah'; g.sisa = max(4, random(8, 11) - g.level * 0.5); }
  }

  g.energi = constrain(g.energi + (g.terpal ? -15 : 9) * dt, 0, 100);
  if (g.energi <= 0 && g.terpal) { g.terpal = false; info('Terpal lepas!', 180, 540, MERAH); }

  for (let i = 0; i < 6; i++) {
    const b = g.baju[i];
    if (b.tunggu > 0) { b.tunggu -= dt; if (b.tunggu <= 0) g.baju[i] = bajuBaru(i); continue; }
    if (g.cuaca === 'hujan' && !g.terpal) {
      b.basah += (22 + g.level * 3) * dt;
      b.kering = max(0, b.kering - 20 * dt);
    } else {
      b.basah = max(0, b.basah - 10 * dt);
      if (!g.terpal) b.kering = min(100, b.kering + b.laju * (g.cuaca === 'cerah' ? 1 : 0.4) * dt);
    }
    if (b.basah >= 100) {
      b.tunggu = 2; kurangiNyawa('Basah kuyup!', b.x, b.y);
      if (mode !== 'main') return;
    }
  }

  const k = g.kucing;
  if (!k) {
    g.jedaKucing -= dt;
    const ada = [0, 1, 2, 3, 4, 5].filter(i => g.baju[i].tunggu <= 0);
    if (g.jedaKucing <= 0 && ada.length && g.cuaca !== 'hujan') {
      const i = random(ada), kiri = random() < 0.5;
      g.kucing = { i, x: kiri ? -30 : W + 30, y: g.baju[i].y + 75 };
      bunyi(700, 0.2, 'sine');
    }
  } else {
    const b = g.baju[k.i];
    if (b.tunggu > 0) { g.kucing = null; g.jedaKucing = 4; return; }
    k.x += Math.sign(b.x - k.x) * (45 + g.level * 9) * dt;
    if (abs(b.x - k.x) < 6) {
      b.tunggu = 2; g.kucing = null; g.jedaKucing = 7;
      kurangiNyawa('Dicuri kucing!', b.x, b.y);
    }
  }
}

function ketuk(x, y) {
  for (const t of tombol)
    if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) { bunyi(520, 0.08); t.aksi(); return; }
  if (mode !== 'main') return;
  const k = g.kucing;
  if (k && dist(x, y, k.x, k.y) < 40) {
    g.kucing = null; g.jedaKucing = max(4, 10 - g.level);
    g.skor += 5; info('Hus! +5', k.x, k.y); bunyi(950, 0.15, 'square'); return;
  }
  for (const b of g.baju) {
    if (b.tunggu > 0 || abs(x - b.x) > 48 || y < b.y - 5 || y > b.y + 95) continue;
    if (b.kering >= 100) {
      const poin = 10 * min(g.combo, 5);
      g.skor += poin; g.combo++; b.tunggu = 1.5;
      info('+' + poin, b.x, b.y); bunyi(500 + min(g.combo, 8) * 80);
    } else { g.combo = 1; info('Masih basah', b.x, b.y, KERTAS); bunyi(200); }
    return;
  }
}

// ---------- TAMPILAN ----------
function tulis(t, x, y, s = 16, w = INK, tebal = true) {
  noStroke(); fill(w); textAlign(CENTER, CENTER); textSize(s);
  textStyle(tebal ? BOLD : NORMAL); text(t, x, y);
}
function btn(label, x, y, w, h, aksi, warna = KUNING) {
  noStroke(); fill(INK); rect(x, y + 4, w, h, 12);
  stroke(INK); strokeWeight(3); fill(warna); rect(x, y, w, h, 12);
  tulis(label, x + w / 2, y + h / 2, 16);
  tombol.push({ x, y, w, h, aksi });
}
function latar() {
  const c = g && mode !== 'menu' ? g.cuaca : 'cerah';
  noStroke(); fill(c === 'cerah' ? '#9ADBEA' : c === 'mendung' ? '#8A9BB0' : '#4B5A78'); rect(0, 0, W, H);
  if (c === 'cerah') { fill(KUNING); circle(305, 112, 52); }
  fill(c === 'cerah' ? 255 : 110);
  for (const [x, y] of [[65, 115], [225, 150]]) {
    ellipse(x, y, 90, 34); ellipse(x - 12, y - 13, 45, 34); ellipse(x + 18, y - 9, 40, 28);
  }
  fill('#C8553D'); triangle(-10, 520, 70, 455, 150, 520); triangle(200, 520, 300, 445, 400, 520);
  fill('#F6E7C1'); rect(5, 515, 130, 40); rect(225, 515, 135, 40);
  fill('#5B8C3E'); rect(0, 550, W, 90);
  if (c === 'hujan') {
    stroke(210, 235, 255, 170); strokeWeight(2);
    for (let i = 0; i < 50; i++) {
      const x = (i * 73) % W, y = (i * 137 + millis() * 0.6) % H;
      line(x, y, x - 4, y + 13);
    }
  }
}
function gambarBaju(b) {
  push(); translate(b.x, b.y);
  stroke(INK); strokeWeight(3); fill(b.warna);
  if (b.jenis === 0) { // kaos
    beginShape();
    for (const [x, y] of [[-20, 4], [20, 4], [42, 22], [32, 36], [22, 29], [22, 68], [-22, 68], [-22, 29], [-32, 36], [-42, 22]]) vertex(x, y);
    endShape(CLOSE);
  } else if (b.jenis === 1) { // celana
    beginShape();
    for (const [x, y] of [[-24, 4], [24, 4], [29, 70], [7, 70], [0, 30], [-7, 70], [-29, 70]]) vertex(x, y);
    endShape(CLOSE);
  } else { // sarung
    rect(-30, 4, 60, 66, 4); strokeWeight(2); stroke(KERTAS);
    for (let i = -15; i <= 15; i += 15) line(i, 7, i, 67);
    line(-27, 25, 27, 25); line(-27, 49, 27, 49);
  }
  stroke(INK); strokeWeight(2); fill(KUNING); rect(-19, -5, 7, 15, 2); rect(12, -5, 7, 15, 2);
  // bar: biru-hijau = kering, biru tua = basah
  fill(KERTAS); rect(-30, 76, 60, 9, 4); noStroke();
  fill(b.kering >= 100 ? '#2FBF71' : '#F29E4C'); rect(-28, 78, 56 * b.kering / 100, 5);
  if (b.basah > 0) { fill('#1D5DEC'); rect(-28, 87, 56 * min(b.basah, 100) / 100, 5); }
  if (b.kering >= 100) tulis('ANGKAT!', 0, 45 + sin(millis() / 150) * 3, 13, KERTAS);
  pop();
}
function gambarKucing(k) {
  push(); translate(k.x, k.y);
  if (g.baju[k.i].x < k.x) scale(-1, 1);
  stroke(INK); strokeWeight(3); noFill(); arc(-24, -2, 24, 34, HALF_PI, PI * 1.5);
  fill('#F29E4C'); ellipse(-5, 6, 44, 28);
  triangle(7, -15, 10, -30, 18, -18); triangle(20, -18, 29, -30, 30, -13);
  circle(18, -8, 28);
  fill(INK); noStroke(); circle(13, -10, 4); circle(24, -10, 4);
  pop();
}
function papan(judul) {
  noStroke(); fill(20, 30, 50, 120); rect(0, 0, W, H);
  stroke(INK); strokeWeight(4); fill(KERTAS); rect(30, 100, 300, 450, 20);
  tulis(judul, 180, 142, 28);
}
function gambarMain() {
  stroke(INK); strokeWeight(3);
  line(8, 235, 352, 235); line(8, 390, 352, 390);
  for (const b of g.baju) if (b.tunggu <= 0) gambarBaju(b);
  if (g.kucing) gambarKucing(g.kucing);
  if (g.terpal) {
    noStroke(); fill(46, 134, 171, 110); rect(8, 200, 344, 145, 10); rect(8, 355, 344, 140, 10);
  }
  stroke(INK); strokeWeight(3); fill(KERTAS); rect(10, 10, 340, 62, 14);
  tulis('Skor ' + g.skor, 66, 29, 17);
  tulis('❤️'.repeat(max(0, g.nyawa)), 180, 29, 15);
  tulis('Level ' + g.level + '  |  Combo x' + min(g.combo, 5), 135, 55, 13);
  const c = { cerah: 'Cerah', mendung: 'Mau hujan!', hujan: 'HUJAN!' }[g.cuaca];
  tulis(c, 180, 92, 20, g.cuaca === 'cerah' ? INK : KERTAS);
  if (mode !== 'main') return;
  btn('II', 298, 19, 40, 40, () => { mode = 'jeda'; yakinKeluar = false; });
  btn(g.terpal ? 'Buka terpal' : 'Pasang terpal', 80, 566, 200, 42, () => {
    if (!g.terpal && g.energi < 15) return info('Terpal belum siap', 180, 540, KERTAS);
    g.terpal = !g.terpal;
  }, g.terpal ? '#9ADBEA' : KUNING);
  noStroke(); fill(INK); rect(80, 620, 200, 8, 4); fill(KERTAS); rect(80, 620, g.energi * 2, 8, 4);
}
function layar() {
  if (mode === 'menu') {
    papan('Jemuran Panik');
    tulis('Siapa yang jaga jemuran?', 180, 195, 15);
    tulis(pesanError, 180, 280, 13, MERAH);
    btn('Mulai', 70, 300, 220, 46, () => {
      const h = cekNama(input.value());
      if (h.err) { pesanError = h.err; return; }
      data.nama = h.nama; pesanError = ''; input.elt.blur(); simpan(); mulai();
    });
    btn('Cara main', 70, 362, 220, 40, () => mode = 'cara', KERTAS);
    btn(data.suara ? 'Suara: nyala' : 'Suara: mati', 70, 416, 220, 40, () => { data.suara = !data.suara; simpan(); }, KERTAS);
    const t = data.top[0];
    tulis(t ? 'Rekor: ' + t.n + ' (' + t.s + ')' : 'Belum ada rekor', 180, 505, 15);
  } else if (mode === 'cara') {
    papan('Cara main');
    ['Ketuk jemuran yang sudah kering.', 'Angkat beruntun supaya combo naik.', 'Saat hujan, pasang terpal.',
      'Terpal menghentikan pengeringan', 'dan energinya bisa habis.', 'Ketuk kucing sebelum mencuri.',
      'Kamu punya 3 nyawa.'].forEach((s, i) => tulis(s, 180, 205 + i * 34, 15, INK, false));
    btn('Kembali', 70, 470, 220, 46, () => mode = 'menu');
  } else if (mode === 'jeda') {
    papan('Jeda');
    btn('Lanjut', 70, 220, 220, 46, () => mode = 'main');
    btn('Ulangi', 70, 290, 220, 46, mulai, KERTAS);
    btn(yakinKeluar ? 'Yakin? Ketuk lagi' : 'Ke menu', 70, 360, 220, 46,
      () => { if (yakinKeluar) mode = 'menu'; else yakinKeluar = true; }, KERTAS);
  } else if (mode === 'kalah') {
    papan('Yah, gagal!');
    tulis('Skor ' + data.nama + ': ' + g.skor, 180, 185, 17);
    data.top.forEach((s, i) => tulis((i + 1) + '. ' + s.n + '  -  ' + s.s, 180, 230 + i * 30, 15, INK, false));
    btn('Main lagi', 70, 405, 220, 46, mulai);
    btn('Ke menu', 70, 472, 220, 42, () => mode = 'menu', KERTAS);
  }
}

// ---------- P5 ----------
function ukur() {
  sc = min(windowWidth / W, windowHeight / H);
  ox = (windowWidth - W * sc) / 2; oy = (windowHeight - H * sc) / 2;
}
function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  muat(); ukur();
  input = createInput(data.nama);
  input.attribute('maxlength', '12');
  input.attribute('placeholder', 'Namamu');
  input.style('box-sizing', 'border-box');
  input.style('text-align', 'center');
  input.style('border', '3px solid ' + INK);
  input.style('border-radius', '10px');
  // satu pointer event untuk sentuhan & mouse (tidak dobel klik di HP)
  cnv.elt.addEventListener('pointerdown', e => {
    e.preventDefault();
    const r = cnv.elt.getBoundingClientRect();
    try { ketuk((e.clientX - r.left - ox) / sc, (e.clientY - r.top - oy) / sc); }
    catch (err) { console.error(err); mode = 'error'; }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'main') mode = 'jeda';
  });
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); ukur(); }

function draw() {
  background(INK);
  tombol = [];
  push(); translate(ox, oy); scale(sc);
  try {
    if (mode === 'error') {
      papan('Ada gangguan');
      btn('Kembali ke menu', 70, 300, 220, 46, () => { g = null; mode = 'menu'; });
    } else {
      const dt = min(deltaTime, 50) / 1000;
      if (mode === 'main') update(dt);
      latar();
      if (g && ['main', 'jeda', 'kalah'].includes(mode)) gambarMain();
      layar();
      teks = teks.filter(t => (t.umur -= dt) > 0);
      for (const t of teks) tulis(t.t, t.x, t.y - (1 - t.umur) * 30, 18, t.w);
    }
  } catch (err) { console.error(err); mode = 'error'; }
  pop();
  if (mode === 'menu') {
    input.show();
    input.position(ox + 70 * sc, oy + 218 * sc);
    input.size(220 * sc, 42 * sc);
    input.style('font-size', 18 * sc + 'px');
  } else input.hide();
}
