/**
 * ==============================================================================
 * 28 NGÀY XÂY KÊNH ĐÓN TẾT - KANE HUYNH
 * Master Sales Experience Controller & Google Sheets Lead Capture Engine
 * Version: 2.2.0 (Hỗ Trợ TEST MODE & Real Payment Workflow)
 * ==============================================================================
 */

// ==============================================================================
// 0. CẤU HÌNH HỆ THỐNG (SYSTEM CONFIGURATION)
// ==============================================================================
const APP_CONFIG = {
  // BẬT / TẮT CHẾ ĐỘ KIỂM THỬ (TEST MODE)
  // true: Giả lập thanh toán thành công, ghi trạng thái TEST_PAID, nút Test
  // false: Thanh toán thật bằng QR VietQR, yêu cầu xác minh giao dịch
  TEST_MODE: true, // Mặc định bật chế độ TEST để kiểm tra luồng ngay

  // Endpoint Web App Google Apps Script để lưu Lead vào Google Sheets
  GOOGLE_SCRIPT_URL: window.GOOGLE_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbyOk3Z3QSe5HUhid9AJj7Q1Oh--fQAT4a0L7AEWPeqOqZ_nShYT0-zfAXScXdqiHlCy/exec',

  // Thời gian chờ tối đa khi gửi dữ liệu (12 giây)
  REQUEST_TIMEOUT_MS: 12000,

  // Khoảng thời gian chống gửi trùng cùng 1 số điện thoại (3 phút)
  ANTI_DUPLICATE_MINUTES: 3,

  // Thời gian lưu vết người giới thiệu Affiliate (30 ngày)
  AFFILIATE_COOKIE_DAYS: 30,

  // Tỷ lệ hoa hồng ước tính cho Affiliate (20%)
  DEFAULT_COMMISSION_PERCENT: 20,

  // Cấu hình ID Pixel chuyển đổi (Quảng cáo Facebook, TikTok, Google)
  PIXELS: {
    META_PIXEL_ID: '', // Dán ID Meta Pixel nếu cần (vd: '1234567890')
    TIKTOK_PIXEL_ID: '', // Dán ID TikTok Pixel nếu cần
    GOOGLE_MEASUREMENT_ID: '' // Dán GA4 / Google Ads ID nếu cần (vd: 'G-XXXXXX')
  }
};

// Hỗ trợ bật/tắt Test Mode qua URL (?test_mode=1 hoặc ?test_mode=0) hoặc localStorage
(function checkTestModeEnv() {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const param = urlParams.get('test_mode');
    if (param !== null) {
      APP_CONFIG.TEST_MODE = (param === '1' || param === 'true');
      localStorage.setItem('landing_test_mode', APP_CONFIG.TEST_MODE ? '1' : '0');
    } else {
      const saved = localStorage.getItem('landing_test_mode');
      if (saved !== null) {
        APP_CONFIG.TEST_MODE = (saved === '1');
      }
    }
  } catch (e) {}
})();

// Cung cấp hàm toàn cục cho người dùng dễ dàng bật/tắt Test Mode qua Console
window.setTestMode = function(enabled) {
  APP_CONFIG.TEST_MODE = Boolean(enabled);
  try { localStorage.setItem('landing_test_mode', APP_CONFIG.TEST_MODE ? '1' : '0'); } catch(e){}
  console.log(`%c[TEST MODE] Đã ${APP_CONFIG.TEST_MODE ? 'BẬT (ON)' : 'TẮT (OFF)'} chế độ kiểm thử thanh toán!`, 'color: #8b5cf6; font-weight: bold; font-size: 13px;');
  if (typeof updateTestModeUI === 'function') {
    updateTestModeUI();
  }
};
window.getTestMode = function() {
  return APP_CONFIG.TEST_MODE;
};

// ==============================================================================
// TRÌNH QUẢN LÝ SỰ KIỆN QUẢNG CÁO CHUYỂN ĐỔI (PIXEL & CONVERSION TRACKER)
// ==============================================================================
function trackEvent(eventName, eventData = {}) {
  // 1. In ra Console chuyên nghiệp cho Tester / Performance Marketer dễ kiểm soát
  console.log(
    `%c[PIXEL EVENT] ${eventName}`,
    'color: #38bdf8; font-weight: bold; background: #0f172a; padding: 2px 8px; border-radius: 4px; border: 1px solid #0284c7;',
    eventData
  );

  // 2. Facebook Pixel (Meta Pixel)
  if (typeof window.fbq === 'function') {
    try {
      window.fbq('track', eventName, eventData);
    } catch (e) {}
  }

  // 3. TikTok Pixel
  if (typeof window.ttq === 'object' && typeof window.ttq.track === 'function') {
    try {
      const ttEventMap = {
        'PageView': 'PageView',
        'ViewContent': 'ViewContent',
        'InitiateCheckout': 'InitiateCheckout',
        'Purchase': 'CompletePayment',
        'Lead': 'SubmitForm'
      };
      window.ttq.track(ttEventMap[eventName] || eventName, eventData);
    } catch (e) {}
  }

  // 4. Google Analytics / Google Ads gtag
  if (typeof window.gtag === 'function') {
    try {
      window.gtag('event', eventName, eventData);
    } catch (e) {}
  }

  // 5. GTM DataLayer
  if (Array.isArray(window.dataLayer)) {
    try {
      window.dataLayer.push({
        event: eventName,
        ...eventData,
        timestamp: Date.now()
      });
    } catch (e) {}
  }
}

// Biến lưu trữ UTM, Affiliate và Ad Click IDs toàn cục
let GLOBAL_TRACKING = {
  aff_id: '',
  ad_click_id: '',
  ad_platform: '',
  utm_source: 'direct',
  utm_medium: '',
  utm_campaign: '',
  utm_content: '',
  utm_term: '',
  page_url: window.location.href,
  referrer: document.referrer || ''
};

document.addEventListener('DOMContentLoaded', () => {
  initTrafficAndAffiliateTracker();
  initCountdown();
  initSyllabusAccordion();
  initTrailerModal();
  initCheckoutModal();
  initFaqAccordion();
  initStickyNav();
  initStickyBottomBar();
  initSocialProofToasts();
  
  // Bắn sự kiện PageView ban đầu cho các Pixel
  trackEvent('PageView', { page_url: window.location.href });

  if (window.lucide) {
    window.lucide.createIcons();
  }
});

/* ==========================================================================
   1. TRAFFIC, AFFILIATE & AD ATTRIBUTION TRACKER
   ========================================================================== */
function initTrafficAndAffiliateTracker() {
  const urlParams = new URLSearchParams(window.location.search);

  // A. Thu thập tham số Affiliate (aff, ref, partner, aff_id) kèm Cookie 30 ngày
  const affFromUrl = urlParams.get('aff') || urlParams.get('ref') || urlParams.get('partner') || urlParams.get('aff_id');
  const COOKIE_MS = (APP_CONFIG.AFFILIATE_COOKIE_DAYS || 30) * 24 * 60 * 60 * 1000;

  if (affFromUrl && affFromUrl.trim()) {
    const cleanAff = affFromUrl.trim().toLowerCase();
    GLOBAL_TRACKING.aff_id = cleanAff;
    try {
      localStorage.setItem('sunland_aff_id', cleanAff);
      localStorage.setItem('sunland_aff_time', Date.now().toString());
    } catch (e) {}
  } else {
    try {
      const savedAff = localStorage.getItem('sunland_aff_id');
      const savedTime = localStorage.getItem('sunland_aff_time');
      if (savedAff && savedTime) {
        if (Date.now() - parseInt(savedTime) < COOKIE_MS) {
          GLOBAL_TRACKING.aff_id = savedAff;
        } else {
          localStorage.removeItem('sunland_aff_id');
          localStorage.removeItem('sunland_aff_time');
        }
      }
    } catch (e) {}
  }

  // B. Thu thập Ad Click ID (Facebook fbclid, TikTok ttclid, Google gclid)
  const fbclid = urlParams.get('fbclid');
  const ttclid = urlParams.get('ttclid');
  const gclid = urlParams.get('gclid');

  let clickId = '';
  let adPlatform = '';
  if (fbclid) { clickId = fbclid; adPlatform = 'facebook'; }
  else if (ttclid) { clickId = ttclid; adPlatform = 'tiktok'; }
  else if (gclid) { clickId = gclid; adPlatform = 'google'; }

  if (clickId) {
    GLOBAL_TRACKING.ad_click_id = clickId;
    GLOBAL_TRACKING.ad_platform = adPlatform;
    try {
      localStorage.setItem('sunland_click_id', clickId);
      localStorage.setItem('sunland_ad_platform', adPlatform);
      localStorage.setItem('sunland_click_time', Date.now().toString());
    } catch (e) {}
  } else {
    try {
      const savedClickId = localStorage.getItem('sunland_click_id');
      const savedPlatform = localStorage.getItem('sunland_ad_platform');
      if (savedClickId) {
        GLOBAL_TRACKING.ad_click_id = savedClickId;
        GLOBAL_TRACKING.ad_platform = savedPlatform || '';
      }
    } catch (e) {}
  }

  // C. Thu thập UTM Parameters
  const utmFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  utmFields.forEach(field => {
    const valFromUrl = urlParams.get(field);
    if (valFromUrl) {
      GLOBAL_TRACKING[field] = valFromUrl.trim();
      try { sessionStorage.setItem('lead_' + field, valFromUrl.trim()); } catch (e) {}
    } else {
      let storedVal = '';
      try { storedVal = sessionStorage.getItem('lead_' + field) || ''; } catch (e) {}
      GLOBAL_TRACKING[field] = storedVal || (field === 'utm_source' ? (adPlatform || 'direct') : '');
    }
  });

  GLOBAL_TRACKING.page_url = window.location.href;
  GLOBAL_TRACKING.referrer = document.referrer || '';

  // Log trạng thái nhận diện đối tác và quảng cáo
  if (GLOBAL_TRACKING.aff_id) {
    console.log(`%c[AFFILIATE DETECTED] Đối tác: ${GLOBAL_TRACKING.aff_id}`, 'color: #10b981; font-weight: bold;');
  }
  if (GLOBAL_TRACKING.ad_click_id) {
    console.log(`%c[ADS ATTRIBUTION] Nền tảng: ${GLOBAL_TRACKING.ad_platform} • Click ID: ${GLOBAL_TRACKING.ad_click_id.slice(0, 15)}...`, 'color: #f59e0b; font-weight: bold;');
  }
}

/* ==========================================================================
   2. COUNTDOWN TIMER (Flash Sale Đón Tết)
   ========================================================================== */
function initCountdown() {
  const daysEl = document.getElementById('cd-days');
  const hoursEl = document.getElementById('cd-hours');
  const minutesEl = document.getElementById('cd-minutes');
  const secondsEl = document.getElementById('cd-seconds');

  const mHoursEl = document.getElementById('m-cd-hours');
  const mMinutesEl = document.getElementById('m-cd-minutes');
  const mSecondsEl = document.getElementById('m-cd-seconds');

  // Đếm ngược chính xác tới ngày khai giảng: 12/12/2026 lúc 09:00:00
  const OPENING_DATE = new Date(2026, 11, 12, 9, 0, 0).getTime(); // Tháng 11 là Dec trong JS Date (0-indexed)
  let targetTime = OPENING_DATE;
  if (new Date().getTime() >= targetTime) {
    targetTime = new Date().getTime() + (2 * 24 * 60 * 60 * 1000);
  }

  function update() {
    const now = new Date().getTime();
    const distance = targetTime - now;

    if (distance <= 0) {
      if (daysEl) daysEl.textContent = '00';
      if (hoursEl) hoursEl.textContent = '00';
      if (minutesEl) minutesEl.textContent = '00';
      if (secondsEl) secondsEl.textContent = '00';
      return;
    }

    const d = Math.floor(distance / (1000 * 60 * 60 * 24));
    const h = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((distance % (1000 * 60)) / 1000);

    const pad = n => String(n).padStart(2, '0');

    if (daysEl) daysEl.textContent = pad(d);
    if (hoursEl) hoursEl.textContent = pad(h);
    if (minutesEl) minutesEl.textContent = pad(m);
    if (secondsEl) secondsEl.textContent = pad(s);

    if (mHoursEl) mHoursEl.textContent = pad(d * 24 + h);
    if (mMinutesEl) mMinutesEl.textContent = pad(m);
    if (mSecondsEl) mSecondsEl.textContent = pad(s);
  }

  update();
  setInterval(update, 1000);
}

/* ==========================================================================
   3. SYLLABUS ACCORDION & TOPIC FILTERING
   ========================================================================== */
function initSyllabusAccordion() {
  const accordionItems = document.querySelectorAll('.syllabus-item');
  const toggleAllBtn = document.getElementById('toggle-all-syllabus');
  const filterBtns = document.querySelectorAll('.syllabus-filter-btn');

  accordionItems.forEach(item => {
    const header = item.querySelector('.syllabus-header');
    if (!header) return;
    header.addEventListener('click', () => {
      const isActive = item.classList.contains('active');
      item.classList.toggle('active', !isActive);
      const icon = item.querySelector('.accordion-icon');
      if (icon) {
        icon.style.transform = !isActive ? 'rotate(180deg)' : 'rotate(0deg)';
      }
    });
  });

  let allOpen = false;
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      allOpen = !allOpen;
      accordionItems.forEach(item => {
        if (item.style.display !== 'none') {
          item.classList.toggle('active', allOpen);
          const icon = item.querySelector('.accordion-icon');
          if (icon) {
            icon.style.transform = allOpen ? 'rotate(180deg)' : 'rotate(0deg)';
          }
        }
      });
      toggleAllBtn.innerHTML = allOpen 
        ? '<i data-lucide="chevron-up" class="w-4 h-4"></i> Thu Gọn Tất Cả' 
        : '<i data-lucide="chevron-down" class="w-4 h-4"></i> Mở Xem Toàn Bộ 28 Ngày';
      if (window.lucide) window.lucide.createIcons();
    });
  }

  if (filterBtns.length) {
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => {
          b.classList.remove('bg-amber-500', 'text-black', 'border-amber-400');
          b.classList.add('bg-zinc-900', 'text-zinc-300', 'border-white/10');
        });
        btn.classList.add('bg-amber-500', 'text-black', 'border-amber-400');
        btn.classList.remove('bg-zinc-900', 'text-zinc-300', 'border-white/10');

        const filter = btn.getAttribute('data-filter');
        accordionItems.forEach(item => {
          const tags = item.getAttribute('data-tags') || '';
          if (filter === 'all' || tags.includes(filter)) {
            item.style.display = 'block';
          } else {
            item.style.display = 'none';
          }
        });
      });
    });
  }
}

/* ==========================================================================
   4. TRAILER CINEMA MODAL
   ========================================================================== */
function initTrailerModal() {
  const modal = document.getElementById('trailer-modal');
  const openBtns = document.querySelectorAll('.open-trailer-btn');
  const closeBtn = document.getElementById('close-trailer-btn');
  const playToggle = document.getElementById('trailer-play-toggle');
  const timeBar = document.getElementById('trailer-progress-fill');

  if (!modal) return;

  function openModal() {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    startTrailerMock();
  }

  function closeModal() {
    modal.classList.remove('active');
    document.body.style.overflow = '';
    stopTrailerMock();
  }

  openBtns.forEach(btn => btn.addEventListener('click', openModal));
  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
    }
  });

  let timer = null;
  let progress = 18;

  function startTrailerMock() {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      progress += 0.8;
      if (progress > 100) progress = 0;
      if (timeBar) timeBar.style.width = progress + '%';
    }, 200);
  }

  function stopTrailerMock() {
    if (timer) clearInterval(timer);
  }

  if (playToggle) {
    let isPlaying = true;
    playToggle.addEventListener('click', () => {
      isPlaying = !isPlaying;
      if (isPlaying) {
        startTrailerMock();
        playToggle.innerHTML = '<i data-lucide="pause" class="w-5 h-5"></i>';
      } else {
        stopTrailerMock();
        playToggle.innerHTML = '<i data-lucide="play" class="w-5 h-5"></i>';
      }
      if (window.lucide) window.lucide.createIcons();
    });
  }
}

/* ==========================================================================
   5. CHECKOUT MODAL, TEST MODE & GOOGLE SHEETS INTEGRATION
   ========================================================================== */
let updateTestModeUI = null;

function initCheckoutModal() {
  const modal = document.getElementById('checkout-modal');
  const openBtns = document.querySelectorAll('.open-checkout-btn');
  const closeBtn = document.getElementById('close-checkout-btn');

  // Package elements
  const pkgCards = document.querySelectorAll('.checkout-pkg-card');
  const pkgInput = document.getElementById('selected-pkg-input');
  const orderBumpCb = document.getElementById('order-bump-cb');

  // Summary elements
  const summaryPkgTitle = document.getElementById('summary-pkg-title');
  const summaryPkgPrice = document.getElementById('summary-pkg-price');
  const summaryBumpRow = document.getElementById('summary-bump-row');
  const summaryVoucherRow = document.getElementById('summary-voucher-row');
  const summaryFinalPrice = document.getElementById('summary-final-price');
  const qrImage = document.getElementById('vietqr-image');
  const qrAmountText = document.getElementById('qr-amount-text');
  const qrContentText = document.getElementById('qr-content-text');

  // Form input elements
  const nameInput = document.getElementById('buyer-name');
  const phoneInput = document.getElementById('buyer-phone');
  const emailInput = document.getElementById('buyer-email');
  const businessInput = document.getElementById('buyer-business');
  const honeypotInput = document.getElementById('buyer-honeypot');

  // Voucher elements
  const voucherInput = document.getElementById('voucher-code');
  const applyVoucherBtn = document.getElementById('apply-voucher-btn');
  const voucherMsg = document.getElementById('voucher-msg');

  // Test Mode UI elements
  const testBanner = document.getElementById('checkout-test-banner');
  const qrTestBadge = document.getElementById('vietqr-test-badge');
  const successTestBadge = document.getElementById('success-test-badge');
  const successTitle = document.getElementById('success-title');

  // Submit and state elements
  const checkoutSubmitBtn = document.getElementById('checkout-submit-btn');
  const btnText = document.getElementById('btn-text');
  const btnSpinner = document.getElementById('btn-spinner');
  const btnIcon = document.getElementById('btn-icon');
  const errorBox = document.getElementById('checkout-error-msg');
  const errorText = document.getElementById('checkout-error-text');

  if (!modal) return;

  const packages = {
    standard: {
      name: 'Gói Tiêu Chuẩn (28 Ngày Thực Chiến)',
      price: 1686000,
      code: 'VIP'
    },
    vip: {
      name: 'Gói Tiêu Chuẩn (28 Ngày Thực Chiến)',
      price: 1686000,
      code: 'VIP'
    }
  };

  let currentPkg = 'vip';
  let hasBump = false;
  let discount = 0;
  let currentFinalTotal = 1686000;
  const bumpPrice = 199000;
  let modalOpenedTimestamp = 0;

  // Hàm cập nhật giao diện tương ứng theo trạng thái TEST_MODE
  updateTestModeUI = function() {
    const isTest = APP_CONFIG.TEST_MODE;
    if (testBanner) {
      if (isTest) testBanner.classList.remove('hidden');
      else testBanner.classList.add('hidden');
    }
    if (qrTestBadge) {
      if (isTest) qrTestBadge.classList.remove('hidden');
      else qrTestBadge.classList.add('hidden');
    }
    if (btnText && (!checkoutSubmitBtn || !checkoutSubmitBtn.disabled)) {
      if (isTest) {
        btnText.textContent = '🧪 TEST THANH TOÁN THÀNH CÔNG (GIẢ LẬP)';
      } else {
        btnText.textContent = 'TÔI ĐÃ CHUYỂN KHOẢN • XÁC NHẬN VÀO LỚP NGAY';
      }
    }
    if (window.lucide) window.lucide.createIcons();
  };

  // Khởi tạo trạng thái giao diện Test Mode ngay khi tải trang
  updateTestModeUI();

  // Xóa thông báo lỗi khi người dùng nhập liệu
  [nameInput, phoneInput, emailInput, businessInput].forEach(inp => {
    if (inp) {
      inp.addEventListener('input', hideError);
    }
  });

  function showError(msg) {
    if (errorBox && errorText) {
      errorText.innerHTML = msg;
      errorBox.classList.remove('hidden');
      errorBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function hideError() {
    if (errorBox) {
      errorBox.classList.add('hidden');
    }
  }

  function setButtonLoading(isLoading) {
    if (!checkoutSubmitBtn) return;
    checkoutSubmitBtn.disabled = isLoading;
    if (isLoading) {
      if (btnSpinner) btnSpinner.classList.remove('hidden');
      if (btnIcon) btnIcon.classList.add('hidden');
      if (btnText) {
        btnText.textContent = APP_CONFIG.TEST_MODE 
          ? 'ĐANG GIẢ LẬP GIAO DỊCH TEST & GHI SHEET...' 
          : 'ĐANG XÁC NHẬN ĐƠN HÀNG & GHI NHẬN...';
      }
    } else {
      if (btnSpinner) btnSpinner.classList.add('hidden');
      if (btnIcon) btnIcon.classList.remove('hidden');
      updateTestModeUI();
    }
  }

  function calculateTotal() {
    const base = packages[currentPkg].price;
    const bump = hasBump ? bumpPrice : 0;
    const total = Math.max(0, base + bump - discount);
    currentFinalTotal = total;

    if (summaryPkgTitle) summaryPkgTitle.textContent = packages[currentPkg].name;
    if (summaryPkgPrice) summaryPkgPrice.textContent = base.toLocaleString('vi-VN') + 'đ';

    if (summaryBumpRow) {
      summaryBumpRow.style.display = hasBump ? 'flex' : 'none';
    }

    if (summaryVoucherRow) {
      summaryVoucherRow.style.display = discount > 0 ? 'flex' : 'none';
      const voucherVal = summaryVoucherRow.querySelector('.voucher-discount-val');
      if (voucherVal) voucherVal.textContent = '-' + discount.toLocaleString('vi-VN') + 'đ';
    }

    if (summaryFinalPrice) {
      summaryFinalPrice.textContent = total.toLocaleString('vi-VN') + 'đ';
    }

    if (qrAmountText) {
      qrAmountText.textContent = total.toLocaleString('vi-VN') + 'đ';
    }

    const rawPhone = phoneInput && phoneInput.value.trim() ? phoneInput.value.trim() : '0988888888';
    const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
    const memo = `KANE ${packages[currentPkg].code} ${cleanPhone}`;
    
    if (qrContentText) {
      qrContentText.textContent = memo;
    }

    if (qrImage) {
      const qrUrl = 'https://img.vietqr.io/image/MB-0909123456-compact.png?amount=' + total + '&addInfo=' + encodeURIComponent(memo) + '&accountName=KANE%20HUYNH';
      qrImage.src = qrUrl;
    }
  }

  // Chọn gói học
  pkgCards.forEach(card => {
    card.addEventListener('click', () => {
      pkgCards.forEach(c => {
        c.classList.remove('border-amber-400', 'bg-amber-500/10');
        c.classList.add('border-white/10', 'bg-zinc-900/60');
      });
      card.classList.add('border-amber-400', 'bg-amber-500/10');
      card.classList.remove('border-white/10', 'bg-zinc-900/60');

      currentPkg = card.getAttribute('data-pkg') || 'vip';
      if (pkgInput) pkgInput.value = currentPkg;
      calculateTotal();
    });
  });

  // Order bump
  if (orderBumpCb) {
    orderBumpCb.addEventListener('change', () => {
      hasBump = orderBumpCb.checked;
      calculateTotal();
    });
  }

  // Voucher apply
  if (applyVoucherBtn && voucherInput) {
    applyVoucherBtn.addEventListener('click', () => {
      const code = voucherInput.value.trim().toUpperCase();
      if (code === 'TET2026' || code === 'KANE2026') {
        discount = 200000;
        if (voucherMsg) {
          voucherMsg.textContent = '✓ Áp dụng mã thành công: Giảm thêm 200.000đ!';
          voucherMsg.className = 'text-xs text-emerald-400 mt-1';
        }
      } else if (code === '') {
        discount = 0;
        if (voucherMsg) voucherMsg.textContent = '';
      } else {
        discount = 0;
        if (voucherMsg) {
          voucherMsg.textContent = '✕ Mã giảm giá không hợp lệ hoặc đã hết lượt!';
          voucherMsg.className = 'text-xs text-rose-400 mt-1';
        }
      }
      calculateTotal();
    });
  }

  if (phoneInput) {
    phoneInput.addEventListener('input', calculateTotal);
  }

  // Tự động kiểm tra và điền mã Voucher từ URL (?voucher=... hoặc ?code=...)
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const voucherFromUrl = urlParams.get('voucher') || urlParams.get('code');
    if (voucherFromUrl && voucherInput) {
      voucherInput.value = voucherFromUrl.trim().toUpperCase();
      if (applyVoucherBtn) {
        setTimeout(() => applyVoucherBtn.click(), 100);
      }
    }
  } catch(e) {}

  function openModal(defaultPkg) {
    modalOpenedTimestamp = Date.now();
    hideError();
    updateTestModeUI();
    if (defaultPkg && packages[defaultPkg]) {
      currentPkg = defaultPkg;
      pkgCards.forEach(c => {
        const pkgType = c.getAttribute('data-pkg');
        if (pkgType === defaultPkg) {
          c.classList.add('border-amber-400', 'bg-amber-500/10');
          c.classList.remove('border-white/10', 'bg-zinc-900/60');
        } else {
          c.classList.remove('border-amber-400', 'bg-amber-500/10');
          c.classList.add('border-white/10', 'bg-zinc-900/60');
        }
      });
    }
    calculateTotal();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Bắn sự kiện InitiateCheckout cho Quảng cáo Chuyển đổi (Meta, TikTok, Google)
    trackEvent('InitiateCheckout', {
      content_name: packages[currentPkg].name,
      content_category: 'Online Course',
      value: currentFinalTotal,
      currency: 'VND',
      aff_id: GLOBAL_TRACKING.aff_id || 'direct'
    });
  }

  function closeModal() {
    modal.classList.remove('active');
    document.body.style.overflow = '';
    hideError();
  }

  openBtns.forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      const preferredPkg = btn.getAttribute('data-preferred-pkg') || 'vip';
      openModal(preferredPkg);
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
    }
  });

  // ============================================================================
  // XỬ LÝ SUBMIT LEAD / THANH TOÁN (HỖ TRỢ CẢ TEST VÀ THẬT)
  // ============================================================================
  if (checkoutSubmitBtn) {
    checkoutSubmitBtn.addEventListener('click', async () => {
      hideError();

      // 1. Thu thập dữ liệu
      const name = nameInput ? nameInput.value.trim() : '';
      const rawPhone = phoneInput ? phoneInput.value.trim() : '';
      const email = emailInput ? emailInput.value.trim() : '';
      const business = businessInput ? businessInput.value.trim() : '';
      const honeypot = honeypotInput ? honeypotInput.value.trim() : '';

      // 2. Chống bot Spam
      if (honeypot) {
        console.warn('Bot submission blocked via honeypot.');
        return;
      }

      // 3. Kiểm tra thời gian thao tác (chống bot tự động submit)
      if (modalOpenedTimestamp && (Date.now() - modalOpenedTimestamp < 800)) {
        showError('Thao tác quá nhanh! Vui lòng kiểm tra lại thông tin.');
        return;
      }

      // 4. Kiểm tra tính hợp lệ của dữ liệu đầu vào (Validation)
      if (!name || name.length < 2) {
        showError('Vui lòng nhập <strong>Họ và tên</strong> đầy đủ của bạn (tối thiểu 2 ký tự).');
        if (nameInput) nameInput.focus();
        return;
      }

      const cleanPhone = rawPhone.replace(/[\s\.\-\(\)]/g, '');
      const vnPhoneRegex = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
      if (!vnPhoneRegex.test(cleanPhone)) {
        showError('Số điện thoại không hợp lệ! Vui lòng nhập đúng <strong>số điện thoại di động Việt Nam</strong> (10 chữ số, ví dụ: 0909123456).');
        if (phoneInput) phoneInput.focus();
        return;
      }

      if (email !== '') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          showError('Địa chỉ Email không đúng định dạng. Vui lòng kiểm tra lại!');
          if (emailInput) emailInput.focus();
          return;
        }
      }

      if (!business || business.length < 2) {
        showError('Vui lòng nhập <strong>Lĩnh vực kinh doanh</strong> của bạn (ví dụ: Thời trang, F&B, Mỹ phẩm...) để giảng viên hỗ trợ định hướng kịch bản.');
        if (businessInput) businessInput.focus();
        return;
      }

      // 5. Kiểm tra chống gửi trùng (Chỉ áp dụng chặt chẽ ở chế độ Thật)
      const isTest = APP_CONFIG.TEST_MODE;
      const duplicateKey = 'tet_lead_submitted_' + cleanPhone;
      if (!isTest) {
        const lastSubmitTimestamp = localStorage.getItem(duplicateKey);
        if (lastSubmitTimestamp) {
          const elapsedMinutes = (Date.now() - parseInt(lastSubmitTimestamp)) / (1000 * 60);
          if (elapsedMinutes < APP_CONFIG.ANTI_DUPLICATE_MINUTES) {
            showError('Bạn vừa gửi thông tin đăng ký cho số điện thoại này cách đây ít phút. Đội ngũ trợ giảng của Kane Huynh đã tiếp nhận và đang đối soát chuyển khoản!');
            return;
          }
        }
      }

      // 6. Tạo mã đơn hàng phân biệt TEST vs THẬT
      const phoneSuffix = cleanPhone.length >= 4 ? cleanPhone.slice(-4) : '0000';
      const orderCode = isTest 
        ? `#TEST-2026-${packages[currentPkg].code}-${phoneSuffix}` 
        : `#TET2026-${packages[currentPkg].code}-${phoneSuffix}`;

      // 7. Chuẩn bị Payload đầy đủ cho Affiliate và Quảng Cáo Chuyển Đổi
      const commissionEst = GLOBAL_TRACKING.aff_id 
        ? Math.round(currentFinalTotal * (APP_CONFIG.DEFAULT_COMMISSION_PERCENT / 100)).toLocaleString('vi-VN') + 'đ' 
        : '0đ';

      const payload = {
        name: name,
        phone: cleanPhone,
        email: email,
        business: business,
        package: packages[currentPkg].name,
        packageCode: packages[currentPkg].code,
        amount: currentFinalTotal.toLocaleString('vi-VN') + 'đ',
        orderBump: hasBump,
        voucher: discount > 0 ? (voucherInput ? voucherInput.value.trim().toUpperCase() : 'TET2026') : '',
        order_code: orderCode,
        is_test: isTest,
        status: isTest ? 'TEST_PAID' : 'CHỜ ĐỐI SOÁT CHUYỂN KHOẢN',
        aff_id: GLOBAL_TRACKING.aff_id || '',
        ad_click_id: GLOBAL_TRACKING.ad_click_id || '',
        ad_platform: GLOBAL_TRACKING.ad_platform || '',
        commission_estimate: commissionEst,
        utm_source: GLOBAL_TRACKING.utm_source || 'direct',
        utm_medium: GLOBAL_TRACKING.utm_medium || '',
        utm_campaign: GLOBAL_TRACKING.utm_campaign || '',
        utm_content: GLOBAL_TRACKING.utm_content || '',
        utm_term: GLOBAL_TRACKING.utm_term || '',
        page_url: GLOBAL_TRACKING.page_url || window.location.href,
        referrer: GLOBAL_TRACKING.referrer || document.referrer || '',
        honeypot: ''
      };

      // 8. Bật Loading State
      setButtonLoading(true);

      // 9. Gửi dữ liệu tới Google Apps Script Web App qua POST request
      try {
        const isSampleUrl = APP_CONFIG.GOOGLE_SCRIPT_URL.includes('_SAMPLE_ENDPOINT_URL');
        let result = null;

        if (isSampleUrl && isTest) {
          // Fallback Simulator: Khi người dùng ở Test Mode và chưa cấu hình Web App thật
          await new Promise(resolve => setTimeout(resolve, 800));
          result = {
            status: 'success',
            message: 'Giả lập lưu Lead thành công trong TEST MODE!',
            orderCode: orderCode,
            isTest: true
          };
          console.log('%c[TEST MODE SUCCESS] Dữ liệu Lead kiểm thử:', 'color: #10b981; font-weight: bold;', payload);
        } else {
          // Chuẩn bị URLSearchParams để tương thích tối đa với Google Apps Script doPost(e.parameter)
          const formParams = new URLSearchParams();
          for (const [key, val] of Object.entries(payload)) {
            if (val !== undefined && val !== null) {
              formParams.append(key, typeof val === 'boolean' ? (val ? 'true' : 'false') : val.toString());
            }
          }
          // Bổ sung các alias phổ biến cho Affiliate & Ads
          formParams.append('fullName', payload.name);
          formParams.append('phoneNumber', payload.phone);
          formParams.append('field', payload.business);
          formParams.append('hoten', payload.name);
          formParams.append('sdt', payload.phone);
          formParams.append('linhvuc', payload.business);
          formParams.append('ref', payload.aff_id);
          formParams.append('partner', payload.aff_id);
          formParams.append('fbclid', GLOBAL_TRACKING.ad_platform === 'facebook' ? GLOBAL_TRACKING.ad_click_id : '');
          formParams.append('ttclid', GLOBAL_TRACKING.ad_platform === 'tiktok' ? GLOBAL_TRACKING.ad_click_id : '');
          formParams.append('gclid', GLOBAL_TRACKING.ad_platform === 'google' ? GLOBAL_TRACKING.ad_click_id : '');

          const controller = new AbortController();
          const timeoutTimer = setTimeout(() => controller.abort(), APP_CONFIG.REQUEST_TIMEOUT_MS);

          // Gửi POST request kèm cả query params lẫn POST body để e.parameter luôn có dữ liệu
          const postUrl = APP_CONFIG.GOOGLE_SCRIPT_URL + (APP_CONFIG.GOOGLE_SCRIPT_URL.includes('?') ? '&' : '?') + formParams.toString();

          const response = await fetch(postUrl, {
            method: 'POST',
            body: formParams,
            signal: controller.signal
          });

          clearTimeout(timeoutTimer);

          // Đọc phản hồi thực tế từ Google Apps Script
          const responseText = await response.text();
          let jsonResult = null;

          try {
            jsonResult = JSON.parse(responseText);
          } catch (jsonErr) {
            // Phản hồi dạng văn bản thuần
          }

          // XÁC MINH NGHIÊM NGẶT: Không báo thành công nếu chưa xác minh dữ liệu được lưu
          if (jsonResult) {
            if (jsonResult.status === 'error' || jsonResult.error) {
              throw new Error(jsonResult.message || jsonResult.error || 'Lỗi khi lưu dữ liệu vào Google Sheets');
            }
            if (jsonResult.status === 'success' || jsonResult.orderCode || jsonResult.rowId) {
              result = jsonResult;
            } else {
              throw new Error('Chưa nhận được xác nhận lưu dữ liệu từ Google Sheets: ' + JSON.stringify(jsonResult));
            }
          } else {
            const trimmed = (responseText || '').trim();
            const upper = trimmed.toUpperCase();

            // Phát hiện lỗi từ Google Apps Script
            if (upper.includes('ERROR:') || upper.includes('LỖI:') || upper.includes('ILLEGAL SPREADSHEET')) {
              throw new Error(trimmed);
            }

            // Phát hiện trang lỗi HTML từ Google
            if (trimmed.includes('<!DOCTYPE html>') || trimmed.includes('<html')) {
              if (trimmed.includes('Không tìm thấy hàm tập lệnh')) {
                throw new Error('Google Apps Script chưa tìm thấy hàm doPost. Vui lòng kiểm tra lại triển khai.');
              }
              throw new Error('Google Apps Script trả về lỗi trang HTML. Vui lòng kiểm tra quyền truy cập Web App (Ai có quyền truy cập: Bất kỳ ai).');
            }

            // Kiểm tra các tín hiệu thành công
            if (upper.includes('SUCCESS') || upper.includes('THÀNH CÔNG') || upper.includes('OK') || upper.includes('#TET2026') || upper.includes('#TEST-2026')) {
              result = { status: 'success', message: trimmed };
            } else {
              throw new Error('Không thể xác nhận dữ liệu đã được lưu: ' + (trimmed.slice(0, 120) || 'Phản hồi trống'));
            }
          }
        }

        // Lưu vết chống trùng sau khi đã xác nhận lưu thành công
        try {
          localStorage.setItem(duplicateKey, Date.now().toString());
        } catch (e) {}

        // 10. BẮN SỰ KIỆN QUẢNG CÁO CHUYỂN ĐỔI (CONVERSION ADS PIXEL EVENTS)
        trackEvent('Purchase', {
          content_name: packages[currentPkg].name,
          content_category: 'Online Course',
          value: currentFinalTotal,
          currency: 'VND',
          order_code: orderCode,
          is_test: isTest,
          aff_id: GLOBAL_TRACKING.aff_id || 'direct'
        });
        trackEvent('Lead', {
          content_name: packages[currentPkg].name,
          value: currentFinalTotal,
          currency: 'VND',
          order_code: orderCode,
          phone: cleanPhone
        });

        // 11. CHUYỂN SANG MÀN HÌNH THÀNH CÔNG (SUCCESS SCREEN)
        setButtonLoading(false);
        const formBox = document.getElementById('checkout-form-box');
        const successBox = document.getElementById('checkout-success-box');

        if (formBox && successBox) {
          formBox.style.display = 'none';
          successBox.style.display = 'block';

          // Cập nhật UI Thành công theo TEST MODE hay THẬT
          if (successTestBadge) {
            if (isTest) successTestBadge.classList.remove('hidden');
            else successTestBadge.classList.add('hidden');
          }

          if (successTitle) {
            successTitle.textContent = isTest 
              ? 'GIẢ LẬP THANH TOÁN TEST THÀNH CÔNG!' 
              : 'ĐĂNG KÝ THÀNH CÔNG!';
          }

          // Hiển thị mã đơn hàng tương ứng
          const orderCodeBadge = successBox.querySelector('.font-mono strong');
          if (orderCodeBadge) {
            orderCodeBadge.textContent = orderCode;
          }
        }

      } catch (err) {
        setButtonLoading(false);
        console.error('Lỗi lưu Lead:', err);

        let errorDisplay = 'Không thể kết nối tới Google Sheet. ';
        if (err.name === 'AbortError') {
          errorDisplay += 'Yêu cầu bị quá thời gian (Timeout). ';
        } else if (err.message && err.message.includes('Failed to fetch')) {
          errorDisplay += 'Vui lòng kiểm tra lại đường truyền mạng hoặc cấu hình URL Web App Google Apps Script. ';
        } else {
          errorDisplay += `Chi tiết lỗi: <strong>${err.message || 'Lỗi kết nối'}</strong>. `;
        }
        errorDisplay += '<br>Vui lòng thử lại hoặc liên hệ hotline trợ giúp!';

        showError(errorDisplay);
      }
    });
  }
}

/* ==========================================================================
   6. FAQ ACCORDION
   ========================================================================== */
function initFaqAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const btn = item.querySelector('.faq-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const isActive = item.classList.contains('active');
      faqItems.forEach(other => {
        other.classList.remove('active');
        const icon = other.querySelector('.faq-icon');
        if (icon) icon.style.transform = 'rotate(0deg)';
      });

      if (!isActive) {
        item.classList.add('active');
        const icon = item.querySelector('.faq-icon');
        if (icon) icon.style.transform = 'rotate(180deg)';
      }
    });
  });
}

/* ==========================================================================
   7. STICKY NAVIGATION
   ========================================================================== */
function initStickyNav() {
  const nav = document.getElementById('main-nav');
  if (!nav) return;

  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      nav.classList.add('bg-zinc-950/90', 'backdrop-blur-md', 'border-b', 'border-white/10', 'py-3');
      nav.classList.remove('py-4');
    } else {
      nav.classList.remove('bg-zinc-950/90', 'backdrop-blur-md', 'border-b', 'border-white/10', 'py-3');
      nav.classList.add('py-4');
    }
  });
}

/* ==========================================================================
   8. STICKY BOTTOM MOBILE BAR
   ========================================================================== */
function initStickyBottomBar() {
  const bottomBar = document.getElementById('mobile-bottom-bar');
  if (!bottomBar) return;

  window.addEventListener('scroll', () => {
    if (window.scrollY > 500 && window.innerWidth < 1024) {
      bottomBar.classList.remove('translate-y-full');
      bottomBar.classList.add('translate-y-0');
    } else {
      bottomBar.classList.add('translate-y-full');
      bottomBar.classList.remove('translate-y-0');
    }
  });
}

/* ==========================================================================
   9. SOCIAL PROOF LIVE TOAST NOTIFICATIONS
   ========================================================================== */
function initSocialProofToasts() {
  const toast = document.getElementById('social-proof-toast');
  const toastText = document.getElementById('toast-text');
  const toastTime = document.getElementById('toast-time');
  if (!toast || !toastText) return;

  const sampleNotifications = [
    { name: 'Chị Mai Lan (Hà Nội)', action: 'vừa đăng ký Gói 28 Ngày Thực Chiến', time: '2 phút trước' },
    { name: 'Anh Hoàng Nam (TP.HCM)', action: 'vừa nhận ưu đãi Early Bird Tết', time: '5 phút trước' },
    { name: 'Chị Bích Trâm (Đà Nẵng)', action: 'vừa tham gia lộ trình 28 ngày', time: '1 phút trước' },
    { name: 'Anh Minh Trí (Hải Phòng)', action: 'vừa tham gia cùng Kane Huynh', time: '8 phút trước' },
    { name: 'Chị Thanh Hà (Cần Thơ)', action: 'vừa nhận trọn bộ 9 Bonus đón Tết', time: '3 phút trước' }
  ];

  let index = 0;

  function showToast() {
    const item = sampleNotifications[index];
    toastText.innerHTML = '<strong>' + item.name + '</strong> ' + item.action;
    if (toastTime) toastTime.textContent = item.time;

    toast.classList.remove('hidden', 'toast-slide-out');
    toast.classList.add('toast-slide-in');

    setTimeout(() => {
      toast.classList.remove('toast-slide-in');
      toast.classList.add('toast-slide-out');
      setTimeout(() => {
        toast.classList.add('hidden');
      }, 400);
    }, 4500);

    index = (index + 1) % sampleNotifications.length;
  }

  setTimeout(() => {
    showToast();
    setInterval(showToast, 22000);
  }, 6000);
}
