// Header + footer data for VI/EN, extracted verbatim from backcom.io (2026-12-01). OWNER: T0-foundation.
// Icons are the source's inline SVGs. /go/* redirect links are resolved to their real targets.
import { isHiddenHref, isSupported, venueOf, kindSupported } from '../config/brokers.mjs';
import { SOCIALS, SHOW_EA } from '../config/brand.mjs';

export const NAV = {
 "vi": {
  "logoAlt": "Backcom.io – Nền Tảng Hoàn Phí Giao Dịch Crypto & Forex",
  "themeLabel": "Đổi chế độ sáng/tối",
  "langLabel": "Ngôn ngữ: Tiếng Việt",
  "login": {
   "label": "Đăng Nhập",
   "href": "/vi/app/login"
  },
  "menuLabel": "Menu",
  "bar": [
   {
    "type": "link",
    "label": "Trang Chủ",
    "href": "/vi"
   },
   {
    "type": "mega",
    "label": "Backcom",
    "cols": 1,
    "items": [
     {
      "kind": "mi",
      "href": "/vi/exchange",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><circle cx=\"12\" cy=\"12\" r=\"8.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M10 8h3a2 2 0 0 1 0 4h-3m0 0h3.5a2 2 0 0 1 0 4H10m0-8v8m1-9.5V8m0 8v1.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Crypto",
      "desc": "Tổng hợp sàn Crypto hoàn phí",
      "sub": "crypto"
     },
     {
      "kind": "mi",
      "href": "/vi/broker",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 4v16h16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M7 15l3.5-4 3 2.5L19 7.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"19\" cy=\"7.5\" r=\"1.6\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Forex",
      "desc": "Tổng hợp sàn Forex hoàn phí",
      "sub": "forex"
     },
     {
      "kind": "mi",
      "href": "/vi/vip",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M6 4h12l3 5-9 11L3 9l3-5Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M3 9h18l-3-5H6L3 9Z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "VIP Program",
      "desc": "Ưu đãi dành cho Whale / VIP"
     },
     {
      "kind": "mi",
      "href": "/vi/bonus",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 12v8h14v-8M12 12v8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M4 8.5h16V12H4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M12 8.5S10.5 4 8 5s.5 3.5 4 3.5Zm0 0S13.5 4 16 5s-.5 3.5-4 3.5Z\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Chương Trình Khuyến Mãi",
      "desc": "Ưu đãi & bonus từ các sàn đối tác"
     }
    ],
    "subs": [
     {
      "key": "forex",
      "heading": "Forex",
      "links": [
       {
        "label": "Exness",
        "href": "/vi/broker/exness",
        "img": "/assets/img/brand/brokers/exness.webp"
       },
       {
        "label": "XM",
        "href": "/vi/broker/xm",
        "img": "/assets/img/brand/brokers/xm.webp"
       },
       {
        "label": "Vantage",
        "href": "/vi/broker/vantage",
        "img": "/assets/img/brand/brokers/vantage.webp"
       },
       {
        "label": "HFM",
        "href": "/vi/broker/hfm",
        "img": "/assets/img/brand/brokers/hfm.webp"
       },
       {
        "label": "EC Markets",
        "href": "/vi/broker/ecmarkets",
        "img": "/assets/img/brand/brokers/ecmarkets.webp"
       },
       {
        "label": "IC Markets",
        "href": "/vi/broker/icmarkets",
        "img": "/assets/img/brand/brokers/icmarkets.webp"
       },
       {
        "label": "VT Markets",
        "href": "/vi/broker/vtmarkets",
        "img": "/assets/img/brand/brokers/vtmarkets.webp"
       },
       {
        "label": "Ultima Markets",
        "href": "/vi/broker/ultima",
        "img": "/assets/img/brand/brokers/ultima.webp"
       },
       {
        "label": "Tickmill",
        "href": "/vi/broker/tickmill",
        "img": "/assets/img/brand/brokers/tickmill.webp"
       },
       {
        "label": "TMGM",
        "href": "/vi/broker/tmgm",
        "img": "/assets/img/brand/brokers/tmgm.webp"
       }
      ],
      "all": {
       "label": "Tổng hợp sàn Forex hoàn phí",
       "href": "/vi/broker"
      }
     },
     {
      "key": "crypto",
      "heading": "Crypto",
      "links": [],
      "notice": {
       "icon": "<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"></circle><path d=\"M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18\"></path></svg>",
       "title": "Không Khả Dụng Bằng Tiếng Việt",
       "text": "Nội dung sàn Crypto chỉ có ở bản tiếng Anh, dành cho người dùng ngoài Việt Nam.",
       "cta": {
        "label": "Chuyển Sang Tiếng Anh",
        "href": "/en/exchange"
       }
      }
     }
    ]
   },
   {
    "type": "mega",
    "label": "Sản Phẩm",
    "cols": 2,
    "items": [
     {
      "kind": "mg",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M16.5 16.5 21 21\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"10.5\" cy=\"10.5\" r=\"7\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"m8 10.5 2 2 3.5-3.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Check Backcom",
      "desc": "Tra cứu hoàn phí Exness, XM, Vantage",
      "chips": [
       {
        "label": "Exness",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=exness",
        "rel": null
       },
       {
        "label": "XM",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=xm",
        "rel": null
       },
       {
        "label": "Vantage",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=vantage",
        "rel": null
       },
       {
        "label": "HFM",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=hfm",
        "rel": null
       }
      ],
      "span2": true
     },
     {
      "kind": "mg",
      "icon": "<svg viewBox=\"0 0 64 64\" width=\"22\" height=\"22\" aria-hidden=\"true\"><g fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.5 10.5V54\"></path><path stroke-linecap=\"butt\" d=\"M20.34 44.79A14 14 0 1 0 37.38 26.54\"></path></g><path fill=\"var(--color-accent)\" stroke=\"var(--color-accent)\" stroke-width=\"2\" stroke-linejoin=\"round\" d=\"M39.07 17.69L27.46 24.07L34.71 35.15Z\"></path></svg>",
      "title": "Backcom App",
      "desc": "Theo dõi hoàn phí realtime trên web",
      "chips": [
       {
        "label": "App",
        "href": "/vi/app",
        "rel": "noopener noreferrer"
       }
      ],
      "span2": true
     },
     {
      "kind": "mi",
      "href": "/vi/copy-trading",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 15V5h10\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M9 9h10v10H9z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Copy Trading",
      "badge": "Soon",
      "desc": "Sao chép giao dịch, vẫn nhận backcom"
     },
     {
      "kind": "mi",
      "href": "/vi/lamboea",
      "icon": "<svg viewBox=\"0 0 690.9 762\" width=\"20\" height=\"22\"><defs><linearGradient id=\"bc-ni-lambo\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0.18\" stop-color=\"var(--color-accent)\"></stop><stop offset=\"0.85\" stop-color=\"var(--color-nav)\"></stop></linearGradient></defs><g fill=\"url(#bc-ni-lambo)\"><path d=\"M178.9 0L396.9 0L690.9 313Q593.9 411.5 508.9 480L477.9 448L517.9 352Z\"></path><path d=\"M84 257L269.9 257L484.9 486Q440.4 533 313.9 632L293.9 607L330.9 517Z\"></path><path d=\"M0 476L132.9 476L283.9 633Q222.4 688.5 118.9 762L163.9 651Z\"></path></g></svg>",
      "title": "Nam Anh EA",
      "badge": "Mới",
      "desc": "App MT5 cho Windows: hoàn phí, vào lệnh, bot, phanh rủi ro"
     }
    ]
   },
   {
    "type": "mega",
    "label": "Công Cụ",
    "cols": 2,
    "items": [
     {
      "kind": "mi",
      "href": "/vi/tools/kiem-tra-tai-khoan",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6l-7-3Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"m8.8 12 2.2 2.2 4.2-4.4\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Kiểm Tra Tài Khoản",
      "desc": "Tài khoản sàn đã về Backcom.io chưa?",
      "span2": true
     },
     {
      "kind": "mi",
      "href": "/vi/tools/gio-giao-dich-forex",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><circle cx=\"12\" cy=\"12\" r=\"8.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M12 7v5l3.5 2\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"12\" cy=\"12\" r=\"1.3\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Giờ Giao Dịch Forex"
     },
     {
      "kind": "mi",
      "href": "/vi/tools/position-size-calculator",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3ZM8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M8 6h8v3.5H8z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Tính Khối Lượng Vào Lệnh"
     },
     {
      "kind": "mi",
      "href": "/vi/tools/economic-calendar",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 3v4m8-4v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v4H4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"15.5\" cy=\"15\" r=\"1.5\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Lịch Kinh Tế"
     },
     {
      "kind": "mi",
      "href": "/vi/tools/candlestick-patterns",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M7 4v3m0 10v3M5 7h4v10H5z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M17 3v4m0 9v4\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M15 7h4v9h-4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Mô Hình Nến Nhật"
     },
     {
      "kind": "mi",
      "href": "/vi/tools/chi-so-so-hai-tham-lam",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 16a8 8 0 0 1 16 0\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M12 16l4.5-5.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"12\" cy=\"16\" r=\"1.6\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Chỉ Số Sợ Hãi Và Tham Lam"
     },
     {
      "kind": "mi",
      "href": "/vi/so-sanh-hoan-phi-cac-san",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 20v-8m7 8V8M3 20h18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M17 20V4.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "So Sánh Hoàn Phí Các Sàn"
     }
    ]
   },
   {
    "type": "link",
    "label": "Blog",
    "href": "/vi/blog"
   },
   {
    "type": "mega",
    "label": "Liên Hệ",
    "cols": 2,
    "items": [
     {
      "kind": "mi",
      "href": "/vi/contact-us",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 6h16v12H4z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"m4 6 8 7 8-7\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Liên Hệ",
      "desc": "Kênh hỗ trợ Backcom.io"
     },
     {
      "kind": "mi",
      "href": "/vi/partner",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a5.5 5.5 0 0 1 11 0\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"16\" cy=\"8\" r=\"3\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M13.5 14.6A5.5 5.5 0 0 1 21 20\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Trở Thành Đối Tác",
      "desc": "Hợp tác cùng Backcom.io"
     }
    ]
   }
  ],
  "drawer": [
   {
    "type": "link",
    "label": "Trang Chủ",
    "href": "/vi"
   },
   {
    "type": "sec",
    "label": "Backcom",
    "items": [
     {
      "kind": "link",
      "href": "/vi/exchange",
      "title": "Crypto",
      "desc": "Tổng hợp sàn Crypto hoàn phí"
     },
     {
      "kind": "link",
      "href": "/vi/broker",
      "title": "Forex",
      "desc": "Tổng hợp sàn Forex hoàn phí"
     },
     {
      "kind": "link",
      "href": "/vi/vip",
      "title": "VIP Program",
      "desc": "Ưu đãi dành cho Whale / VIP"
     },
     {
      "kind": "link",
      "href": "/vi/bonus",
      "title": "Chương Trình Khuyến Mãi",
      "desc": "Ưu đãi & bonus từ các sàn đối tác"
     }
    ]
   },
   {
    "type": "sec",
    "label": "Sản Phẩm",
    "items": [
     {
      "kind": "group",
      "title": "Check Backcom",
      "desc": "Tra cứu hoàn phí Exness, XM, Vantage",
      "chips": [
       {
        "label": "Exness",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=exness",
        "rel": null
       },
       {
        "label": "XM",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=xm",
        "rel": null
       },
       {
        "label": "Vantage",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=vantage",
        "rel": null
       },
       {
        "label": "HFM",
        "href": "/vi/tools/kiem-tra-tai-khoan?san=hfm",
        "rel": null
       }
      ]
     },
     {
      "kind": "group",
      "title": "Backcom App",
      "desc": "Theo dõi hoàn phí realtime trên web",
      "chips": [
       {
        "label": "App",
        "href": "/vi/app",
        "rel": "noopener noreferrer"
       }
      ]
     },
     {
      "kind": "link",
      "href": "/vi/copy-trading",
      "title": "Copy Trading",
      "badge": "Soon",
      "desc": "Sao chép giao dịch, vẫn nhận backcom"
     },
     {
      "kind": "link",
      "href": "/vi/lamboea",
      "title": "Nam Anh EA",
      "badge": "Mới",
      "desc": "App MT5 cho Windows: hoàn phí, vào lệnh, bot, phanh rủi ro"
     }
    ]
   },
   {
    "type": "sec",
    "label": "Công Cụ",
    "items": [
     {
      "kind": "link",
      "href": "/vi/tools",
      "title": "Công Cụ Giao Dịch"
     },
     {
      "kind": "link",
      "href": "/vi/tools/kiem-tra-tai-khoan",
      "title": "Kiểm Tra Tài Khoản",
      "desc": "Tài khoản sàn đã về Backcom.io chưa?"
     },
     {
      "kind": "link",
      "href": "/vi/tools/gio-giao-dich-forex",
      "title": "Giờ Giao Dịch Forex"
     },
     {
      "kind": "link",
      "href": "/vi/tools/position-size-calculator",
      "title": "Tính Khối Lượng Vào Lệnh"
     },
     {
      "kind": "link",
      "href": "/vi/tools/economic-calendar",
      "title": "Lịch Kinh Tế"
     },
     {
      "kind": "link",
      "href": "/vi/tools/candlestick-patterns",
      "title": "Mô Hình Nến Nhật"
     },
     {
      "kind": "link",
      "href": "/vi/tools/chi-so-so-hai-tham-lam",
      "title": "Chỉ Số Sợ Hãi Và Tham Lam"
     },
     {
      "kind": "link",
      "href": "/vi/so-sanh-hoan-phi-cac-san",
      "title": "So Sánh Hoàn Phí Các Sàn"
     }
    ]
   },
   {
    "type": "link",
    "label": "Blog",
    "href": "/vi/blog"
   },
   {
    "type": "sec",
    "label": "Liên Hệ",
    "items": [
     {
      "kind": "link",
      "href": "/vi/contact-us",
      "title": "Liên Hệ",
      "desc": "Kênh hỗ trợ Backcom.io"
     },
     {
      "kind": "link",
      "href": "/vi/partner",
      "title": "Trở Thành Đối Tác",
      "desc": "Hợp tác cùng Backcom.io"
     }
    ]
   }
  ]
 },
 "en": {
  "logoAlt": "Backcom.io – Leading Crypto & Forex Trading Rebate Platform",
  "themeLabel": "Switch light/dark theme",
  "langLabel": "Language: English",
  "login": {
   "label": "Log In",
   "href": "/app/login"
  },
  "menuLabel": "Menu",
  "bar": [
   {
    "type": "link",
    "label": "Home",
    "href": "/en"
   },
   {
    "type": "mega",
    "label": "Rebates",
    "cols": 1,
    "items": [
     {
      "kind": "mi",
      "href": "/en/exchange",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><circle cx=\"12\" cy=\"12\" r=\"8.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M10 8h3a2 2 0 0 1 0 4h-3m0 0h3.5a2 2 0 0 1 0 4H10m0-8v8m1-9.5V8m0 8v1.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Crypto",
      "desc": "All Crypto rebate exchanges",
      "sub": "crypto"
     },
     {
      "kind": "mi",
      "href": "/en/broker",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 4v16h16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M7 15l3.5-4 3 2.5L19 7.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"19\" cy=\"7.5\" r=\"1.6\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Forex",
      "desc": "All Forex rebate brokers",
      "sub": "forex"
     },
     {
      "kind": "mi",
      "href": "/en/vip",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M6 4h12l3 5-9 11L3 9l3-5Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M3 9h18l-3-5H6L3 9Z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "VIP Program",
      "desc": "Perks for Whales / VIPs"
     },
     {
      "kind": "mi",
      "href": "/en/bonus",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 12v8h14v-8M12 12v8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M4 8.5h16V12H4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M12 8.5S10.5 4 8 5s.5 3.5 4 3.5Zm0 0S13.5 4 16 5s-.5 3.5-4 3.5Z\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Promotions",
      "desc": "Deals & bonuses from partner brokers"
     }
    ],
    "subs": [
     {
      "key": "forex",
      "heading": "Forex",
      "links": [
       {
        "label": "Exness",
        "href": "/en/broker/exness",
        "img": "/assets/img/brand/brokers/exness.webp"
       },
       {
        "label": "XM",
        "href": "/en/broker/xm",
        "img": "/assets/img/brand/brokers/xm.webp"
       },
       {
        "label": "Vantage",
        "href": "/en/broker/vantage",
        "img": "/assets/img/brand/brokers/vantage.webp"
       },
       {
        "label": "HFM",
        "href": "/en/broker/hfm",
        "img": "/assets/img/brand/brokers/hfm.webp"
       },
       {
        "label": "EC Markets",
        "href": "/en/broker/ecmarkets",
        "img": "/assets/img/brand/brokers/ecmarkets.webp"
       },
       {
        "label": "IC Markets",
        "href": "/en/broker/icmarkets",
        "img": "/assets/img/brand/brokers/icmarkets.webp"
       },
       {
        "label": "VT Markets",
        "href": "/en/broker/vtmarkets",
        "img": "/assets/img/brand/brokers/vtmarkets.webp"
       },
       {
        "label": "Ultima Markets",
        "href": "/en/broker/ultima",
        "img": "/assets/img/brand/brokers/ultima.webp"
       },
       {
        "label": "Tickmill",
        "href": "/en/broker/tickmill",
        "img": "/assets/img/brand/brokers/tickmill.webp"
       },
       {
        "label": "TMGM",
        "href": "/en/broker/tmgm",
        "img": "/assets/img/brand/brokers/tmgm.webp"
       }
      ],
      "all": {
       "label": "All Forex rebate brokers",
       "href": "/en/broker"
      }
     },
     {
      "key": "crypto",
      "heading": "Crypto",
      "links": [
       {
        "label": "OKX",
        "href": "/en/exchange/okx",
        "img": "/assets/img/brand/brokers/okx.webp"
       },
       {
        "label": "Bybit",
        "href": "/en/exchange/bybit",
        "img": "/assets/img/brand/brokers/bybit.webp"
       },
       {
        "label": "Binance",
        "href": "/en/exchange/binance",
        "img": "/assets/img/brand/brokers/binance.webp"
       },
       {
        "label": "BingX",
        "href": "/en/exchange/bingx",
        "img": "/assets/img/brand/brokers/bingx.webp"
       },
       {
        "label": "Bitget",
        "href": "/en/exchange/bitget",
        "img": "/assets/img/brand/brokers/bitget.webp"
       },
       {
        "label": "KuCoin",
        "href": "/en/exchange/kucoin",
        "img": "/assets/img/brand/brokers/kucoin.webp"
       },
       {
        "label": "Gate.io",
        "href": "/en/exchange/gate-io",
        "img": "/assets/img/brand/brokers/gate-io.webp"
       },
       {
        "label": "MEXC",
        "href": "/en/exchange/mexc",
        "img": "/assets/img/brand/brokers/mexc.webp"
       },
       {
        "label": "Bitunix",
        "href": "/en/exchange/bitunix",
        "img": "/assets/img/brand/brokers/bitunix.webp"
       }
      ],
      "all": {
       "label": "All Crypto rebate exchanges",
       "href": "/en/exchange"
      }
     }
    ]
   },
   {
    "type": "mega",
    "label": "Products",
    "cols": 2,
    "items": [
     {
      "kind": "mg",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M16.5 16.5 21 21\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"10.5\" cy=\"10.5\" r=\"7\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"m8 10.5 2 2 3.5-3.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Check Backcom",
      "desc": "Check Exness, XM, Vantage rebates",
      "chips": [
       {
        "label": "Exness",
        "href": "/en/tools/account-checker?san=exness",
        "rel": null
       },
       {
        "label": "XM",
        "href": "/en/tools/account-checker?san=xm",
        "rel": null
       },
       {
        "label": "Vantage",
        "href": "/en/tools/account-checker?san=vantage",
        "rel": null
       },
       {
        "label": "HFM",
        "href": "/en/tools/account-checker?san=hfm",
        "rel": null
       }
      ],
      "span2": true
     },
     {
      "kind": "mg",
      "icon": "<svg viewBox=\"0 0 64 64\" width=\"22\" height=\"22\" aria-hidden=\"true\"><g fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.5 10.5V54\"></path><path stroke-linecap=\"butt\" d=\"M20.34 44.79A14 14 0 1 0 37.38 26.54\"></path></g><path fill=\"var(--color-accent)\" stroke=\"var(--color-accent)\" stroke-width=\"2\" stroke-linejoin=\"round\" d=\"M39.07 17.69L27.46 24.07L34.71 35.15Z\"></path></svg>",
      "title": "Backcom App",
      "desc": "Track rebates in real time on the web",
      "chips": [
       {
        "label": "App",
        "href": "/app",
        "rel": "noopener noreferrer"
       }
      ],
      "span2": true
     },
     {
      "kind": "mi",
      "href": "/en/copy-trading",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 15V5h10\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M9 9h10v10H9z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Copy Trading",
      "badge": "Soon",
      "desc": "Copy trades and still earn backcom"
     },
     {
      "kind": "mi",
      "href": "/en/lamboea",
      "icon": "<svg viewBox=\"0 0 690.9 762\" width=\"20\" height=\"22\"><defs><linearGradient id=\"bc-ni-lambo\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0.18\" stop-color=\"var(--color-accent)\"></stop><stop offset=\"0.85\" stop-color=\"var(--color-nav)\"></stop></linearGradient></defs><g fill=\"url(#bc-ni-lambo)\"><path d=\"M178.9 0L396.9 0L690.9 313Q593.9 411.5 508.9 480L477.9 448L517.9 352Z\"></path><path d=\"M84 257L269.9 257L484.9 486Q440.4 533 313.9 632L293.9 607L330.9 517Z\"></path><path d=\"M0 476L132.9 476L283.9 633Q222.4 688.5 118.9 762L163.9 651Z\"></path></g></svg>",
      "title": "Nam Anh EA",
      "badge": "New",
      "desc": "MT5 app for Windows: rebates, trading, bots, risk brakes"
     }
    ]
   },
   {
    "type": "mega",
    "label": "Tools",
    "cols": 2,
    "items": [
     {
      "kind": "mi",
      "href": "/en/tools/account-checker",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6l-7-3Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"m8.8 12 2.2 2.2 4.2-4.4\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Account Checker",
      "desc": "Is your account under Backcom.io?",
      "span2": true
     },
     {
      "kind": "mi",
      "href": "/en/tools/forex-market-hours",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><circle cx=\"12\" cy=\"12\" r=\"8.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M12 7v5l3.5 2\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"12\" cy=\"12\" r=\"1.3\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Forex Market Hours"
     },
     {
      "kind": "mi",
      "href": "/en/tools/position-size-calculator",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3ZM8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M8 6h8v3.5H8z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Position Size Calculator"
     },
     {
      "kind": "mi",
      "href": "/en/tools/economic-calendar",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 3v4m8-4v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v4H4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"15.5\" cy=\"15\" r=\"1.5\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Economic Calendar"
     },
     {
      "kind": "mi",
      "href": "/en/tools/candlestick-patterns",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M7 4v3m0 10v3M5 7h4v10H5z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M17 3v4m0 9v4\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M15 7h4v9h-4z\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Candlestick Patterns"
     },
     {
      "kind": "mi",
      "href": "/en/tools/fear-greed-index",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 16a8 8 0 0 1 16 0\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M12 16l4.5-5.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"12\" cy=\"16\" r=\"1.6\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle></svg>",
      "title": "Fear & Greed Index"
     },
     {
      "kind": "mi",
      "href": "/en/so-sanh-hoan-phi-cac-san",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M5 20v-8m7 8V8M3 20h18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M17 20V4.5\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Compare Broker Rebates"
     }
    ]
   },
   {
    "type": "link",
    "label": "Blog",
    "href": "/en/blog"
   },
   {
    "type": "mega",
    "label": "Contact",
    "cols": 2,
    "items": [
     {
      "kind": "mi",
      "href": "/en/contact-us",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M4 6h16v12H4z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"m4 6 8 7 8-7\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Contact",
      "desc": "Backcom.io support channels"
     },
     {
      "kind": "mi",
      "href": "/en/partner",
      "icon": "<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path d=\"M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a5.5 5.5 0 0 1 11 0\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"16\" cy=\"8\" r=\"3\" fill=\"color-mix(in srgb, var(--color-accent) 22%, transparent)\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></circle><path d=\"M13.5 14.6A5.5 5.5 0 0 1 21 20\" fill=\"none\" stroke=\"var(--color-accent)\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>",
      "title": "Become a Partner",
      "desc": "Partner with Backcom.io"
     }
    ]
   }
  ],
  "drawer": [
   {
    "type": "link",
    "label": "Home",
    "href": "/en"
   },
   {
    "type": "sec",
    "label": "Rebates",
    "items": [
     {
      "kind": "link",
      "href": "/en/exchange",
      "title": "Crypto",
      "desc": "All Crypto rebate exchanges"
     },
     {
      "kind": "link",
      "href": "/en/broker",
      "title": "Forex",
      "desc": "All Forex rebate brokers"
     },
     {
      "kind": "link",
      "href": "/en/vip",
      "title": "VIP Program",
      "desc": "Perks for Whales / VIPs"
     },
     {
      "kind": "link",
      "href": "/en/bonus",
      "title": "Promotions",
      "desc": "Deals & bonuses from partner brokers"
     }
    ]
   },
   {
    "type": "sec",
    "label": "Products",
    "items": [
     {
      "kind": "group",
      "title": "Check Backcom",
      "desc": "Check Exness, XM, Vantage rebates",
      "chips": [
       {
        "label": "Exness",
        "href": "/en/tools/account-checker?san=exness",
        "rel": null
       },
       {
        "label": "XM",
        "href": "/en/tools/account-checker?san=xm",
        "rel": null
       },
       {
        "label": "Vantage",
        "href": "/en/tools/account-checker?san=vantage",
        "rel": null
       },
       {
        "label": "HFM",
        "href": "/en/tools/account-checker?san=hfm",
        "rel": null
       }
      ]
     },
     {
      "kind": "group",
      "title": "Backcom App",
      "desc": "Track rebates in real time on the web",
      "chips": [
       {
        "label": "App",
        "href": "/app",
        "rel": "noopener noreferrer"
       }
      ]
     },
     {
      "kind": "link",
      "href": "/en/copy-trading",
      "title": "Copy Trading",
      "badge": "Soon",
      "desc": "Copy trades and still earn backcom"
     },
     {
      "kind": "link",
      "href": "/en/lamboea",
      "title": "Nam Anh EA",
      "badge": "New",
      "desc": "MT5 app for Windows: rebates, trading, bots, risk brakes"
     }
    ]
   },
   {
    "type": "sec",
    "label": "Tools",
    "items": [
     {
      "kind": "link",
      "href": "/en/tools",
      "title": "Trading Tools"
     },
     {
      "kind": "link",
      "href": "/en/tools/account-checker",
      "title": "Account Checker",
      "desc": "Is your account under Backcom.io?"
     },
     {
      "kind": "link",
      "href": "/en/tools/forex-market-hours",
      "title": "Forex Market Hours"
     },
     {
      "kind": "link",
      "href": "/en/tools/position-size-calculator",
      "title": "Position Size Calculator"
     },
     {
      "kind": "link",
      "href": "/en/tools/economic-calendar",
      "title": "Economic Calendar"
     },
     {
      "kind": "link",
      "href": "/en/tools/candlestick-patterns",
      "title": "Candlestick Patterns"
     },
     {
      "kind": "link",
      "href": "/en/tools/fear-greed-index",
      "title": "Fear & Greed Index"
     },
     {
      "kind": "link",
      "href": "/en/so-sanh-hoan-phi-cac-san",
      "title": "Compare Broker Rebates"
     }
    ]
   },
   {
    "type": "link",
    "label": "Blog",
    "href": "/en/blog"
   },
   {
    "type": "sec",
    "label": "Contact",
    "items": [
     {
      "kind": "link",
      "href": "/en/contact-us",
      "title": "Contact",
      "desc": "Backcom.io support channels"
     },
     {
      "kind": "link",
      "href": "/en/partner",
      "title": "Become a Partner",
      "desc": "Partner with Backcom.io"
     }
    ]
   }
  ]
 }
};

export const FOOTER = {
 "vi": {
  "intro": "Backcom.io là nền tảng hoàn phí giao dịch Crypto & Forex dành cho Trader. Chúng tôi giúp nhà đầu tư có thể nhận lại một phần phí giao dịch của mình thông qua Backcom.io.",
  "reviewsLabel": "", // NO backcom.io anywhere (DECISIONS 2026-12-02): backcom.io's Myfxbook / Trustpilot profiles are not ours
  "reviews": [],
  "cta": {
   "label": "Bắt Đầu Nhận Hoàn Phí",
   "href": "/vi/dang-ky-hoan-phi"
  },
  "cols": [
   {
    "id": "ftnav-ft-col-forex",
    "title": "Backcom Forex",
    "links": [
     {
      "label": "Backcom Exness",
      "href": "/vi/broker/exness"
     },
     {
      "label": "Backcom XM",
      "href": "/vi/broker/xm"
     },
     {
      "label": "Backcom Vantage",
      "href": "/vi/broker/vantage"
     },
     {
      "label": "Backcom HFM",
      "href": "/vi/broker/hfm"
     },
     {
      "label": "Backcom EC Markets",
      "href": "/vi/broker/ecmarkets"
     },
     {
      "label": "Backcom IC Markets",
      "href": "/vi/broker/icmarkets"
     },
     {
      "label": "Backcom VT Markets",
      "href": "/vi/broker/vtmarkets"
     },
     {
      "label": "Backcom Ultima Markets",
      "href": "/vi/broker/ultima"
     },
     {
      "label": "Backcom Tickmill",
      "href": "/vi/broker/tickmill"
     },
     {
      "label": "Backcom TMGM",
      "href": "/vi/broker/tmgm"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-products",
    "title": "Sản Phẩm",
    "links": [
     {
      "label": "BackComTrader VN",
      "href": "https://t.me/backcomtrader_vn",
      "rel": "noopener noreferrer"
     },
     {
      "label": "Backcom App",
      "href": "/vi/app",
      "rel": "noopener noreferrer"
     },
     {
      "label": "Nam Anh EA",
      "href": "/vi/lamboea"
     },
     {
      "label": "Chương Trình Giới Thiệu",
      "href": "/vi/chuong-trinh-gioi-thieu"
     },
     {
      "label": "Ưu Đãi Cho VIP/Whale",
      "href": "/vi/vip"
     },
     {
      "label": "Blog/Tin Tức",
      "href": "/vi/blog"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-about",
    "title": "Về Chúng Tôi",
    "links": [
     {
      "label": "Về Backcom.io",
      "href": "/vi/about-us"
     },
     {
      "label": "Cộng Đồng Backcom.io",
      "href": "/vi/cong-dong"
     },
     {
      "label": "Trở Thành Đối Tác",
      "href": "/vi/partner"
     },
     {
      "label": "Bộ Nhận Diện Thương Hiệu",
      "href": "/vi/brand-assets"
     },
     {
      "label": "Liên Hệ",
      "href": "/vi/contact-us"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-legal",
    "title": "Pháp Lý",
    "links": [
     {
      "label": "Điều Khoản Dịch Vụ",
      "href": "/vi/term-of-service"
     },
     {
      "label": "Chính Sách Bảo Mật",
      "href": "/vi/privacy-policy"
     },
     {
      "label": "Chính Sách Cookie",
      "href": "/vi/chinh-sach-cookie"
     },
     {
      "label": "Cảnh Báo Rủi Ro",
      "href": "/vi/risk-disclaimer"
     },
     {
      "label": "Cài Đặt Cookie",
      "button": "cookie-settings"
     }
    ]
   }
  ],
  "infoTitle": "Thông Tin",
  "followTitle": "Theo Dõi Backcom.io",
  "infoLinks": [
   {
    "href": "https://backcomtrader.vn/vi",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18\"></path></svg>",
    "sr": "Website:",
    "text": "backcomtrader.vn"
   },
   {
    "href": "mailto:backcomtrader.vn%40gmail.com",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 6h16v12H4zm0 0 8 7 8-7\"></path></svg>",
    "sr": "Email:",
    "text": "backcomtrader.vn@gmail.com"
   },
   {
    "href": "https://zalo.me/0826016666",
    "rel": "noopener noreferrer",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z\"></path></svg>",
    "sr": "",
    "text": "Liên hệ qua Zalo"
   }
  ],
  "socials": [
   {
    "href": "https://t.me/backcomtrader_vn",
    "label": "Telegram",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/telegram.svg"
   },
   {
    "href": "https://www.facebook.com/backcom.io",
    "label": "Facebook",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/facebook.svg"
   },
   {
    "href": "https://www.tiktok.com/@backcom.io",
    "label": "Tiktok",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/tiktok.svg"
   },
   {
    "href": "https://x.com/backcom_io",
    "label": "X",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/x.svg"
   },
   {
    "href": "https://www.youtube.com/@backcomio",
    "label": "Youtube",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/youtube.svg"
   },
   {
    "href": "https://wa.me/qr/7RCHRXO2AWDYB1",
    "label": "Whatsapp",
    "img": "/assets/img/brand/support/whatsapp.svg"
   }
  ],
  "riskTitle": "Cảnh Báo Rủi Ro",
  "riskIcon": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"13\" height=\"13\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3 2 20h20L12 3Zm0 6v5m0 3v.01\"></path></svg>",
  "riskPs": [
   "Giao dịch Tài Sản Mã Hóa, Forex và CFD liên quan đến rủi ro đáng kể và có thể dẫn đến mất vốn đầu tư của bạn. Bạn không nên đầu tư nhiều hơn số tiền bạn có thể để mất và nên đảm bảo rằng bạn hiểu đầy đủ các rủi ro liên quan. Giao dịch các sản phẩm đòn bẩy có thể không phù hợp cho tất cả các nhà đầu tư. Trước khi giao dịch, vui lòng xem xét mức độ kinh nghiệm, mục tiêu đầu tư của bạn và tìm kiếm tư vấn tài chính độc lập nếu cần thiết. Vui lòng đọc tài liệu pháp lý của chúng tôi và đảm bảo rằng bạn hiểu đầy đủ các rủi ro trước khi bạn đưa ra bất kỳ quyết định giao dịch nào.",
   "Backcom.io là đối tác độc lập của các sàn giao dịch, không thuộc sự quản lý của bất kỳ sàn Crypto &amp; Forex nào."
  ],
  "copyright": "©2026 Backcom.io – Nền Tảng Hoàn Phí Giao Dịch Crypto & Forex."
 },
 "en": {
  "intro": "Backcom.io is a trading rebate platform Crypto & Forex for traders. We help investors earn back part of their trading fees through Backcom.io.",
  "reviewsLabel": "", // NO backcom.io anywhere (DECISIONS 2026-12-02): backcom.io's Myfxbook / Trustpilot profiles are not ours
  "reviews": [],
  "cta": {
   "label": "Start Earning Rebates",
   "href": "/en/rebate-signup"
  },
  "cols": [
   {
    "id": "ftnav-ft-col-crypto",
    "title": "Crypto Rebates",
    "links": [
     {
      "label": "OKX Rebates",
      "href": "/en/exchange/okx"
     },
     {
      "label": "Bybit Rebates",
      "href": "/en/exchange/bybit"
     },
     {
      "label": "Binance Rebates",
      "href": "/en/exchange/binance"
     },
     {
      "label": "BingX Rebates",
      "href": "/en/exchange/bingx"
     },
     {
      "label": "Bitget Rebates",
      "href": "/en/exchange/bitget"
     },
     {
      "label": "KuCoin Rebates",
      "href": "/en/exchange/kucoin"
     },
     {
      "label": "Gate.io Rebates",
      "href": "/en/exchange/gate-io"
     },
     {
      "label": "MEXC Rebates",
      "href": "/en/exchange/mexc"
     },
     {
      "label": "Bitunix Rebates",
      "href": "/en/exchange/bitunix"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-forex",
    "title": "Forex Rebates",
    "links": [
     {
      "label": "Exness Rebates",
      "href": "/en/broker/exness"
     },
     {
      "label": "XM Rebates",
      "href": "/en/broker/xm"
     },
     {
      "label": "Vantage Rebates",
      "href": "/en/broker/vantage"
     },
     {
      "label": "HFM Rebates",
      "href": "/en/broker/hfm"
     },
     {
      "label": "EC Markets Rebates",
      "href": "/en/broker/ecmarkets"
     },
     {
      "label": "IC Markets Rebates",
      "href": "/en/broker/icmarkets"
     },
     {
      "label": "VT Markets Rebates",
      "href": "/en/broker/vtmarkets"
     },
     {
      "label": "Ultima Markets Rebates",
      "href": "/en/broker/ultima"
     },
     {
      "label": "Tickmill Rebates",
      "href": "/en/broker/tickmill"
     },
     {
      "label": "TMGM Rebates",
      "href": "/en/broker/tmgm"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-products",
    "title": "Products",
    "links": [
     {
      "label": "BackComTrader VN",
      "href": "https://t.me/backcomtrader_vn",
      "rel": "noopener noreferrer"
     },
     {
      "label": "Backcom App",
      "href": "/app",
      "rel": "noopener noreferrer"
     },
     {
      "label": "Nam Anh EA",
      "href": "/en/lamboea"
     },
     {
      "label": "Referral Program",
      "href": "/en/refer-a-friend"
     },
     {
      "label": "VIP/Whale Perks",
      "href": "/en/vip"
     },
     {
      "label": "Blog/News",
      "href": "/en/blog"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-about",
    "title": "About Us",
    "links": [
     {
      "label": "About Backcom.io",
      "href": "/en/about-us"
     },
     {
      "label": "Backcom.io Community",
      "href": "/en/community"
     },
     {
      "label": "Become a Partner",
      "href": "/en/partner"
     },
     {
      "label": "Brand Assets",
      "href": "/en/brand-assets"
     },
     {
      "label": "Contact",
      "href": "/en/contact-us"
     }
    ]
   },
   {
    "id": "ftnav-ft-col-legal",
    "title": "Legal",
    "links": [
     {
      "label": "Terms of Service",
      "href": "/en/term-of-service"
     },
     {
      "label": "Privacy Policy",
      "href": "/en/privacy-policy"
     },
     {
      "label": "Cookie Policy",
      "href": "/en/cookie-policy"
     },
     {
      "label": "Risk Warning",
      "href": "/en/risk-disclaimer"
     },
     {
      "label": "Cookie Settings",
      "button": "cookie-settings"
     }
    ]
   }
  ],
  "infoTitle": "Information",
  "followTitle": "Follow Backcom.io",
  "infoLinks": [
   {
    "href": "https://backcomtrader.vn/en",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18\"></path></svg>",
    "sr": "Website:",
    "text": "backcomtrader.vn"
   },
   {
    "href": "mailto:backcomtrader.vn%40gmail.com",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 6h16v12H4zm0 0 8 7 8-7\"></path></svg>",
    "sr": "Email:",
    "text": "backcomtrader.vn@gmail.com"
   },
   {
    "href": "https://wa.me/qr/7RCHRXO2AWDYB1",
    "rel": "noopener",
    "icon": "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20l1.3-4A8.5 8.5 0 1 1 8.4 19L4 20Zm5-11.5c0 3.6 2.9 6.5 6.5 6.5l1-1.6-2-1-1 .8a4.6 4.6 0 0 1-2.7-2.7l.8-1-1-2L9 8.5Z\"></path></svg>",
    "sr": "",
    "text": "WhatsApp"
   }
  ],
  "socials": [
   {
    "href": "https://t.me/backcomtrader_vn",
    "label": "Telegram",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/telegram.svg"
   },
   {
    "href": "https://www.facebook.com/backcom.io",
    "label": "Facebook",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/facebook.svg"
   },
   {
    "href": "https://www.tiktok.com/@backcom.io",
    "label": "Tiktok",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/tiktok.svg"
   },
   {
    "href": "https://x.com/backcom_io",
    "label": "X",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/x.svg"
   },
   {
    "href": "https://www.youtube.com/@backcomglobal",
    "label": "Youtube",
    "rel": "noopener noreferrer",
    "img": "/assets/img/brand/support/youtube.svg"
   },
   {
    "href": "https://wa.me/qr/7RCHRXO2AWDYB1",
    "label": "Whatsapp",
    "img": "/assets/img/brand/support/whatsapp.svg"
   }
  ],
  "riskTitle": "Risk Warning",
  "riskIcon": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"13\" height=\"13\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3 2 20h20L12 3Zm0 6v5m0 3v.01\"></path></svg>",
  "riskPs": [
   "Trading Crypto Assets, Forex and CFDs involves significant risk and may result in the loss of your invested capital. You should not invest more than you can afford to lose and should make sure you fully understand the risks involved. Trading leveraged products may not be suitable for all investors. Before trading, please consider your level of experience and investment objectives, and seek independent financial advice if necessary. Please read our legal documents and make sure you fully understand the risks before making any trading decision.",
   "Backcom.io is an independent partner of the exchanges and is not under the management of any Crypto &amp; Forex exchange."
  ],
  "copyright": "©2026 Backcom.io – The Leading Crypto & Forex Rebate Platform."
 }
};

// ---- BackCom additions (not on backcom.io): two new utilities appended to the Tools menu + mobile drawer.
const S = 'fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
const A = 'stroke="var(--color-accent)"';
const AF = 'fill="color-mix(in srgb, var(--color-accent) 22%, transparent)"';
export const ICON_CHART = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4Z" ${S} stroke="currentColor"></path><path d="M6.5 15.5 10 11.5l3 2.5 4.5-5.5" ${S} ${A}></path><circle cx="17.5" cy="8.5" r="1.4" ${AF} ${A} stroke-width="1.6"></circle></svg>`;
export const ICON_LIBRARY = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 6.5C10.3 5.2 7.9 4.5 4 4.5v13c3.9 0 6.3.7 8 2 1.7-1.3 4.1-2 8-2v-13c-3.9 0-6.3.7-8 2Z" ${S} stroke="currentColor"></path><path d="M12 6.5c1.7-1.3 4.1-2 8-2v13c-3.9 0-6.3.7-8 2v-13Z" ${AF} ${S} ${A}></path></svg>`;
// Học viện (Academy): free CFD courses inside the signed-in app (src/pages/app/hoc-vien.mjs); logged-out visitors get the app login.
export const ICON_ACADEMY = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="m2.5 9 9.5-4.5L21.5 9 12 13.5z" ${S} stroke="currentColor"></path><path d="M6.5 11v5c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4v-5" ${AF} ${S} ${A}></path><path d="M21.5 9v5.5" ${S} ${A}></path></svg>`;
// Giá vàng hôm nay (gold price hub, src/pages/tools/gold.mjs): stacked gold bars.
export const ICON_GOLD = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 20h18M4.5 20l1.6-5.5h5.3L13 20" ${S} stroke="currentColor"></path><path d="M11 20l1.6-5.5h5.3L19.5 20" ${AF} ${S} ${A}></path><path d="M7.7 14.5l1.6-5.5h5.4l1.6 5.5" ${AF} ${S} ${A}></path><path d="M12 3.5v2M8.2 5l1 1.2M15.8 5l-1 1.2" ${S} ${A}></path></svg>`;
const EXTRA_TOOLS = {
  vi: [{ kind: 'mi', href: '/vi/gia-vang', icon: ICON_GOLD, title: 'Giá Vàng Hôm Nay', isNew: true }, { kind: 'mi', href: '/vi/tools/chart', icon: ICON_CHART, title: 'Biểu Đồ Giao Dịch', isNew: true }, { kind: 'mi', href: '/vi/library', icon: ICON_LIBRARY, title: 'Thư Viện', isNew: true }, { kind: 'mi', href: '/vi/app/hoc-vien', icon: ICON_ACADEMY, title: 'Học Viện', isNew: true }],
  en: [{ kind: 'mi', href: '/en/gold-price', icon: ICON_GOLD, title: 'Gold Price Today', isNew: true }, { kind: 'mi', href: '/en/tools/chart', icon: ICON_CHART, title: 'Trading Chart', isNew: true }, { kind: 'mi', href: '/en/library', icon: ICON_LIBRARY, title: 'Library', isNew: true }, { kind: 'mi', href: '/app/hoc-vien', icon: ICON_ACADEMY, title: 'Academy', isNew: true }],
};
for (const lang of ['vi', 'en']) {
  const toolsBar = NAV[lang].bar.find((b) => b.items && b.items.some((i) => /\/tools\//.test(i.href || '')));
  toolsBar.items.push(...EXTRA_TOOLS[lang]);
  const toolsDrawer = NAV[lang].drawer.find((s) => s.label === toolsBar.label);
  toolsDrawer.items.push(...EXTRA_TOOLS[lang].map(({ href, title }) => ({ kind: 'link', href, title })));
}
// Footer: link both new utilities from the Products column (after the Blog link), same labels as the Tools menu.
for (const lang of ['vi', 'en']) {
  const prod = FOOTER[lang].cols.find((c) => c.links.some((l) => l.href === `/${lang}/blog`));
  if (prod && !prod.links.some((l) => l.href === `/${lang}/tools/chart`)) {
    prod.links.push(...EXTRA_TOOLS[lang].map(({ href, title }) => ({ label: title, href })));
  }
}

// ---- Supported brokers (docs/DECISIONS.md "Supported brokers", owner 2026-12-02; switch: src/config/brokers.mjs).
// The verbatim menus above stay as captured; here every entry that offers a hidden broker / exchange is dropped: mega
// and drawer items whose page is not built (the crypto hub), broker sub-menu links, account-check chips, footer links.
// A sub-menu whose item is gone and a footer column left empty are removed. Reversible: edit SUPPORTED only.
const hiddenEntry = (e) => {
  if (!e || typeof e !== 'object') return false;
  if (e.href && isHiddenHref(e.href)) return true;
  if (!SHOW_EA && e.href && /\/lamboea(\/|$)/.test(e.href)) return true; // owner: Nam Anh EA hidden (brand.mjs SHOW_EA)
  const san = String(e.href || '').match(/[?&]san=([\w-]+)/);
  if (san && venueOf(san[1]) && !isSupported(san[1])) return true;
  const name = e.label || e.title;
  return !!(name && venueOf(name) && !isSupported(name));
};
const keep = (list) => (list || []).filter((e) => !hiddenEntry(e));
for (const lang of ['vi', 'en']) {
  for (const b of NAV[lang].bar) {
    if (!b.items) continue;
    b.items = keep(b.items);
    for (const i of b.items) if (i.chips) i.chips = keep(i.chips);
    if (b.subs) {
      const used = new Set(b.items.map((i) => i.sub).filter(Boolean));
      b.subs = b.subs.filter((s) => used.has(s.key)).map((s) => ({ ...s, links: keep(s.links) }));
      if (!b.subs.length) delete b.subs;
    }
  }
  for (const s of NAV[lang].drawer) {
    if (!s.items) continue;
    s.items = keep(s.items);
    for (const i of s.items) if (i.chips) i.chips = keep(i.chips);
  }
  const nav = NAV[lang];
  const rebateIndex = nav.bar.findIndex((item) => item.subs?.some((sub) => sub.key === 'forex'));
  const rebates = nav.bar[rebateIndex];
  const forex = rebates?.subs.find((sub) => sub.key === 'forex');
  if (forex) {
    const vi = lang === 'vi';
    const label = vi ? 'Đối tác' : 'Partners';
    const training = {
      kind: 'mi', href: vi ? '/vi/app/partner-training' : '/app/partner-training', icon: ICON_ACADEMY,
      title: vi ? 'Đào tạo đối tác' : 'Partner training',
      desc: vi ? 'Video hướng dẫn dành cho đối tác đã được duyệt' : 'Video lessons for approved partners',
    };
    const join = {
      kind: 'mi', href: `/${lang}/partner`, title: vi ? 'Trở thành đối tác' : 'Become a partner',
      desc: vi ? 'Tìm hiểu chương trình hợp tác BackComTrader' : 'Explore the BackComTrader partnership programme',
    };
    const partnerBrokers = {
      ...forex,
      heading: vi ? 'Đăng ký đối tác IB theo sàn' : 'IB signup by broker',
      links: forex.links.map((link) => ({ ...link, href: ['exness', 'vantage', 'xm'].includes(venueOf(link.label)) ? `/${lang}/partner#ib-${venueOf(link.label)}` : `/${lang}/partner#ib-signup-${venueOf(link.label)}` })),
      all: { ...forex.all, href: join.href, label: join.title },
    };
    const brokerItem = rebates.items.find((item) => item.sub === 'forex');
    nav.bar.splice(rebateIndex + 1, 0, {
      type: 'mega', label,
      items: [{ ...brokerItem, href: join.href, title: vi ? 'Đăng ký IB theo sàn' : 'IB signup by broker', desc: partnerBrokers.heading }, training, join],
      subs: [partnerBrokers],
      feature: { k: label, t: training.title, d: training.desc, href: training.href, img: 'bc-hero-library', go: vi ? 'Mở đào tạo' : 'Open training' },
    });
    const drawerIndex = nav.drawer.findIndex((item) => item.label === rebates.label);
    nav.drawer.splice(drawerIndex + 1, 0, {
      type: 'mega', label,
      items: [training, ...partnerBrokers.links.map(({ label, href }) => ({ title: label, href })), join],
    });
  }
  const f = FOOTER[lang];
  f.cols = f.cols.map((c) => ({ ...c, links: keep(c.links) })).filter((c) => c.links.length);
  if (!kindSupported('crypto')) {
    // the tagline promised crypto rebates: forex only while no exchange is supported
    const FX = { vi: [['Crypto & Forex', 'Forex']], en: [['a trading rebate platform Crypto & Forex for traders', 'a Forex trading rebate platform for traders'], ['Crypto & Forex', 'Forex']] }[lang];
    for (const [a, b] of FX) { f.intro = f.intro.split(a).join(b); f.copyright = f.copyright.split(a).join(b); NAV[lang].logoAlt = NAV[lang].logoAlt.split(a).join(b); }
  }
  // ---- Socials (docs/DECISIONS.md "Socials", 2026-12-02): our accounts from src/config/brand.mjs SOCIALS, then the
  // WhatsApp contact link as before. backcom.io's old facebook / tiktok / x / youtube handles are not ours and go.
  const contact = f.socials.filter((so) => /wa\.me|zalo\.me/.test(so.href));
  const ORDER = ['telegram', 'facebook', 'youtube', 'tiktok', 'x'];
  f.socials = [...ORDER.map((k) => SOCIALS.find((so) => so.key === k)).filter(Boolean).map((so) => ({ href: so.href, label: so.label, rel: 'noopener noreferrer', img: so.img })), ...contact];
}

// ---- Featured five (owner 2026-12-03): Backcom (the app's broker rebates), chart, Signal (chart hub tab), Bot EA (app
// route) and Indicators (the indicator library, owner 2026-12-05: /vi/chi-bao, /en/indicators + MT4 / MT5 app pages). Bot EA carries the app's Bot EA group as `children`
// (Tặng EA, Thuê VPS, Trade quỹ): compact links under it in the menu and a chip line under the mobile tiles. Gold row in the header ("Nổi bật" menu) and mobile drawer,
// same order and targets as the app sidebar (src/pages/app/_shell.mjs NAV_GROUPS overview).
const FI = (d) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const FEAT_ICON = {
  backcom: FI('<path d="M20.5 12a8.5 8.5 0 1 1-2.49-6.01"/><path d="M20.5 3.5v3.2h-3.2"/><path d="M14.2 9.3c-.4-.8-1.2-1.3-2.2-1.3-1.4 0-2.4.8-2.4 1.9 0 2.6 4.8 1.4 4.8 4.1 0 1.1-1.1 2-2.5 2-1.1 0-2-.5-2.4-1.4M12 6.5V8M12 16v1.5"/>'),
  chart: FI('<path d="M7 3.5v3M7 15.5v5M17 3.5v5M17 17.5v3"/><rect x="5" y="6.5" width="4" height="9" rx="1"/><rect x="15" y="8.5" width="4" height="9" rx="1"/>'),
  signal: FI('<path d="M12 12.5v8"/><circle cx="12" cy="10.5" r="2"/><path d="M8.2 6.8a5.4 5.4 0 0 0 0 7.4M15.8 6.8a5.4 5.4 0 0 1 0 7.4M5.3 4a9.4 9.4 0 0 0 0 13M18.7 4a9.4 9.4 0 0 1 0 13"/>'),
  botea: FI('<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.5h5M2.5 12.5v3M21.5 12.5v3"/><circle cx="12" cy="3.8" r=".9"/>'),
  indicators: FI('<path d="M3 12h2.5l2-5 3.5 10 3-8 2 3h5"/>'),
};
export const FEATURED = {
  label: { vi: 'Nổi bật', en: 'Featured' },
  vi: [
    { key: 'backcom', title: 'Backcom', desc: 'Hoàn phí sàn Exness, XM, Vantage', href: '/vi/app/rebates/forex' },
    { key: 'chart', title: 'Biểu đồ', desc: 'Biểu đồ giao dịch miễn phí', href: '/vi/tools/chart?tab=chart' },
    { key: 'signal', title: 'Signal', desc: 'Bảng tín hiệu theo từng tài sản', href: '/vi/tools/chart?tab=signal' },
    { key: 'botea', title: 'Bot EA', desc: 'Bot giao dịch tự động', href: '/vi/app/bot-ea', children: [
      { title: 'Tặng EA', href: '/vi/app/bot-ea' }, { title: 'Thuê VPS', href: '/vi/app/vps' }, { title: 'Trade quỹ', href: '/vi/app/trade-quy' }] },
    { key: 'indicators', title: 'Chỉ báo', desc: 'Thư viện chỉ báo MT4, MT5 miễn phí', href: '/vi/chi-bao', children: [
      { title: 'Tải Metatrader 4', href: '/vi/app/chi-bao/mt4' }, { title: 'Tải Metatrader 5', href: '/vi/app/chi-bao/mt5' }] },
  ],
  en: [
    { key: 'backcom', title: 'Backcom', desc: 'Broker rebates: Exness, XM, Vantage', href: '/app/rebates/forex' },
    { key: 'chart', title: 'Chart', desc: 'Free trading chart', href: '/en/tools/chart?tab=chart' },
    { key: 'signal', title: 'Signal', desc: 'Per-asset signal board', href: '/en/tools/chart?tab=signal' },
    { key: 'botea', title: 'Bot EA', desc: 'Automated trading bots', href: '/app/bot-ea', children: [
      { title: 'Free EA', href: '/app/bot-ea' }, { title: 'VPS rental', href: '/app/vps' }, { title: 'Funded trading', href: '/app/trade-quy' }] },
    { key: 'indicators', title: 'Indicators', desc: 'Free MT4 & MT5 indicator library', href: '/en/indicators', children: [
      { title: 'Download MetaTrader 4', href: '/app/chi-bao/mt4' }, { title: 'Download MetaTrader 5', href: '/app/chi-bao/mt5' }] },
  ],
  icon: FEAT_ICON,
};
