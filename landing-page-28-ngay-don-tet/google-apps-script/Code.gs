/**
 * ==============================================================================
 * GOOGLE APPS SCRIPT - LEAD, BIÊN LAI, EMAIL & TELEGRAM NOTIFICATION (V3.4)
 * Khóa học: 28 NGÀY XÂY KÊNH ĐÓN TẾT (Kane Huynh) - SunlandSG
 * ==============================================================================
 */

// 1. Tên Trang tính lưu trữ Lead
var SHEET_NAME = "Leads_28NgayTet";

// 2. Tên thư mục trên Google Drive để lưu ảnh/PDF biên lai chuyển khoản
var DRIVE_FOLDER_NAME = "BienLai_28NgayTet";

// 3. Email Quản trị viên nhận thông báo khi có đơn mới (phân tách bằng dấu phẩy)
var ADMIN_NOTIFICATION_EMAILS = "jinnie.sg.nguyen@gmail.com, Levan6591@gmail.com";

// 4. Cấu hình Telegram Bot nhận thông báo tức thì (Ting Ting khi có đơn mới)
var TELEGRAM_BOT_TOKEN = PropertiesService
  .getScriptProperties()
  .getProperty('TELEGRAM_BOT_TOKEN');
var TELEGRAM_CHAT_ID = "-5114464957";
var TELEGRAM_BOT_USERNAME = "AFFteam2Bot";

// 5. Hotline & Link hỗ trợ
var HOTLINE_PHONE = "0964.111.169";
var ZALO_LINK = "https://zalo.me/g/dzoiyii6tqilsoexl5fb";

// 6. Link Cổng Cộng Tác Viên (Affiliate Portal)
var AFFILIATE_PORTAL_URL = "http://localhost:8080/aff/";

/**
 * Xử lý yêu cầu POST khi học viên gửi form đăng ký từ Landing Page
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (lockError) {
    return createJsonResponse({
      ok: false,
      status: "error",
      message: "Hệ thống đang xử lý đơn hàng khác, vui lòng thử lại sau vài giây!"
    });
  }

  try {
    // 1. Đọc dữ liệu gửi lên
    var data = {};
    if (e && e.postData && e.postData.contents) {
      try {
        data = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        data = e.parameter || {};
      }
    } else if (e && e.parameter) {
      data = e.parameter;
    }

    // 2. Chống Bot Spam (Honeypot)
    if (data.honeypot || data.company) {
      return createJsonResponse({
        ok: true,
        status: "success",
        message: "Ghi nhận thành công"
      });
    }

    // 2.1 Xử lý đăng ký Cộng Tác Viên (Affiliate / CTV)
    if (data.type === "ctv") {
      var ssCtv = getTargetSpreadsheet();
      return handleCtvRegistration(ssCtv, data);
    }

    // 3. Chuẩn hóa dữ liệu học viên (Đã tinh gọn, bỏ trường trạng thái kênh thừa)
    var fullname = (data.fullname || data.name || data.fullName || data.hoten || "").toString().trim();
    var phone = (data.phone || data.phoneNumber || data.sdt || "").toString().trim();
    var email = (data.email || "").toString().trim();
    var facebook = (data.facebook || "").toString().trim();
    var disc = (data.disc || "").toString().trim();
    var referrer = (data.referrer || "").toString().trim();
    var affiliate = (data.affiliate || data.aff_id || data.ref || "").toString().trim();
    var note = (data.note || "").toString().trim();
    var amount = data.amount ? Number(data.amount) : 499000;
    var transferContent = (data.transferContent || ("XKDT " + phone)).toString().trim();
    var sourceUrl = (data.source || data.sourceUrl || "").toString().trim();
    var timestamp = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss");

    if (!fullname || !phone) {
      return createJsonResponse({
        ok: false,
        status: "error",
        message: "Vui lòng nhập đầy đủ Họ tên và Số điện thoại!"
      });
    }

    // 4. Xử lý lưu File Biên lai chuyển khoản lên Google Drive (nếu có tải lên)
    var receiptUrl = "Chưa tải lên";
    if (data.fileData && data.fileName) {
      try {
        receiptUrl = saveReceiptToDrive(data.fileName, data.fileData, data.mimeType, phone, fullname);
      } catch (fileErr) {
        Logger.log("Lỗi lưu biên lai Drive: " + fileErr.toString());
        receiptUrl = "Lỗi lưu file: " + fileErr.message;
      }
    }

    // 5. Kết nối hoặc Tự động khởi tạo Google Sheet
    var ss = getTargetSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
    }

    // 6. Cấu hình tiêu đề chuẩn 15 cột
    var headers = [
      "Thời Gian Đăng Ký",
      "Họ Và Tên",
      "Số Điện Thoại",
      "Email",
      "Facebook / Link Profile",
      "Nhóm Tính Cách DISC",
      "Tình Trạng Kênh",
      "Người Giới Thiệu (Nhập tay)",
      "Mã Affiliate / CTV (Link ?ref=)",
      "Học Phí Ghi Nhận (VNĐ)",
      "Cú Pháp Chuyển Khoản",
      "Link Biên Lai (Google Drive)",
      "Ghi Chú Học Viên",
      "Trạng Thái Đơn Hàng",
      "Trang Đăng Ký (URL)"
    ];

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setBackground("#18181b");
      headerRange.setFontColor("#fbbf24");
      headerRange.setFontWeight("bold");
      headerRange.setFontSize(10);
      sheet.setFrozenRows(1);
    }

    // 7. Ghi dòng dữ liệu mới vào Google Sheet
    var rowData = [
      timestamp,
      fullname,
      "'" + phone.replace(/[^0-9]/g, ""),
      email,
      facebook,
      disc,
      "", // Tình trạng kênh (đã bỏ)
      referrer,
      affiliate || "Trực tiếp",
      amount.toLocaleString("vi-VN") + "đ",
      transferContent,
      receiptUrl,
      note,
      "CHỜ ĐỐI SOÁT CHUYỂN KHOẢN",
      sourceUrl
    ];

    sheet.appendRow(rowData);
    var newRow = sheet.getLastRow();

    if (receiptUrl.indexOf("http") === 0) {
      sheet.getRange(newRow, 12).setFormula('=HYPERLINK("' + receiptUrl + '", "👉 Xem Biên Lai")');
    }

    // 8. Tra cứu thông tin Bạn làm chủ link AFF (Cộng tác viên)
    var affiliatePartner = findAffiliatePartner(ss, affiliate, referrer);

    // 8.1 Gửi Email thông báo Admin (Kane Huynh & Giang)
    try {
      sendAdminNotificationEmail({
        fullname: fullname,
        phone: phone,
        email: email,
        facebook: facebook,
        disc: disc,
        referrer: referrer,
        affiliate: affiliate,
        affiliatePartner: affiliatePartner,
        amount: amount,
        transferContent: transferContent,
        receiptUrl: receiptUrl,
        note: note,
        timestamp: timestamp
      });
    } catch (adminMailErr) {
      Logger.log("Lỗi gửi Email Admin: " + adminMailErr.toString());
    }

    // 8.2 Gửi Email thông báo đơn hàng mới cho Bạn làm chủ link AFF (Cộng tác viên)
    if (affiliatePartner && affiliatePartner.email && affiliatePartner.email.indexOf("@") !== -1) {
      try {
        var clientAffUrl = (data.affUrl || "").toString().trim();
        var baseLandingUrl = sourceUrl ? sourceUrl.split("?")[0].replace(/\/index\.html$/, "").replace(/\/+$/, "") : "";
        var ctvPortalUrl = clientAffUrl || (baseLandingUrl ? (baseLandingUrl + "/aff/") : AFFILIATE_PORTAL_URL);

        sendAffiliateNotificationEmail(affiliatePartner, {
          fullname: fullname,
          phone: phone,
          email: email,
          amount: amount,
          transferContent: transferContent,
          receiptUrl: receiptUrl,
          timestamp: timestamp,
          affiliate: affiliate || affiliatePartner.phone,
          affUrl: ctvPortalUrl
        });
        Logger.log("Đã gửi email thông báo có đơn mới cho Chủ link AFF: " + affiliatePartner.email);
      } catch (affMailErr) {
        Logger.log("Lỗi gửi Email cho Chủ link AFF: " + affMailErr.toString());
      }
    }

    // 9. Gửi Email chúc mừng cho học viên (CHỈ GỬI KHI ĐÃ TIẾP NHẬN ẢNH BIÊN LAI / UNC)
    var hasValidReceipt = receiptUrl && receiptUrl.indexOf("http") === 0;
    if (email && email.indexOf("@") !== -1 && hasValidReceipt) {
      try {
        var clientAffUrl = (data.affUrl || "").toString().trim();
        var baseLandingUrl = sourceUrl ? sourceUrl.split("?")[0].replace(/\/index\.html$/, "").replace(/\/+$/, "") : "";
        var studentAffUrl = clientAffUrl || (baseLandingUrl ? (baseLandingUrl + "/aff/") : AFFILIATE_PORTAL_URL);

        sendStudentConfirmationEmail({
          fullname: fullname,
          phone: phone,
          email: email,
          amount: amount,
          transferContent: transferContent,
          receiptUrl: receiptUrl,
          affUrl: studentAffUrl
        });
      } catch (stuMailErr) {
        Logger.log("Lỗi gửi Email học viên: " + stuMailErr.toString());
      }
    }

    // 10. Gửi thông báo tức thì vào Group Telegram (Ting ting)
    try {
      sendTelegramNotification({
        fullname: fullname,
        phone: phone,
        email: email,
        disc: disc,
        referrer: referrer,
        affiliate: affiliate,
        affiliatePartner: affiliatePartner,
        amount: amount,
        transferContent: transferContent,
        receiptUrl: receiptUrl,
        timestamp: timestamp
      });
    } catch (teleErr) {
      Logger.log("Lỗi gửi Telegram: " + teleErr.toString());
    }

    return createJsonResponse({
      ok: true,
      status: "success",
      message: "Đăng ký thành công!",
      orderId: "XKDT-" + phone.slice(-4),
      sheetUrl: ss.getUrl()
    });

  } catch (err) {
    return createJsonResponse({
      ok: false,
      status: "error",
      message: "Lỗi ghi nhận: " + err.toString()
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xử lý GET request từ trình duyệt (Kiểm tra trạng thái hệ thống)
 */
function doGet(e) {
  var ss = getTargetSpreadsheet();
  return createJsonResponse({
    ok: true,
    status: "active",
    course: "28 Ngày Xây Kênh Đón Tết - Kane Huynh",
    bot: TELEGRAM_BOT_USERNAME,
    sheetUrl: ss ? ss.getUrl() : "",
    timestamp: Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss")
  });
}

/**
 * Tự động tạo thư mục trên Google Drive và lưu ảnh/PDF biên lai
 */
function saveReceiptToDrive(fileName, base64Data, mimeType, phone, fullname) {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);

  var cleanName = "BienLai_" + phone.replace(/[^0-9]/g, "") + "_" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd_HHmmss");
  var extension = fileName.indexOf(".") !== -1 ? fileName.split(".").pop() : "jpg";
  var fullFileName = cleanName + "." + extension;

  var decodedBytes = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(decodedBytes, mimeType || "image/jpeg", fullFileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return file.getUrl();
}

/**
 * Tự động kết nối Google Sheet đang mở hoặc tạo mới nếu chưa có
 */
function getTargetSpreadsheet() {
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}

  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty("AUTO_MANAGED_SHEET_ID");
  if (cachedId) {
    try {
      var cachedSheet = SpreadsheetApp.openById(cachedId);
      if (cachedSheet) return cachedSheet;
    } catch (e) {}
  }

  var newSheet = SpreadsheetApp.create("HỌC VIÊN - 28 NGÀY XÂY KÊNH ĐÓN TẾT (KANE HUYNH)");
  props.setProperty("AUTO_MANAGED_SHEET_ID", newSheet.getId());
  return newSheet;
}

/**
 * Gửi Email thông báo Admin (Kane Huynh & Giang)
 */
function sendAdminNotificationEmail(info) {
  var emails = ADMIN_NOTIFICATION_EMAILS.split(",");
  var subject = "🔥 [ĐƠN HỌC MỚI] 28 Ngày Đón Tết - " + info.fullname + " (" + info.phone + ")";

  var htmlBody = ""
    + "<div style='font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;'>"
    + "  <div style='background: #b91c1c; padding: 20px; text-align: center; color: #ffffff;'>"
    + "    <h2 style='margin: 0; font-size: 20px;'>🎉 CÓ HỌC VIÊN MỚI ĐĂNG KÝ</h2>"
    + "    <p style='margin: 5px 0 0; opacity: 0.9; font-size: 14px;'>Khóa học: 28 Ngày Xây Kênh Đón Tết (Kane Huynh)</p>"
    + "  </div>"
    + "  <div style='padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;'>"
    + "    <table style='width: 100%; border-collapse: collapse;'>"
    + "      <tr><td style='padding: 8px 0; color: #64748b; width: 140px;'>Họ và tên:</td><td style='font-weight: bold; font-size: 15px;'>" + info.fullname + "</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Số điện thoại:</td><td style='font-weight: bold; color: #b91c1c; font-size: 15px;'>" + info.phone + "</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Email:</td><td>" + (info.email || "Không có") + "</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Facebook:</td><td>" + (info.facebook ? "<a href='" + info.facebook + "' target='_blank'>" + info.facebook + "</a>" : "Không có") + "</td></tr>"
    + (info.disc ? ("<tr><td style='padding: 8px 0; color: #64748b;'>Nhóm DISC:</td><td><strong style='background: #fef3c7; color: #b45309; padding: 2px 8px; border-radius: 4px;'>" + info.disc + "</strong></td></tr>") : "")
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Người giới thiệu:</td><td>" + (info.referrer || "Không có") + "</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Mã Affiliate:</td><td><strong style='color: #0284c7;'>" + (info.affiliate || "Trực tiếp") + "</strong>"
    + (info.affiliatePartner ? ("<br><span style='color: #16a34a; font-size: 12.5px;'>🤝 Chủ link AFF: <b>" + escapeHtml(info.affiliatePartner.name) + "</b> (" + escapeHtml(info.affiliatePartner.phone) + ") &bull; <i>Đã gửi mail báo đơn tới: " + escapeHtml(info.affiliatePartner.email) + "</i></span>") : "")
    + "</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Học phí:</td><td style='font-weight: bold; color: #16a34a; font-size: 16px;'>" + info.amount.toLocaleString("vi-VN") + "đ</td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Cú pháp CK:</td><td><code style='background: #f1f5f9; padding: 2px 6px; border-radius: 4px;'>" + info.transferContent + "</code></td></tr>"
    + "      <tr><td style='padding: 8px 0; color: #64748b;'>Ghi chú:</td><td>" + (info.note || "Không có") + "</td></tr>"
    + "    </table>"
    + (info.receiptUrl.indexOf("http") === 0
      ? "<div style='margin-top: 20px; text-align: center;'><a href='" + info.receiptUrl + "' target='_blank' style='display: inline-block; background: #b91c1c; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold;'>👉 Bấm Vào Đây Để Xem Ảnh Biên Lai</a></div>"
      : "<p style='color: #94a3b8; font-style: italic; margin-top: 15px;'>Học viên chưa đính kèm ảnh biên lai.</p>")
    + "  </div>"
    + "  <div style='background: #f8fafc; padding: 12px 24px; text-align: center; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0;'>"
    + "    Thời gian: " + info.timestamp + " | SunlandSG Real Estate Academy"
    + "  </div>"
    + "</div>";

  for (var i = 0; i < emails.length; i++) {
    var to = emails[i].trim();
    if (to && to.indexOf("@") !== -1) {
      try {
        sendEmailSafe(to, subject, htmlBody);
      } catch (e) {}
    }
  }
}

/**
 * Gửi Email chúc mừng học viên sau khi nhận được UNC
 * Kèm thông tin lớp, link nhóm Zalo và ĐẶC BIỆT: Link đăng ký Cộng tác viên (CTV) riêng
 */
function sendStudentConfirmationEmail(info) {
  var subject = "🎉 CHÚC MỪNG BẠN ĐÃ ĐĂNG KÝ THÀNH CÔNG • 28 Ngày Xây Kênh Đón Tết (Kane Huynh)";
  var affUrl = info.affUrl || AFFILIATE_PORTAL_URL;

  var htmlBody = ""
    + "<div style='font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);'>"
    + "  <div style='background: linear-gradient(135deg, #881337 0%, #b91c1c 50%, #991b1b 100%); padding: 26px 20px; text-align: center; color: #ffffff;'>"
    + "    <div style='font-size: 32px; margin-bottom: 6px;'>🎉</div>"
    + "    <h2 style='margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.02em;'>CHÚC MỪNG BẠN ĐÃ ĐĂNG KÝ THÀNH CÔNG!</h2>"
    + "    <p style='margin: 6px 0 0; opacity: 0.95; font-size: 14px;'>Khóa học: 28 Ngày Xây Kênh Đón Tết cùng Giảng viên Kane Huynh</p>"
    + "  </div>"
    + "  <div style='padding: 26px 22px; color: #1e293b; font-size: 14.5px; line-height: 1.65;'>"
    + "    <p style='margin-top:0'>Chào <strong>" + escapeHtml(info.fullname) + "</strong>,</p>"
    + "    <p>Ban tổ chức <strong>SunlandSG</strong> và Giảng viên <strong>Kane Huynh</strong> xin chúc mừng bạn đã chính thức ghi danh thành công! Hệ thống đã tiếp nhận <strong>Biên lai chuyển khoản (UNC)</strong> của bạn.</p>"
    + "    <p>Đội ngũ trợ giảng đang hoàn tất đối soát UNC và kích hoạt tài khoản học tập cho bạn.</p>"
    + "    <div style='background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 16px 18px; margin: 20px 0;'>"
    + "      <div style='font-weight: 700; color: #92400e; margin-bottom: 8px; font-size: 15px;'>📋 THÔNG TIN ĐƠN ĐĂNG KÝ ĐÃ XÁC NHẬN:</div>"
    + "      <p style='margin: 0 0 6px;'>📌 <strong>Khóa học:</strong> 28 Ngày Xây Kênh Đón Tết (Kane Huynh)</p>"
    + "      <p style='margin: 0 0 6px;'>📌 <strong>Lịch Khai Giảng:</strong> 19:30 · Thứ Bảy, ngày 12/12/2026</p>"
    + "      <p style='margin: 0 0 6px;'>📌 <strong>Học phí:</strong> <span style='color: #16a34a; font-weight: 700; font-size: 16px;'>" + info.amount.toLocaleString("vi-VN") + "đ</span></p>"
    + "      <p style='margin: 0 0 6px;'>📌 <strong>Cú pháp CK:</strong> <code style='background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-family: monospace;'>" + escapeHtml(info.transferContent) + "</code></p>"
    + "      <p style='margin: 0;'>📌 <strong>Biên lai (UNC):</strong> <span style='color: #16a34a; font-weight: 600;'>✅ Đã tải lên thành công</span></p>"
    + "    </div>"
    + "    <div style='background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin: 20px 0; text-align: center;'>"
    + "      <div style='font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 6px;'>👉 BƯỚC 1: THAM GIA NHÓM ZALO HỌC VIÊN VIP K01</div>"
    + "      <p style='font-size: 13.5px; color: #64748b; margin: 0 0 14px;'>Bấm nút bên dưới để vào nhóm nhận tài liệu & hướng dẫn chuẩn bị trước ngày khai giảng:</p>"
    + "      <a href='" + ZALO_LINK + "' target='_blank' style='display: inline-block; background: #0068FF; color: #ffffff; text-decoration: none; padding: 13px 26px; border-radius: 8px; font-weight: 700; font-size: 15px; box-shadow: 0 4px 12px rgba(0,104,255,0.25);'>💬 Bấm Vào Đây Để Vào Nhóm Zalo Học Viên</a>"
    + "    </div>"
    + "    <div style='background: linear-gradient(180deg, #faf5ff 0%, #f3e8ff 100%); border: 1.5px solid #d8b4fe; border-radius: 12px; padding: 20px; margin: 24px 0; text-align: center;'>"
    + "      <div style='display: inline-block; background: #7e22ce; color: #ffffff; font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 99px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;'>Đặc Quyền Dành Riêng Cho Học Viên</div>"
    + "      <h3 style='margin: 0 0 8px; font-size: 17px; color: #581c87; font-weight: 800;'>🤝 TRỞ THÀNH CỘNG TÁC VIÊN – NHẬN LINK GIỚI THIỆU RIÊNG</h3>"
    + "      <p style='font-size: 13.5px; color: #6b21a8; margin: 0 0 16px; line-height: 1.6;'>Bạn thấy khóa học thiết thực và muốn lan tỏa đến bạn bè, đồng nghiệp? Đăng ký trở thành Cộng tác viên (CTV) ngay để nhận <b>link giới thiệu mang mã riêng</b> và nhận hoa hồng hấp dẫn trên mỗi lượt học viên đăng ký thành công!</p>"
    + "      <div style='margin-bottom: 12px;'>"
    + "        <a href='" + affUrl + "' target='_blank' style='display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; padding: 13px 24px; border-radius: 8px; font-weight: 800; font-size: 15px; box-shadow: 0 4px 14px rgba(124,58,237,0.35);'>🤝 Trở thành cộng tác viên – nhận link giới thiệu riêng →</a>"
    + "      </div>"
    + "      <div style='font-size: 12px; color: #7e22ce;'>Link cổng CTV: <a href='" + affUrl + "' target='_blank' style='color: #6d28d9; word-break: break-all; font-weight: 600;'>" + affUrl + "</a></div>"
    + "    </div>"
    + "    <p style='font-size: 13px; color: #64748b; margin-top: 20px;'>Mọi thắc mắc hoặc cần hỗ trợ gấp, vui lòng liên hệ Ban tổ chức qua Hotline/Zalo: <a href='tel:0964111169' style='color:#b91c1c; font-weight: 700; text-decoration: none;'><strong>" + HOTLINE_PHONE + "</strong></a> hoặc Zalo: <a href='https://zalo.me/0964111169' style='color:#0068FF; font-weight: 700;'>0964.111.169</a>.</p>"
    + "  </div>"
    + "  <div style='background: #f8fafc; padding: 14px 20px; text-align: center; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0;'>"
    + "    © SunlandSG • Đơn vị đào tạo Bất Động Sản &amp; Xây Dựng Thương Hiệu Cá Nhân Thực Chiến (Since 2009)"
    + "  </div>"
    + "</div>";

  sendEmailSafe(info.email, subject, htmlBody);
}

/**
 * Gửi thông báo tức thì vào Telegram Group ("Ting Ting")
 */
function sendTelegramNotification(info) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;

  var text = "🔥 <b>ĐƠN HỌC VIÊN MỚI - 28 NGÀY ĐÓN TẾT</b>\n"
    + "━━━━━━━━━━━━━━━━━━━\n"
    + "👤 <b>Học viên:</b> " + escapeHtml(info.fullname) + "\n"
    + "📞 <b>Điện thoại:</b> <code>" + escapeHtml(info.phone) + "</code>\n"
    + "📧 <b>Email:</b> " + (info.email ? escapeHtml(info.email) : "<i>Không có</i>") + "\n"
    + (info.disc ? ("🎯 <b>Nhóm DISC:</b> <b>" + escapeHtml(info.disc) + "</b>\n") : "")
    + "💰 <b>Học phí:</b> <b>" + info.amount.toLocaleString("vi-VN") + "đ</b>\n"
    + "📝 <b>Cú pháp CK:</b> <code>" + escapeHtml(info.transferContent) + "</code>\n"
    + (info.affiliatePartner ? ("🤝 <b>Chủ link AFF:</b> " + escapeHtml(info.affiliatePartner.name) + " (<code>" + escapeHtml(info.affiliatePartner.phone) + "</code>) ➔ <i>Đã gửi email báo đơn cho CTV</i>\n") : (info.affiliate ? ("🤝 <b>Mã Affiliate:</b> <code>" + escapeHtml(info.affiliate) + "</code>\n") : ""))
    + (info.referrer ? ("🗣 <b>Người giới thiệu:</b> " + escapeHtml(info.referrer) + "\n") : "")
    + "━━━━━━━━━━━━━━━━━━━\n"
    + (info.receiptUrl.indexOf("http") === 0 ? ("🧾 <b>Biên lai:</b> <a href='" + info.receiptUrl + "'>Xem ảnh chuyển khoản</a>\n") : "⚠️ <i>Học viên chưa up ảnh biên lai</i>\n")
    + "⏰ <b>Thời gian:</b> " + info.timestamp;

  var url = "https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/sendMessage";
  var payload = {
    chat_id: TELEGRAM_CHAT_ID,
    text: text,
    parse_mode: "HTML",
    disable_web_page_preview: false
  };

  UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
}

function escapeHtml(text) {
  if (!text) return "";
  return text
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Xử lý đăng ký Cộng Tác Viên (Affiliate / CTV)
 */
function handleCtvRegistration(ss, data) {
  var ctvSheetName = "CTV";
  var sheet = ss.getSheetByName(ctvSheetName);
  if (!sheet) {
    sheet = ss.insertSheet(ctvSheetName);
  }

  var headers = [
    "Thời Gian Đăng Ký",
    "Họ Và Tên",
    "Số Điện Thoại (Mã CTV)",
    "Số Zalo / Liên Hệ",
    "Email",
    "Ngân Hàng",
    "Số Tài Khoản",
    "Tên Chủ Tài Khoản",
    "Link Giới Thiệu Riêng"
  ];

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground("#18181b");
    headerRange.setFontColor("#fbbf24");
    headerRange.setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  var timestamp = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss");
  var fullname = (data.fullname || "").toString().trim();
  var phone = (data.phone || "").toString().trim();
  var email = (data.email || "").toString().trim();
  var contact = (data.contact || "").toString().trim();
  var bank = (data.bank || "").toString().trim();
  var bankAcc = (data.bankAcc || "").toString().trim();
  var bankName = (data.bankName || "").toString().trim();
  var link = (data.link || "").toString().trim();

  // Kiểm tra xem CTV đã tồn tại chưa
  var existed = false;
  var dataValues = sheet.getDataRange().getValues();
  for (var i = 1; i < dataValues.length; i++) {
    if (dataValues[i][2] && dataValues[i][2].toString().replace(/\D/g, "") === phone.replace(/\D/g, "")) {
      existed = true;
      break;
    }
  }

  if (!existed) {
    sheet.appendRow([
      timestamp,
      fullname,
      "'" + phone,
      contact,
      email,
      bank,
      "'" + bankAcc,
      bankName,
      link
    ]);
  }

  // Báo Telegram tức thì vào nhóm
  try {
    if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
      var text = "🤝 <b>CỘNG TÁC VIÊN MỚI ĐĂNG KÝ (AFFILIATE)</b>\n"
        + "━━━━━━━━━━━━━━━━━━━\n"
        + "👤 <b>Họ tên:</b> " + escapeHtml(fullname) + (existed ? " <i>(Đã có tài khoản - Lấy lại link)</i>" : "") + "\n"
        + "📞 <b>Mã CTV (SĐT):</b> <code>" + escapeHtml(phone) + "</code>\n"
        + "💬 <b>Liên hệ:</b> " + escapeHtml(contact) + "\n"
        + "📧 <b>Email:</b> " + (email ? escapeHtml(email) : "<i>Không có</i>") + "\n"
        + "💳 <b>TK nhận hoa hồng:</b> " + escapeHtml(bank) + " - <code>" + escapeHtml(bankAcc) + "</code> (" + escapeHtml(bankName) + ")\n"
        + "🔗 <b>Link giới thiệu riêng:</b> <a href='" + escapeHtml(link) + "'>" + escapeHtml(link) + "</a>\n"
        + "━━━━━━━━━━━━━━━━━━━\n"
        + "⏰ <b>Thời gian:</b> " + timestamp;

      var url = "https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/sendMessage";
      UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: text, parse_mode: "HTML", disable_web_page_preview: true }),
        muteHttpExceptions: true
      });
    }
  } catch(e) {}

  return createJsonResponse({
    ok: true,
    status: "success",
    message: "Đăng ký CTV thành công!",
    existed: existed
  });
}

/**
 * HÀM CHẠY THỬ ĐỂ KÍCH HOẠT QUYỀN GỬI EMAIL VÀ TEST GMAIL CỦA GIANG
 */
function testSendEmail() {
  var myEmail = "jinnie.sg.nguyen@gmail.com";
  var subject = "🔥 [TEST THÀNH CÔNG] Hệ thống gửi mail tự động 28 Ngày Đón Tết";
  var body = "<div style='font-family:sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:12px;max-width:500px'>"
    + "<h2 style='color:#16a34a;margin-top:0'>🎉 KÍCH HOẠT EMAIL THÀNH CÔNG!</h2>"
    + "<p>Chào Giang, email này xác nhận tài khoản Google của Giang đã cấp quyền gửi thư tự động thành công 100%.</p>"
    + "<p>Từ bây giờ, mỗi khi học viên đăng ký trên web, Giang sẽ nhận được email thông báo đơn mới ngay lập tức!</p>"
    + "<hr style='border:none;border-top:1px solid #e2e8f0;margin:15px 0'>"
    + "<p style='color:#64748b;font-size:12px'>Hệ thống SunlandSG - 28 Ngày Xây Kênh Đón Tết</p>"
    + "</div>";

  sendEmailSafe(myEmail, subject, body);
  Logger.log("Đã kích hoạt và gửi email thành công tới: " + myEmail);
}

/**
 * Hàm gửi email an toàn: có plainText body dự phòng bắt buộc của Google
 */
function sendEmailSafe(to, subject, htmlBody) {
  var plainText = "Vui lòng mở ứng dụng hoặc trình duyệt hỗ trợ HTML để xem đầy đủ nội dung thư xác nhận này.";
  try {
    MailApp.sendEmail({
      to: to,
      subject: subject,
      body: plainText,
      htmlBody: htmlBody
    });
    return true;
  } catch (err1) {
    Logger.log("Thử GmailApp do MailApp báo: " + err1.toString());
    try {
      GmailApp.sendEmail(to, subject, plainText, {
        htmlBody: htmlBody
      });
      return true;
    } catch (err2) {
      Logger.log("Lỗi gửi mail cả 2 cách: " + err2.toString());
      return false;
    }
  }
}

/**
 * HÀM TEST GỬI THỬ EMAIL CHÚC MỪNG HỌC VIÊN CÓ NÚT CTV
 * (Chọn hàm này trên Apps Script rồi bấm Run để kiểm tra giao diện thư gửi về hòm mail)
 */
function testStudentEmail() {
  sendStudentConfirmationEmail({
    fullname: "Nguyễn Thị Giang (Học viên)",
    phone: "0964111169",
    email: "jinnie.sg.nguyen@gmail.com",
    amount: 499000,
    transferContent: "XKDT 0964111169",
    receiptUrl: "https://drive.google.com/test_bien_lai",
    affUrl: "http://localhost:8080/aff/"
  });
  Logger.log("Đã gửi thử email chúc mừng kèm nút CTV tới jinnie.sg.nguyen@gmail.com");
}


/**
 * Tra cứu thông tin Bạn làm chủ link AFF (Cộng tác viên) trong Sheet "CTV"
 */
function findAffiliatePartner(ss, affiliateCode, referrerText) {
  if (!ss) return null;
  var ctvSheet = ss.getSheetByName("CTV");
  
  var cleanAff = (affiliateCode || "").toString().trim();
  var cleanRef = (referrerText || "").toString().trim();

  // 1. Trích xuất số điện thoại (10 số)
  var affDigits = cleanAff.replace(/\D/g, "");
  var refDigitsMatch = cleanRef.match(/0\d{9}/);
  var refDigits = refDigitsMatch ? refDigitsMatch[0] : "";

  // 2. Trích xuất email ứng viên
  var affEmailMatch = cleanAff.match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
  var refEmailMatch = cleanRef.match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
  var candidateEmail = affEmailMatch ? affEmailMatch[0] : (refEmailMatch ? refEmailMatch[0] : "");

  if (ctvSheet && ctvSheet.getLastRow() >= 2) {
    var values = ctvSheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var ctvName = (row[1] || "").toString().trim();
      var ctvPhone = (row[2] || "").toString().replace(/\D/g, "");
      var ctvEmail = (row[4] || "").toString().trim();
      var ctvBank = (row[5] || "").toString().trim();
      var ctvBankAcc = (row[6] || "").toString().trim();
      var ctvBankName = (row[7] || "").toString().trim();

      // So khớp theo SĐT (mã CTV)
      var matchByPhone = (affDigits && ctvPhone && (ctvPhone === affDigits || ctvPhone.slice(-9) === affDigits.slice(-9)))
                      || (refDigits && ctvPhone && (ctvPhone === refDigits || ctvPhone.slice(-9) === refDigits.slice(-9)));

      // So khớp theo Email
      var matchByEmail = candidateEmail && ctvEmail && (candidateEmail.toLowerCase() === ctvEmail.toLowerCase());

      // So khớp theo Tên nếu người giới thiệu nhập đúng tên CTV
      var matchByName = cleanRef && ctvName && cleanRef.toLowerCase() === ctvName.toLowerCase();

      if (matchByPhone || matchByEmail || matchByName) {
        return {
          found: true,
          name: ctvName || "Cộng Tác Viên",
          phone: row[2] ? row[2].toString().trim() : (affDigits || refDigits),
          email: ctvEmail || candidateEmail,
          bank: ctvBank,
          bankAcc: ctvBankAcc,
          bankName: ctvBankName
        };
      }
    }
  }

  // Nếu không tìm thấy trong sheet CTV nhưng có email từ ref/referrer
  if (candidateEmail) {
    return {
      found: false,
      name: cleanRef || "Cộng Tác Viên",
      phone: affDigits || refDigits,
      email: candidateEmail,
      bank: "",
      bankAcc: "",
      bankName: ""
    };
  }

  return null;
}

/**
 * Gửi Email thông báo có đơn hàng mới cho Bạn làm chủ link AFF (Cộng tác viên)
 */
function sendAffiliateNotificationEmail(partner, orderInfo) {
  if (!partner || !partner.email || partner.email.indexOf("@") === -1) {
    Logger.log("Không có email CTV để gửi thông báo đơn mới.");
    return false;
  }

  var subject = "🎉 [ĐƠN HÀNG MỚI] Bạn vừa có 1 khách đăng ký thành công qua Link Giới Thiệu (28 Ngày Đón Tết)!";
  var affPortalUrl = orderInfo.affUrl || AFFILIATE_PORTAL_URL;

  var htmlBody = ""
    + "<div style='font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);'>"
    + "  <div style='background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 50%, #6366f1 100%); padding: 26px 20px; text-align: center; color: #ffffff;'>"
    + "    <div style='font-size: 32px; margin-bottom: 6px;'>🎉</div>"
    + "    <div style='display: inline-block; padding: 3px 12px; background: rgba(255,255,255,0.2); border-radius: 99px; font-size: 11.5px; font-weight: 800; letter-spacing: 0.05em; margin-bottom: 8px;'>THÔNG BÁO HOA HỒNG AFFILIATE</div>"
    + "    <h2 style='margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.02em;'>BẠN VỪA CÓ 1 ĐƠN HÀNG MỚI!</h2>"
    + "    <p style='margin: 6px 0 0; opacity: 0.95; font-size: 14px;'>Khóa học: 28 Ngày Xây Kênh Đón Tết (Kane Huynh)</p>"
    + "  </div>"
    + "  <div style='padding: 26px 22px; color: #1e293b; font-size: 14.5px; line-height: 1.65;'>"
    + "    <p style='margin-top:0'>Chào <strong>" + escapeHtml(partner.name) + "</strong>,</p>"
    + "    <p>Tin vui từ hệ thống <strong>SunlandSG</strong>! Vừa có một học viên đăng ký tham gia khóa học thông qua <strong>Link giới thiệu (Affiliate)</strong> của bạn:</p>"
    + "    <div style='background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 20px 0;'>"
    + "      <div style='font-weight: 800; color: #4338ca; margin-bottom: 12px; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;'>📋 CHI TIẾT ĐƠN HÀNG ĐƯỢC GHI NHẬN CHO BẠN:</div>"
    + "      <table style='width: 100%; border-collapse: collapse; font-size: 14px;'>"
    + "        <tr><td style='padding: 6px 0; color: #64748b; width: 150px;'>👤 Học viên:</td><td style='font-weight: bold; color: #0f172a;'>" + escapeHtml(orderInfo.fullname) + "</td></tr>"
    + "        <tr><td style='padding: 6px 0; color: #64748b;'>📞 Số điện thoại:</td><td style='font-weight: bold; color: #4338ca; font-family: monospace;'>" + escapeHtml(orderInfo.phone) + "</td></tr>"
    + "        <tr><td style='padding: 6px 0; color: #64748b;'>💰 Học phí đăng ký:</td><td style='font-weight: bold; color: #16a34a; font-size: 15px;'>" + orderInfo.amount.toLocaleString("vi-VN") + "đ</td></tr>"
    + "        <tr><td style='padding: 6px 0; color: #64748b;'>🧾 Tình trạng biên lai:</td><td>" + (orderInfo.receiptUrl && orderInfo.receiptUrl.indexOf("http") === 0 ? "<span style='color: #16a34a; font-weight: 700;'>✅ Đã tiếp nhận ảnh UNC (Đang đối soát)</span>" : "<span style='color: #f59e0b; font-weight: 700;'>⏳ Chờ bổ sung biên lai</span>") + "</td></tr>"
    + "        <tr><td style='padding: 6px 0; color: #64748b;'>⏰ Thời gian đăng ký:</td><td style='color: #64748b;'>" + orderInfo.timestamp + "</td></tr>"
    + "        <tr><td style='padding: 6px 0; color: #64748b;'>🤝 Mã CTV của bạn:</td><td><code style='background: #e0e7ff; color: #3730a3; padding: 2px 8px; border-radius: 4px; font-weight: bold;'>" + escapeHtml(partner.phone || orderInfo.affiliate) + "</code></td></tr>"
    + "      </table>"
    + "    </div>"
    + "    <div style='background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 16px 18px; margin: 20px 0;'>"
    + "      <div style='font-weight: 800; color: #92400e; margin-bottom: 6px; font-size: 14.5px;'>💰 CHÍNH SÁCH HOA HỒNG BẬC THANG LŨY TIẾN:</div>"
    + "      <p style='margin: 0 0 6px; font-size: 13.5px; color: #78350f;'>• <strong>Học viên 1 – 3:</strong> Hoa hồng <strong>30%</strong> (149.700đ / đơn)</p>"
    + "      <p style='margin: 0 0 6px; font-size: 13.5px; color: #78350f;'>• <strong>Học viên 4 – 6:</strong> Hoa hồng <strong>50%</strong> (249.500đ / đơn)</p>"
    + "      <p style='margin: 0 0 6px; font-size: 13.5px; color: #78350f;'>• <strong>Học viên 7 – 10:</strong> Hoa hồng <strong>70%</strong> (349.300đ / đơn)</p>"
    + "      <p style='margin: 0; font-size: 13.5px; color: #78350f;'>• <strong>Từ học viên thứ 11:</strong> Hoa hồng <strong>80%</strong> (399.200đ / đơn)</p>"
    + (partner.bank && partner.bankAcc ? ("<p style='margin: 10px 0 0; padding-top: 8px; border-top: 1px dashed #fcd34d; font-size: 13px; color: #92400e;'>💳 <strong>Tài khoản nhận hoa hồng:</strong> " + escapeHtml(partner.bank) + " - <code>" + escapeHtml(partner.bankAcc) + "</code> (" + escapeHtml(partner.bankName) + ")</p>") : "")
    + "    </div>"
    + "    <p style='font-size: 14px; color: #475569;'>Hoa hồng sẽ được Ban tổ chức SunlandSG tổng hợp và chuyển khoản trực tiếp cho bạn sau khi đơn hàng được đối soát thành công.</p>"
    + "    <div style='text-align: center; margin: 24px 0 10px;'>"
    + "      <a href='" + affPortalUrl + "' target='_blank' style='display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; padding: 13px 26px; border-radius: 10px; font-weight: 800; font-size: 15px; box-shadow: 0 4px 14px rgba(79,70,229,0.35);'>🔗 Mở Cổng CTV Để Lấy Thêm Link Giới Thiệu →</a>"
    + "    </div>"
    + "    <p style='font-size: 13px; color: #64748b; margin-top: 22px; text-align: center;'>Cần hỗ trợ về chính sách CTV hoặc đối soát hoa hồng, liên hệ Hotline/Zalo: <a href='tel:0964111169' style='color:#4f46e5; font-weight: 700; text-decoration: none;'><strong>" + HOTLINE_PHONE + "</strong></a>.</p>"
    + "  </div>"
    + "  <div style='background: #f8fafc; padding: 14px 20px; text-align: center; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0;'>"
    + "    © SunlandSG • Hệ Thống Affiliate Khóa Học Thực Chiến 28 Ngày Đón Tết (Since 2009)"
    + "  </div>"
    + "</div>";

  return sendEmailSafe(partner.email, subject, htmlBody);
}

/**
 * HÀM TEST GỬI THỬ EMAIL THÔNG BÁO ĐƠN HÀNG MỚI CHO CHỦ LINK AFF
 * (Chạy hàm này trên Google Apps Script để nhận mail test gửi về hòm thư của Giang)
 */
function testAffiliateNotificationEmail() {
  var testPartner = {
    name: "Nguyễn Thị Giang (Chủ Link AFF)",
    phone: "0964111169",
    email: "jinnie.sg.nguyen@gmail.com",
    bank: "ACB (Á Châu)",
    bankAcc: "68776688",
    bankName: "NGUYEN THI GIANG"
  };
  var testOrder = {
    fullname: "Trần Văn Khách (Học viên mới)",
    phone: "0912345678",
    amount: 499000,
    receiptUrl: "https://drive.google.com/test_bien_lai",
    timestamp: Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss"),
    affiliate: "0964111169",
    affUrl: AFFILIATE_PORTAL_URL
  };
  sendAffiliateNotificationEmail(testPartner, testOrder);
  Logger.log("Đã gửi thử email thông báo đơn mới tới Chủ link AFF: " + testPartner.email);
}
