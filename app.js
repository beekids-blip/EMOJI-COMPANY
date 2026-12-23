/* ============================================================
   app.js ─ 〈我的情緒百變怪〉網站「渲染邏輯」
   負責：分頁切換、讀取作品資料、排序與分週、把作品畫到畫面上、放大檢視
   不含文字內容（在 index.html）、不含樣式（在 style.css）

   資料來源（SITE 來自 content.js）：
     SITE.deadline / formUrl / qrImage ─ 固定設定
     SITE.apiUrl ─ 有填就從 Google 試算表（Apps Script）讀作品與得獎名單
     SITE.works / winners ─ 備用資料，試算表讀取失敗時才使用

   每件作品（work）長這樣：
     { no:'0049', date:'2026-11-29', image:'網址', title:'百變怪名字',
       reason:'原因', featured:true/false }

   目錄
     1. 小工具
     2. 分頁切換
     3. 作品編號
     4. 作品卡片 HTML
     5. 作品排序
     6. 作品畫廊（含按週分組）
     7. 把資料畫到畫面上 renderWorks()
     8. 作品放大檢視 Lightbox
     9. 啟動（網頁載入後依序執行）
   ============================================================ */


/* ============================================================
   1. 小工具
   ============================================================ */

// 用 id 找元素：$('allworks')
const $ = id => document.getElementById(id);

// 把文字裡的 & < > " 轉成安全字元，避免作品文字被當成 HTML 執行
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));


/* ============================================================
   2. 分頁切換
   index.html 裡每一頁都是 <div class="view">，一次只顯示一個（加上 .on）
   v ＝ 'home' | 'submit' | 'gallery' | 'signup'
   ============================================================ */
function go(v) {
  // 只有 id 等於 v 的那一頁加上 .on（顯示），其他頁拿掉（隱藏）
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === v));
  // 導覽列對應的按鈕變成金色「目前頁面」
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  scrollTo(0, 0);   // 回到頁面最上方
}


/* ============================================================
   3. 作品編號
   noText：卡片上「顯示」的編號文字（例如 '0049'）
           優先用資料裡的 no；沒有的話，備用作品會從檔名 images/0002.jpg 取 0002
   noOf  ：排序「用」的數字（'0049' → 49）；抓不到編號的排最後（1e9）
   ============================================================ */
const noText = w => {
  const s = String(w.no || '').trim();
  if (s) return s;
  const m = String(w.image || '').match(/images\/(\d+)/);
  return m ? m[1] : '';
};

const noOf = w => {
  const s = String(w.no || '');
  if (/^\d+$/.test(s)) return +s;
  const m = String(w.image || '').match(/images\/(\d+)/);
  return m ? +m[1] : 1e9;
};


/* ============================================================
   4. 作品卡片 HTML
   把一串作品 list 變成一個「卡片格線」的 HTML 字串。
   list 是空的時候，改顯示 empty 這段提示文字。
   每張卡片＝ 裁切框(圖片) ＋ 右上角編號 ＋「牠是／因為」文字
   裁切的實際效果由 style.css 的 .crop 負責
   ============================================================ */
function workHTML(list, empty, wrapGrid = true) {
  if (!list.length) return `<div class="empty">${empty}</div>`;
  const cards = list.map(w => `
    <div class="work">
      <span class="crop"><img loading="lazy" referrerpolicy="no-referrer" draggable="false" src="${esc(w.image)}" alt="${esc(w.title || '')}"></span>
      ${noText(w) ? '<span class="w-no">' + esc(noText(w)) + '</span>' : ''}
      <div>
        ${w.title ? '<div class="w-title"><span class="w-pre">牠是</span><b>' + esc(w.title) + '</b></div>' : ''}
        ${w.reason ? '<div class="w-why"><span class="w-pre">因為</span>' + esc(w.reason) + '</div>' : ''}
      </div>
    </div>
  `).join('');
  return wrapGrid ? `<div class="works">${cards}</div>` : cards;
}


/* ============================================================
   5. 作品排序
   預設：編號 小→大。下拉選單可改成：
     編號 小→大 / 大→小　　上傳日期 近→遠 / 遠→近
   ============================================================ */

let sortKey = 'date';                     // 目前依什麼排：'no'（編號）或 'date'（上傳日期）let ready = false;                        // 資料是否已載入完成（還沒好之前，切換排序不重畫）
const sortDir = { no: 'asc', date: 'desc' };   // 各自的方向：編號 asc＝小→大；日期 desc＝近→遠
const DAY = 864e5;                        // 一天有幾毫秒

// 取得作品的收件日期（毫秒）；API 給 'yyyy-MM-dd'，沒有日期回傳 null
const dateOf = w => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(w.date || '');
  return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : null;
};

// 某一天所屬那一週的「週一 00:00」（週一為一週的開始）
const weekStart = t => {
  const d = new Date(t);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// 毫秒 → '11/9' 這樣的月/日
const md = t => {
  const d = new Date(t);
  return (d.getMonth() + 1) + '/' + d.getDate();
};

// 依目前的 sortKey / sortDir 回傳「排好序的新陣列」（不會改動原本的 list）
function sortedWorks(list) {
  const a = list.slice();
  const s = sortDir[sortKey] === 'asc' ? 1 : -1;
  if (sortKey === 'no') {
    a.sort((x, y) => (noOf(x) - noOf(y)) * s);
  } else {
    a.sort((x, y) => {
      const dx = dateOf(x), dy = dateOf(y);
      if (dx === null && dy === null) return noOf(x) - noOf(y);
      if (dx === null) return 1;      // 沒有日期的排最後
      if (dy === null) return -1;
      return (dx - dy) * s || noOf(x) - noOf(y);   // 同一天再依編號小→大
    });
  }
  return a;
}


/* ============================================================
   6. 作品畫廊（作品畫廊頁的內容）
   - 依編號排序：一整個格線
   - 依上傳日期排序：按「週」分組，每組上方加標題
       例：📅 第 2 週　11/23 – 11/29　5 件
       「第 N 週」從最早有作品的那一週算 1
   ============================================================ */
function galleryHTML(list) {
  const empty = '🖼️ 作品陸續上架中，期待你的投稿！';
  const a = sortedWorks(list);
  if (!a.length || sortKey !== 'date') return workHTML(a, empty);

  // 最早那一週的週一 → 用來算「第幾週」
  const starts = list.map(dateOf).filter(t => t !== null).map(weekStart);
  const first = starts.length ? Math.min(...starts) : 0;

  // 把排好序的作品依「週」切成一組一組（沒有日期的歸到最後一組）
  const groups = [];
  a.forEach(w => {
    const t = dateOf(w);
    const ws = t === null ? null : weekStart(t);
    const g = groups[groups.length - 1];
    if (g && g.ws === ws) g.items.push(w);
    else groups.push({ ws, items: [w] });
  });

  // 每組＝標題＋該週的作品格線
  return groups.map(g => {
    const label = g.ws === null
      ? '📅 未填日期'
      : '📅 第 ' + (Math.round((g.ws - first) / (7 * DAY)) + 1) + ' 週　' + md(g.ws) + ' – ' + md(g.ws + 6 * DAY);
    return `<div class="weekhead">${label}<small>${g.items.length} 件</small></div>` + workHTML(g.items, '');
  }).join('');
}


/* ============================================================
   7. 把資料畫到畫面上
   - 首頁「本輪精選作品」：featured 的作品，固定依編號小→大
   - 作品畫廊：依目前排序方式
   - 首頁「本輪得獎名單」
   ============================================================ */
function renderWorks() {
  ready = true;
  const featuredList = SITE.works
    .filter(w => w.featured)
    .sort((x, y) => noOf(x) - noOf(y));

  $('featured').innerHTML = workHTML(
    featuredList,
    '🖼️ 本輪精選作品即將登場，快來投稿吧！',
    false
  );
  $('allworks').innerHTML = galleryHTML(SITE.works);
  $('winners').innerHTML = SITE.winners
    .map(w => `<div class="win"><span>🏆 ${esc(w.prize)}</span><b>${esc(w.name)}</b></div>`)
    .join('') || '敬請期待';

  startFeaturedAutoCarousel();
}


/* ============================================================
   8. 作品放大檢視 Lightbox
   點作品圖片 → 整頁覆蓋的放大畫面
   可：左右按鈕／鍵盤 ← → ／手機左右滑 切換；✕／Esc／點背景 關閉
   切換範圍：同一區（精選區或畫廊）的全部作品，跨週也可以
   ============================================================ */
function initLightbox() {
  // 建立放大畫面（一開始隱藏，點圖時才加上 .on 顯示）
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.innerHTML =
    '<button class="x" aria-label="關閉">✕</button>' +
    '<button class="p" aria-label="上一張">‹</button>' +
    '<div class="lb-frame crop"><img alt=""><span class="lb-no"></span></div>' +   // 套用 .crop：放大後同樣裁掉白邊
    '<div class="lb-cap"></div>' +
    '<button class="nx" aria-label="下一張">›</button>';
  document.body.appendChild(lb);

  const im = lb.querySelector('img'), cap = lb.querySelector('.lb-cap');
  let cards = [];   // 目前這一區的所有作品卡片
  let i = 0;        // 目前顯示第幾張

  // 顯示第 n 張（超出範圍會從頭／尾接回來）
  function show(n) {
    i = (n + cards.length) % cards.length;
    const c = cards[i], src = c.querySelector('img');
    im.src = src.currentSrc || src.src;
    im.alt = src.alt;
    const nb = c.querySelector('.w-no');
    lb.querySelector('.lb-no').textContent = nb ? nb.textContent : '';   // 右上角編號
    const t = c.querySelector('.w-title b'), a = c.querySelector('.w-why');
    cap.innerHTML =
      (t ? '<div class="t">牠是 ' + esc(t.textContent) + '</div>' : '') +
      (a ? '<div class="a">因為 ' + esc(a.textContent.replace(/^因為/, '')) + '</div>' : '') +
      '<div class="n">' + (i + 1) + ' / ' + cards.length + '</div>';
    // 只有一張時，隱藏左右按鈕
    const one = cards.length < 2;
    lb.querySelector('.p').style.display = lb.querySelector('.nx').style.display = one ? 'none' : '';
  }

  // 開啟：收集同一區的所有卡片，從被點的那張開始
  function open(card) {
    cards = [...(card.closest('#allworks,#featured') || card.closest('.works')).querySelectorAll('.work')];
    show(cards.indexOf(card));
    lb.classList.add('on');
    document.body.style.overflow = 'hidden';   // 放大時鎖住背景捲動
  }

  // 關閉
  function close() {
    lb.classList.remove('on');
    document.body.style.overflow = '';
    im.removeAttribute('src');
  }

  // 滑鼠／觸控點擊：點作品圖 → 開啟；點 ✕ 或背景 → 關閉；點 ‹ › → 切換
  document.addEventListener('click', e => {
    const crop = e.target.closest('.work .crop');
    if (crop) { open(crop.closest('.work')); return; }
    if (!lb.classList.contains('on')) return;
    if (e.target.closest('.x') || e.target === lb) close();
    else if (e.target.closest('.p')) show(i - 1);
    else if (e.target.closest('.nx')) show(i + 1);
  });

  // 圖片防護：阻止右鍵選單、拖曳及文字選取。
  document.addEventListener('contextmenu', e => {
    if (e.target instanceof Element && e.target.closest('img, .crop, .poster')) e.preventDefault();
  });
  document.addEventListener('dragstart', e => {
    if (e.target instanceof Element && e.target.closest('img')) e.preventDefault();
  });
  document.addEventListener('selectstart', e => {
    if (e.target instanceof Element && e.target.closest('img')) e.preventDefault();
  });

  // 鍵盤：Esc 關閉、← → 切換
  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(i - 1);
    else if (e.key === 'ArrowRight') show(i + 1);
  });

  // 手機：左右滑動超過 50px 就切換
  let x0 = null;
  lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) show(dx < 0 ? i + 1 : i - 1);
  });
}


/* ============================================================
   9. 啟動（網頁載入後依序執行）
   ============================================================ */

// 9-1 截止日期
$('deadline').textContent = SITE.deadline;

// 9-2 排序下拉選單：預設「距離 進→遠」；選擇後重畫作品畫廊
//     選項的 value 格式是「依據-方向」，例如 date-desc
$('sortsel').value = 'date-desc';
$('sortsel').addEventListener('change', e => {
  const [k, d] = e.target.value.split('-');
  sortKey = k;
  sortDir[k] = d;
  if (ready) $('allworks').innerHTML = galleryHTML(SITE.works);
});

// 9-3 載入作品與得獎名單
//     有設定 SITE.apiUrl → 先顯示「載入中」，向試算表要資料，完成後畫面；
//     讀取失敗 → 改用 content.js 裡的備用資料
if (SITE.apiUrl) {
  $('featured').innerHTML = $('allworks').innerHTML = '<div class="empty">🖼️ 作品載入中…</div>';
  fetch(SITE.apiUrl, { credentials: 'omit' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => {
      if (!d || !d.ok) throw new Error((d && d.error) || '回傳的資料格式不對');
      SITE.works = d.works;
      SITE.winners = d.winners;
    })
    .catch(showLoadError)   // 失敗時：改用 content.js 的備用資料，並把原因記下來
    .finally(renderWorks);
} else {
  renderWorks();
}

// 讀取失敗時：原因寫進瀏覽器主控台；網址後面加上 ?debug 時，還會在畫廊上方顯示原因
function showLoadError(err) {
  const msg = String(err && err.message || err);
  console.warn('[作品載入失敗，顯示備用資料]', msg, '\n網址：', SITE.apiUrl);
  if (/[?&]debug/.test(location.search)) {
    $('allworks').insertAdjacentHTML('beforebegin',
      '<div class="empty" style="margin-bottom:16px;border-color:#ee5a4b">⚠️ 讀取試算表失敗，目前顯示的是備用作品<br><small>' + esc(msg) + '</small></div>');
  }
}

// 9-4 投稿頁：表單連結與嵌入的表單
document.querySelectorAll('.formlink').forEach(a => { a.href = SITE.formUrl; a.target = '_blank'; a.rel = 'noopener'; });
if (SITE.formUrl && SITE.formUrl !== '#') {
  $('formEmbed').innerHTML =
    `<iframe class="formframe" src="${esc(SITE.formUrl.replace(/viewform.*$/, 'viewform?embedded=true'))}" title="投稿表單">載入中…</iframe>`;
}

// 9-5 投稿 QR Code（頁面上有 id="qr" 的位置才會顯示）
if (SITE.qrImage && $('qr')) {
  $('qr').innerHTML =
    `<img src="${esc(SITE.qrImage)}" alt="投稿 QR Code" style="width:180px;border-radius:12px;border:3px solid var(--gold);margin:8px 0 16px;display:block">`;
}

// 9-6 啟用作品放大檢視
initLightbox();

/* ============================================================
   10. 首頁的精選畫作輪播
   ============================================================ */
let featuredCarouselTimer = null;

function startFeaturedAutoCarousel() {
  const track = $('featured');
  const viewport = track?.closest('.carousel-viewport');
  if (!track || !viewport) return;

  if (featuredCarouselTimer) {
    clearInterval(featuredCarouselTimer);
    featuredCarouselTimer = null;
  }

  const items = Array.from(track.children).filter(el => el.classList.contains('work'));
  const visibleCount = 4;
  track.style.transform = 'translateX(0px)';

  if (items.length <= visibleCount) return;

  let index = 0;
  const maxIndex = items.length - visibleCount;

  const updateSlide = () => {
    const firstItem = items[0];
    const secondItem = items[1];
    const step = secondItem
      ? secondItem.getBoundingClientRect().left - firstItem.getBoundingClientRect().left
      : firstItem.getBoundingClientRect().width;

    track.style.transform = `translateX(-${index * step}px)`;
  };

  featuredCarouselTimer = setInterval(() => {
    index = index >= maxIndex ? 0 : index + 1;
    updateSlide();
  }, 3500);

  window.addEventListener('resize', updateSlide, { passive: true });
}
