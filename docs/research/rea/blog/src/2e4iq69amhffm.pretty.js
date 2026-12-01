(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,50694,81006,83802,63566,e=>{
  "use strict";
  var t=e.i(43476);
  let a="https://backcom.io/wp-content/uploads",r={
    exness:{
      src:`${a}/brokers/exness.svg`,alt:"Exness",h:15,w:90
    },vantage:{
      src:`${a}/brokers/vantage.svg`,alt:"Vantage",h:22,w:95
    },xm:{
      src:`${a}/2025/12/xm.png`,alt:"XM",h:22,w:22
    },hfm:{
      src:`${a}/bc-logos/hfm-wide.png`,alt:"HFM",h:17,w:35
    }
  },n="block w-auto max-w-none h-[calc(var(--bc-logo-h)*0.78)] min-[400px]:h-[var(--bc-logo-h)]";
  function o(e){
    return{
      "--bc-logo-h":`${e}px`
    }
  }e.s(["BrandLockup",0,function({
    broker:e
  }){
    let a=r[e];
    return(0,t.jsxs)("div",{
      className:"inline-flex min-w-0 items-center gap-[9px] [html[data-theme=light]_&]:rounded-lg [html[data-theme=light]_&]:bg-brand-ink [html[data-theme=light]_&]:px-2.5 [html[data-theme=light]_&]:py-1.5",children:[(0,t.jsx)("img",{
        src:a.src,alt:a.alt,width:a.w,height:a.h,style:o(a.h),className:n
      }),(0,t.jsx)("span",{
        "aria-hidden":!0,className:"text-[12px] leading-none font-normal text-edge-soft",children:"×"
      }),(0,t.jsx)("img",{
        src:"/brand/logo-backcom.png",alt:"Backcom.io",width:105,height:14,style:o(14),className:n
      })]
    })
  }],50694);
  var s=e.i(61745),l=e.i(36543),i=e.i(59496);
  let c={
    label:"Thông báo",title:"Theo Dõi Hoàn Phí {b} Trên Backcom App",body:"Công cụ tra cứu trên website đã khoá. Đăng nhập Backcom App và liên kết tài khoản {b} để theo dõi hoàn phí mỗi ngày.",chips:["Hoàn phí theo ngày","Ví & rút tiền","Nhiều tài khoản"],open:"Mở Backcom App",login:"Đăng Nhập",free:"Hoàn toàn miễn phí, không phí ẩn."
  },d={
    label:"Notice",title:"Track Your {b} Rebates In The Backcom App",body:"The lookup tool on the website is now locked. Log in to the Backcom App and link your {b} account to track your rebates every day.",chips:["Daily rebates","Wallet & withdrawals","All your accounts"],open:"Open Backcom App",login:"Log In",free:"Completely free, no hidden fees."
  },x={
    label:"안내",title:"Backcom App에서 {b} 캐시백 확인하기",body:"웹사이트의 조회 도구는 잠겼습니다. Backcom App에 로그인하고 {b} 계좌를 연결하면 매일 캐시백을 확인할 수 있습니다.",chips:["일별 캐시백","지갑 및 출금","여러 계좌 관리"],open:"Backcom App 열기",login:"로그인",free:"완전 무료이며 숨은 수수료가 없습니다."
  },u={
    label:"Pemberitahuan",title:"Pantau Rebate {b} di Backcom App",body:"Alat pengecekan di situs web sudah dikunci. Masuk ke Backcom App dan hubungkan akun {b} Anda untuk memantau rebate setiap hari.",chips:["Rebate harian","Dompet & penarikan","Semua akun Anda"],open:"Buka Backcom App",login:"Masuk",free:"Sepenuhnya gratis, tanpa biaya tersembunyi."
  },p=[(0,t.jsx)(i.PayIcon,{
    name:"calendar"
  },"d"),(0,t.jsx)(i.PayIcon,{
    name:"wallet"
  },"w"),(0,t.jsx)(i.Users,{
  },"u")];
  e.s(["CheckerLock",0,function({
    locked:e=!1,broker:a,titleAs:r="h2",children:n
  }){
    let o=(0,s.useLocale)();
    if(!e)return(0,t.jsx)(t.Fragment,{
      children:n
    });
    let h="vi"===o?c:"ko"===o?x:"id"===o?u:d;
    return(0,t.jsxs)("div",{
      className:"ckl isolate grid","data-checker-locked":"",children:[(0,t.jsx)("div",{
        inert:!0,className:"ckl-form pointer-events-none col-start-1 row-start-1 select-none",children:n
      }),(0,t.jsx)("div",{
        "aria-hidden":!0,className:"ckl-veil pointer-events-none relative z-[1] col-start-1 row-start-1"
      }),(0,t.jsx)("div",{
        className:"relative z-10 col-start-1 row-start-1 grid place-items-center px-4 py-8",children:(0,t.jsxs)("div",{
          className:"relative w-full max-w-[33rem]",children:[(0,t.jsx)("span",{
            "aria-hidden":!0,className:"ckl-glow pointer-events-none absolute -inset-12 -z-10"
          }),(0,t.jsxs)("div",{
            className:`ckl-card rounded-3xl px-6 py-7 text-center sm:px-8 sm:py-8${"ko"===o?" break-keep":""}`,children:[(0,t.jsx)("span",{
              "aria-hidden":!0,className:"ckl-ring mx-auto block size-12",children:(0,t.jsx)("span",{
                className:"grid size-full place-items-center text-accent",children:(0,t.jsx)(i.Lock,{
                })
              })
            }),(0,t.jsxs)("p",{
              className:"mt-4 inline-flex items-center gap-2 rounded-full border border-accent-edge bg-accent-faint px-3 py-1 text-micro font-semibold tracking-wider text-accent uppercase",children:[(0,t.jsx)("span",{
                "aria-hidden":!0,className:"size-1.5 rounded-full bg-accent"
              }),h.label]
            }),(0,t.jsx)(r,{
              className:"mt-3 text-h4 font-semibold text-balance text-ink",children:h.title.replace(/\{
                b\
              }/g,a)
            }),(0,t.jsx)("p",{
              className:"mx-auto mt-2 max-w-[38ch] text-small leading-relaxed text-pretty text-ink-3",children:h.body.replace(/\{
                b\
              }/g,a)
            }),(0,t.jsx)("ul",{
              className:"mt-5 flex flex-wrap justify-center gap-2",children:h.chips.map((e,a)=>(0,t.jsxs)("li",{
                className:"ckl-chip inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-2 px-3 py-1.5 text-caption text-ink-2",children:[p[a],e]
              },e))
            }),(0,t.jsxs)("div",{
              className:"mt-6 grid gap-3 sm:grid-cols-2",children:[(0,t.jsxs)("a",{
                href:(0,l.appUrl)(o,"register"),target:"_blank",rel:"noopener","data-track":"cta_click","data-track-id":"checker_lock_app",className:"bc-cta inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cta px-4 text-body font-semibold whitespace-nowrap text-cta-ink",children:[h.open,(0,t.jsx)(i.Arrow,{
                })]
              }),(0,t.jsx)("a",{
                href:(0,l.appUrl)(o,"login"),target:"_blank",rel:"noopener","data-track":"cta_click","data-track-id":"checker_lock_login",className:"inline-flex min-h-12 items-center justify-center rounded-xl border border-edge px-4 text-body font-semibold whitespace-nowrap text-ink transition-colors hover:border-accent-edge hover:text-accent",children:h.login
              })]
            }),(0,t.jsx)("p",{
              className:"mt-4 text-caption text-ink-4",children:h.free
            })]
          })]
        })
      })]
    })
  }],81006),e.i(91883);
  var h=e.i(81130);
  let m={
    lead:"Liên kết tài khoản này với Backcom App để theo dõi hoàn phí theo từng ngày, quản lý ví và rút hoàn phí ở cùng một nơi.",cta:"Mở Backcom App"
  },b={
    lead:"Link this account in the Backcom App to track its rebates day by day, with your wallet and withdrawals in one place.",cta:"Open Backcom App"
  },f={
    lead:"이 계좌를 Backcom App에 연결하면 일별 캐시백 확인과 지갑·출금 관리를 한곳에서 할 수 있습니다.",cta:"Backcom App 열기"
  },k={
    lead:"Chưa liên kết Backcom.io? Mở tài khoản mới qua link Backcom.io hoặc chuyển đối tác (IB) theo hướng dẫn.",cta:"Xem Hướng Dẫn {b}",anchor:"da-co-tai-khoan"
  },g={
    lead:"Not linked to Backcom.io yet? Open a new account through the Backcom.io link, or change your partner (IB) with the guide.",cta:"See The {b} Guide",anchor:"existing-account"
  },j={
    lead:"아직 Backcom.io에 연결되지 않았나요? Backcom.io 링크로 새 계좌를 개설하거나 안내에 따라 파트너(IB)를 변경하세요.",cta:"{b} 가이드 보기",anchor:"existing-account"
  };
  e.s(["AppTrackCta",0,function(){
    let e=(0,s.useLocale)(),a="vi"===e?m:"ko"===e?f:b;
    return(0,t.jsxs)("div",{
      className:"mt-4 flex flex-col gap-3 rounded-xl border border-accent-edge bg-accent-faint p-4 sm:flex-row sm:items-center sm:justify-between",children:[(0,t.jsx)("p",{
        className:"text-small leading-snug text-ink-2",children:a.lead
      }),(0,t.jsxs)("a",{
        href:(0,l.appUrl)(e,"register"),target:"_blank",rel:"noopener","data-track":"cta_click","data-track-id":"checker_result_app",className:"bc-cta inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-cta px-4 text-small font-semibold whitespace-nowrap text-cta-ink",children:[a.cta,(0,t.jsx)(i.Arrow,{
        })]
      })]
    })
  },"BrokerGuideCta",0,function({
    slug:e,name:a
  }){
    let r=(0,s.useLocale)(),n="vi"===r?k:"ko"===r?j:g,o="vi"===r?"vi":"ko"===r&&h.KO_FULL?"ko":"en";
    return(0,t.jsxs)("div",{
      className:"mt-3",children:[(0,t.jsx)("p",{
        className:"text-small leading-snug text-ink-3",children:n.lead
      }),(0,t.jsxs)("a",{
        href:`/${o}/broker/${e}#${n.anchor}`,className:"mt-2 inline-flex items-center gap-1.5 text-small font-semibold text-accent hover:underline",children:[n.cta.replace("{b}",a),(0,t.jsx)(i.Arrow,{
        })]
      })]
    })
  }],83802);
  let y={
    liveApi:"Live API",mt5LoginId:"MT5 Login ID",mt5Id:"MT5 ID",platform:"Platform",email:"Email",lots:"lots",lotsHead:"Lots",symbolHead:"Symbol",cent:"Cent",unit:(e,t)=>`${e} ${t}`,rangeSuffix:"N",lotSuffix:" lot"
  },v={
    liveApi:"실시간 API",mt5LoginId:"MT5 로그인 ID",mt5Id:"MT5 로그인 ID",platform:"플랫폼",email:"이메일",lots:"랏",lotsHead:"랏",symbolHead:"상품",cent:"센트",unit:(e,t)=>`${e}${t}`,rangeSuffix:"일",lotSuffix:"랏"
  };
  e.s(["checkerChrome",0,function(e){
    return"ko"===e?v:y
  }],63566)
},68961,e=>{
  "use strict";
  var t=e.i(43476),a=e.i(71645),r=e.i(61745),n=e.i(48148);
  function o(e){
    return"object"==typeof e&&null!==e&&!Array.isArray(e)
  }function s(e){
    return Number(e)||0
  }function l(e){
    return"string"==typeof e?e:"number"==typeof e&&Number.isFinite(e)?String(e):""
  }function i(e){
    return"string"==typeof e?e:"number"==typeof e?0===e||Number.isNaN(e)?"":String(e):""
  }let c=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  function d(e){
    return e.trim().toLowerCase()
  }function x(e,t){
    let a=s(e),r=a>0&&a<.01?4:2,n=`$${a.toLocaleString("en-US",{minimumFractionDigits:r,maximumFractionDigits:r})}`,o=l(t);
    return""!==o&&"USD"!==o?`${n} ${o}`:n
  }function u(e){
    return s(e).toLocaleString("en-US",{
      maximumFractionDigits:2
    })
  }function p(e,t){
    return s(e).toLocaleString("en-US",{
      maximumFractionDigits:void 0===t?2:t
    })
  }function h(e){
    let t=i(e),a=t.split("-");
    return 3!==a.length?t:`${a[2]??""}/${a[1]??""}`
  }function m(e){
    let t=i(e),a=t.split("-");
    return 3!==a.length?t:`${a[2]??""}/${a[1]??""}/${a[0]??""}`
  }function b(e){
    return"USC"===l(e)
  }let f=[7,30,90];
  var k=e.i(58621),g=e.i(22878),j=e.i(50694),y=e.i(81006),v=e.i(76176),N=e.i(83802),w=e.i(63566);
  e.i(91883);
  var C=e.i(81130);
  let M={
    notConfigured:"errNotConfigured",badInput:"errEmail",tooMany:"errTooMany",unreachable:"errConn",badResponse:"errBadResponse",upstreamError:"errLookup"
  },B=new Set(Object.keys(M));
  function T({
    className:e
  }){
    return(0,t.jsx)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:e,"aria-hidden":"true",children:(0,t.jsx)("path",{
        d:"M5 12l5 5l10 -10"
      })
    })
  }function L({
    className:e
  }){
    return(0,t.jsxs)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:e,"aria-hidden":"true",children:[(0,t.jsx)("path",{
        d:"M18 6l-12 12"
      }),(0,t.jsx)("path",{
        d:"M6 6l12 12"
      })]
    })
  }function $({
    className:e
  }){
    return(0,t.jsxs)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:e,"aria-hidden":"true",children:[(0,t.jsx)("path",{
        d:"M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"
      }),(0,t.jsx)("path",{
        d:"M21 21l-6 -6"
      })]
    })
  }function _({
    className:e
  }){
    return(0,t.jsxs)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:e,"aria-hidden":"true",children:[(0,t.jsx)("path",{
        d:"M5 12l14 0"
      }),(0,t.jsx)("path",{
        d:"M13 18l6 -6"
      }),(0,t.jsx)("path",{
        d:"M13 6l6 6"
      })]
    })
  }let F="rounded-[20px] border bg-gradient-to-b from-surface-1 to-well p-[22px] text-[14px] text-chart-ink",I="ml-[6px] inline-block rounded-full border border-warn/30 bg-warn/[0.12] px-[7px] py-px align-[1px] text-[10px] font-bold tracking-[0.03em] text-warn";
  function A({
    query:e,cta:a,onClose:r
  }){
    let o=(0,n.useTranslations)("tools.checkers.vantage");
    return(0,t.jsxs)("div",{
      className:`relative ${F} border-warn/[0.34]`,children:[(0,t.jsx)(U,{
        onClose:r,label:o("ariaClose")
      }),(0,t.jsxs)("div",{
        className:"px-2 pb-2 pt-[14px] text-center",children:[(0,t.jsx)("div",{
          className:"mx-auto mb-[14px] flex h-[52px] w-[52px] items-center justify-center rounded-full border border-warn/30 bg-warn/[0.12] text-warn",children:(0,t.jsx)($,{
            className:"h-6 w-6"
          })
        }),(0,t.jsx)("h4",{
          className:"mb-[10px] text-[16.5px] font-extrabold text-ink",children:o("notFound")
        }),(0,t.jsx)("div",{
          className:"mb-3 inline-block max-w-full truncate rounded-full border border-edge-soft bg-surface-2 px-[14px] py-[6px] align-top font-mono text-[13px] text-chart-ink",children:e
        }),(0,t.jsx)("p",{
          className:"mx-auto mb-[18px] max-w-[400px] text-[13px] leading-[1.6] text-chart-label",children:o("notFoundDesc")
        }),(0,t.jsxs)("a",{
          href:a,className:"bc-cta inline-flex items-center gap-2 rounded-full bg-cta px-[22px] py-3 text-[12.5px] font-extrabold uppercase tracking-[0.04em] text-cta-ink no-underline transition hover:brightness-[1.06]",children:[o("ctaGuide"),(0,t.jsx)(_,{
            className:"h-[15px] w-[15px]"
          })]
        })]
      })]
    })
  }function D({
    lookup:e,onClose:o
  }){
    let l=(0,n.useTranslations)("tools.checkers.vantage"),c=(0,w.checkerChrome)((0,r.useLocale)()),d=(0,a.useMemo)(()=>e.accounts.map(e=>({
      mt5_account:e.mt5_account,cent:b(e.account_currency),periods:e.periods,lotsText:u(e.lots),rebateText:x(e.rebate)
    })),[e.accounts]),p=(0,a.useMemo)(()=>e.history.map((e,t)=>{
      var a,r;
      let n,o;
      return{
        key:`${t}|${e.mt5_account}|${e.date_from}|${e.date_to}`,period:(a=e.date_from,r=e.date_to,n=i(a),n===(o=i(r))?m(n):`${m(n)} → ${m(o)}`),mt5_account:e.mt5_account,cent:b(e.account_currency),lotsText:u(e.lots),rebateText:x(e.rebate,e.currency)
      }
    }),[e.history]),h=(0,a.useMemo)(()=>(function(e){
      if(0===e.length)return[];
      let t=new Map;
      for(let a of e){
        let e=a.date_from,r=t.get(e);
        void 0===r&&(r={
          reward:0,lots:0
        },t.set(e,r)),r.reward+=s(a.rebate),r.lots+=s(a.lots)
      }let a=[...t.keys()].sort(),r=a[0],n=a[a.length-1];
      if(void 0===r||void 0===n)return[];
      let o=new Date(`${r}T00:00:00Z`),l=new Date(`${n}T00:00:00Z`);
      if(Number.isNaN(o.getTime())||Number.isNaN(l.getTime()))return[];
      let i=[];
      for(;
      o.getTime()<=l.getTime()&&i.length<3653;
      ){
        let e=o.toISOString().slice(0,10),a=t.get(e);
        i.push({
          date:e,reward:void 0===a?0:Number(a.reward.toFixed(2)),lots:void 0===a?0:Number(a.lots.toFixed(2))
        }),o.setUTCDate(o.getUTCDate()+1)
      }return i
    })(e.history),[e.history]);
    return(0,t.jsxs)(R,{
      tone:"ok",icon:(0,t.jsx)(T,{
        className:"h-[15px] w-[15px]"
      }),title:l("found"),onClose:o,closeLabel:l("ariaClose"),children:[null!==e.profile?(0,t.jsxs)("div",{
        className:"mt-[14px] flex flex-col gap-px overflow-hidden rounded-[12px] border border-hairline",children:[""!==e.profile.name?(0,t.jsx)(X,{
          label:l("client"),value:e.profile.name
        }):null,""!==e.profile.email?(0,t.jsx)(X,{
          label:c.email,value:e.profile.email
        }):null,e.profile.mt5_accounts.length>0?(0,t.jsx)(X,{
          label:l("accounts"),value:e.profile.mt5_accounts.join(", ")
        }):null]
      }):null,(0,t.jsx)("div",{
        className:"mt-[14px] flex items-center justify-between gap-[10px] rounded-[14px] border border-accent/[0.28] bg-[linear-gradient(100deg,transparent_35%,var(--color-accent-faint))] px-[18px] py-4",children:(0,t.jsxs)("div",{
          children:[(0,t.jsx)("div",{
            className:"text-[11px] font-bold uppercase tracking-[0.05em] text-chart-label",children:l("totalLabel")
          }),(0,t.jsx)("div",{
            className:"text-[28px] font-black leading-[1.1] tracking-[-0.02em] text-accent",children:x(e.totals.rebate,e.totals.currency)
          }),(0,t.jsxs)("div",{
            className:"mt-[3px] text-[12px] text-chart-axis",children:[c.unit(u(e.totals.lots),c.lots)," · ",c.unit(e.history.length,l("periods"))]
          })]
        })
      }),d.length>0?(0,t.jsxs)(t.Fragment,{
        children:[(0,t.jsx)(P,{
          title:l("accTitle"),meta:String(d.length),className:"mt-[14px]"
        }),(0,t.jsx)("div",{
          className:"mt-[10px] flex flex-col gap-2",children:d.map(e=>(0,t.jsxs)("div",{
            className:"flex items-center gap-3 rounded-[12px] border border-hairline bg-surface-1 px-[14px] py-3 transition-colors hover:border-accent/30 hover:bg-cta/[0.05]",children:[(0,t.jsxs)("span",{
              className:"font-mono text-[14px] font-bold text-ink",children:[e.mt5_account,e.cent?(0,t.jsx)("span",{
                className:I,children:c.cent
              }):null]
            }),(0,t.jsxs)("span",{
              className:"mr-[2px] flex-1 text-right text-[12px] text-chart-axis",children:[c.unit(e.periods,l("periods"))," · ",c.unit(e.lotsText,c.lots)]
            }),(0,t.jsx)("span",{
              className:"min-w-[70px] text-right font-mono text-[15px] font-extrabold text-accent",children:e.rebateText
            })]
          },e.mt5_account))
        })]
      }):null,(0,t.jsx)(E,{
        daily:h
      }),p.length>0?(0,t.jsxs)(t.Fragment,{
        children:[(0,t.jsx)(P,{
          title:l("histTitle"),meta:c.unit(p.length,l("periods")),className:"mt-4"
        }),(0,t.jsx)("div",{
          className:"mt-3 max-h-[340px] overflow-auto rounded-[14px] border border-hairline bg-surface-1",children:(0,t.jsxs)("table",{
            className:"w-full min-w-[440px] border-separate border-spacing-0 text-[13px]",children:[(0,t.jsx)("thead",{
              children:(0,t.jsxs)("tr",{
                children:[(0,t.jsx)(V,{
                  children:l("colPeriod")
                }),(0,t.jsx)(V,{
                  align:"right",children:"MT5"
                }),(0,t.jsx)(V,{
                  align:"right",children:c.lotsHead
                }),(0,t.jsx)(V,{
                  align:"right",children:l("colRebate")
                })]
              })
            }),(0,t.jsx)("tbody",{
              children:p.map(e=>(0,t.jsxs)("tr",{
                className:"even:[&>td]:bg-surface-1",children:[(0,t.jsx)("td",{
                  className:"whitespace-nowrap border-b border-hairline px-[14px] py-[10px] font-semibold text-chart-ink",children:e.period
                }),(0,t.jsxs)("td",{
                  className:"whitespace-nowrap border-b border-hairline px-[14px] py-[10px] text-right font-mono text-chart-label",children:[e.mt5_account,e.cent?(0,t.jsx)("span",{
                    className:I,children:c.cent
                  }):null]
                }),(0,t.jsx)("td",{
                  className:"whitespace-nowrap border-b border-hairline px-[14px] py-[10px] text-right font-mono text-chart-label",children:e.lotsText
                }),(0,t.jsx)("td",{
                  className:"whitespace-nowrap border-b border-hairline px-[14px] py-[10px] text-right font-mono font-bold text-accent",children:e.rebateText
                })]
              },e.key))
            }),(0,t.jsx)("tfoot",{
              children:(0,t.jsxs)("tr",{
                children:[(0,t.jsx)("td",{
                  className:"sticky bottom-0 border-t border-edge-soft bg-surface-2 px-[14px] py-[11px] font-extrabold text-ink",children:l("total")
                }),(0,t.jsx)("td",{
                  className:"sticky bottom-0 border-t border-edge-soft bg-surface-2 px-[14px] py-[11px]"
                }),(0,t.jsx)("td",{
                  className:"sticky bottom-0 border-t border-edge-soft bg-surface-2 px-[14px] py-[11px] text-right font-extrabold text-ink-3",children:u(e.totals.lots)
                }),(0,t.jsx)("td",{
                  className:"sticky bottom-0 border-t border-edge-soft bg-surface-2 px-[14px] py-[11px] text-right font-extrabold text-accent",children:x(e.totals.rebate,e.totals.currency)
                })]
              })
            })]
          })
        })]
      }):null,(0,t.jsx)(N.AppTrackCta,{
      })]
    })
  }function E({
    daily:e
  }){
    let o=(0,n.useTranslations)("tools.checkers.vantage"),l=(0,w.checkerChrome)((0,r.useLocale)()),[i,c]=(0,a.useState)(30),[d,u]=(0,a.useState)(null),m=(0,a.useRef)(null),b=`${(0,a.useId)()}-area`,k=(0,a.useMemo)(()=>(function(e,t){
      if(e.length<2)return null;
      let a=e.slice(Math.max(0,e.length-t)),r=a.length;
      if(0===r)return null;
      let n=a.map(e=>s(e.reward)),o=a.map(e=>s(e.lots)),l=Math.max(...n,1e-4),i=Math.max(...o,1e-4),c=e=>r>1?e/(r-1)*640:320,d=(e,t)=>14+(1-(t>0?e/t:0))*156,x=(e,t)=>e.map((e,a)=>`${a?"L":"M"}${c(a).toFixed(1)} ${d(e,t).toFixed(1)}`).join(" "),u=x(n,l),p=x(o,i),h=`${u} L ${c(r-1).toFixed(1)} 180 L ${c(0).toFixed(1)} 180 Z`,m=a.map((e,t)=>({
        x:r>1?t/(r-1)*100:50,ry:d(n[t]??0,l)/180*100,ly:d(o[t]??0,i)/180*100,date:e.date,reward:n[t]??0,lots:o[t]??0
      })),b=a[0],f=a[r-1];
      return{
        points:m,rebatePath:u,lotsPath:p,areaPath:h,totalRebate:n.reduce((e,t)=>e+t,0),totalLots:o.reduce((e,t)=>e+t,0),activeDays:n.filter(e=>e>0).length,dayCount:r,firstDate:void 0===b?"":b.date,lastDate:void 0===f?"":f.date
      }
    })(e,i),[e,i]),g=(0,a.useCallback)(e=>{
      c(e),u(null)
    },[]);
    if(null===k)return null;
    let j=d??null;
    return(0,t.jsxs)("div",{
      className:"mt-[14px] rounded-[16px] border border-hairline bg-surface-1 px-4 pb-3 pt-4",children:[(0,t.jsxs)("div",{
        className:"flex items-start justify-between gap-3",children:[(0,t.jsxs)("div",{
          children:[(0,t.jsx)("div",{
            className:"text-[11px] font-extrabold uppercase tracking-[0.06em] text-chart-label",children:o("chTitle")
          }),(0,t.jsxs)("div",{
            className:"mt-2 flex gap-[13px]",children:[(0,t.jsxs)("span",{
              className:"inline-flex items-center gap-[6px] text-[11.5px] font-bold text-accent",children:[(0,t.jsx)("span",{
                className:"inline-block h-0 w-[14px] rounded-sm border-t-[2.5px] border-solid border-current"
              }),o("chRebate")]
            }),(0,t.jsxs)("span",{
              className:"inline-flex items-center gap-[6px] text-[11.5px] font-bold text-series-2",children:[(0,t.jsx)("span",{
                className:"inline-block h-0 w-[14px] rounded-sm border-t-[2.5px] border-dashed border-current"
              }),o("chVolume")]
            })]
          })]
        }),(0,t.jsx)("div",{
          role:"group","aria-label":o("ariaChartRange"),className:"inline-flex shrink-0 gap-[2px] rounded-[11px] border border-hairline bg-well p-1",children:f.map(e=>(0,t.jsxs)("button",{
            type:"button","aria-pressed":e===i,onClick:()=>g(e),className:["rounded-lg px-[10px] py-[5px] text-[11px] font-bold transition",e===i?"bc-cta bg-cta text-cta-ink":"text-chart-label hover:bg-surface-2 hover:text-ink"].join(" "),children:[e,l.rangeSuffix]
          },e))
        })]
      }),(0,t.jsxs)("div",{
        className:"mb-1 mt-3 min-h-[30px] leading-[1.1]",children:[(0,t.jsx)("span",{
          className:"bg-[linear-gradient(100deg,var(--color-ink)_0%,var(--color-accent)_120%)] bg-clip-text text-[27px] font-extrabold text-transparent",children:x(null===j?k.totalRebate:j.reward)
        }),(0,t.jsx)("small",{
          className:"ml-2 text-[12px] text-chart-axis",children:null===j?`${l.unit(p(k.totalLots,2),l.lots)} \xb7 ${l.unit(k.dayCount,o("chDays"))}`:`${l.unit(p(j.lots,2),l.lots)} \xb7 ${h(j.date)}`
        })]
      }),(0,t.jsxs)("div",{
        ref:m,className:"relative mt-1 h-[170px] touch-pan-y",onPointerMove:e=>{
          let t=m.current?.getBoundingClientRect();
          if(void 0===t||0===t.width||0===k.points.length)return;
          let a=(e.clientX-t.left)/t.width,r=k.points[Math.round((a<0?0:a>1?1:a)*(k.points.length-1))];
          void 0!==r&&u(r)
        },onPointerLeave:()=>u(null),children:[(0,t.jsxs)("svg",{
          viewBox:"0 0 640 180",preserveAspectRatio:"none",className:"block h-full w-full overflow-visible","aria-hidden":"true",children:[(0,t.jsx)("defs",{
            children:(0,t.jsxs)("linearGradient",{
              id:b,x1:"0",y1:"0",x2:"0",y2:"1",children:[(0,t.jsx)("stop",{
                offset:"0%",style:{
                  stopColor:"var(--color-accent)"
                },stopOpacity:"0.28"
              }),(0,t.jsx)("stop",{
                offset:"100%",style:{
                  stopColor:"var(--color-accent)"
                },stopOpacity:"0"
              })]
            })
          }),(0,t.jsx)("path",{
            d:k.areaPath,fill:`url(#${b})`,stroke:"none"
          }),(0,t.jsx)("path",{
            d:k.lotsPath,fill:"none",className:"stroke-series-2",strokeWidth:1.8,strokeDasharray:"4 3",strokeLinejoin:"round",strokeLinecap:"round",opacity:.85,vectorEffect:"non-scaling-stroke"
          }),(0,t.jsx)("path",{
            d:k.rebatePath,fill:"none",className:"stroke-accent",strokeWidth:2.5,strokeLinejoin:"round",strokeLinecap:"round",vectorEffect:"non-scaling-stroke"
          })]
        }),null!==j?(0,t.jsxs)(t.Fragment,{
          children:[(0,t.jsx)("span",{
            className:"pointer-events-none absolute bottom-0 top-0 w-px -translate-x-[0.5px] bg-accent/40",style:{
              left:`${j.x}%`
            }
          }),(0,t.jsx)("span",{
            className:"pointer-events-none absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-series-2 shadow-[0_0_0_3px_var(--color-surface-1)]",style:{
              left:`${j.x}%`,top:`${j.ly}%`
            }
          }),(0,t.jsx)("span",{
            className:"pointer-events-none absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_3px_var(--color-surface-1)]",style:{
              left:`${j.x}%`,top:`${j.ry}%`
            }
          })]
        }):null]
      }),(0,t.jsxs)("div",{
        className:"mt-[9px] flex items-center justify-between text-[11px] text-chart-axis",children:[(0,t.jsx)("span",{
          children:h(k.firstDate)
        }),(0,t.jsx)("span",{
          className:"text-[10px] uppercase tracking-[0.05em] opacity-70",children:l.unit(k.activeDays,o("chActive"))
        }),(0,t.jsx)("span",{
          children:h(k.lastDate)
        })]
      })]
    })
  }let S={
    ok:"border-accent/[0.28]",warn:"border-warn/[0.34]",err:"border-alert/[0.34]"
  },H={
    ok:"bg-cta/[0.16] text-accent",warn:"bg-warn/[0.16] text-warn",err:"bg-alert/[0.16] text-alert"
  };
  function R({
    tone:e,icon:a,title:r,onClose:n,closeLabel:o,children:s
  }){
    return(0,t.jsxs)("div",{
      className:`relative ${F} ${S[e]}`,children:[(0,t.jsx)(U,{
        onClose:n,label:o
      }),(0,t.jsxs)("div",{
        className:"flex items-center gap-[10px] pr-[34px] text-[15px] font-extrabold text-ink",children:[(0,t.jsx)("span",{
          className:`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full ${H[e]}`,children:a
        }),(0,t.jsx)("span",{
          children:r
        })]
      }),s]
    })
  }function U({
    onClose:e,label:a
  }){
    return(0,t.jsx)("button",{
      type:"button",onClick:e,"aria-label":a,className:"absolute right-[18px] top-[21px] z-10 flex h-8 w-8 items-center justify-center rounded-full border border-edge-soft bg-surface-1/[0.72] text-chart-label transition hover:border-alert/50 hover:bg-alert/[0.14] hover:text-down",children:(0,t.jsx)(L,{
        className:"h-[15px] w-[15px]"
      })
    })
  }function X({
    label:e,value:a
  }){
    return(0,t.jsxs)("div",{
      className:"flex items-center justify-between gap-3 px-[14px] py-[11px] text-[13.5px] odd:bg-surface-1 even:bg-surface-1",children:[(0,t.jsx)("span",{
        className:"text-chart-label",children:e
      }),(0,t.jsx)("b",{
        className:"break-all text-right font-mono font-bold text-ink",children:a
      })]
    })
  }function P({
    title:e,meta:a,className:r
  }){
    return(0,t.jsxs)("div",{
      className:["flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.06em] text-chart-label",r].filter(Boolean).join(" "),children:[(0,t.jsx)("span",{
        children:e
      }),(0,t.jsx)("small",{
        className:"text-[11.5px] font-semibold normal-case tracking-normal text-chart-axis",children:a
      })]
    })
  }function V({
    children:e,align:a
  }){
    return(0,t.jsx)("th",{
      className:["sticky top-0 z-[2] border-b border-hairline bg-surface-2 px-[14px] py-[11px] text-[10.5px] font-bold uppercase tracking-[0.06em] text-chart-axis","right"===a?"text-right":"text-left"].join(" "),children:e
    })
  }function K(){
    return(0,t.jsxs)("div",{
      className:`${F} border-hairline`,"aria-hidden":"true",children:[(0,t.jsx)("div",{
        className:"h-[14px] w-2/5 rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsx)("div",{
        className:"mt-3 h-[14px] w-[70%] rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsx)("div",{
        className:"mt-3 h-[14px] w-[55%] rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsx)("div",{
        className:"mt-4 h-[74px] rounded-[12px] bg-surface-2 motion-safe:animate-pulse"
      })]
    })
  }e.s(["default",0,function({
    brokerHref:e,showHeading:i=!0,className:x,locked:u=!1
  }){
    let p=(0,n.useTranslations)("tools.checkers.vantage"),h=(0,r.useLocale)(),m=(0,w.checkerChrome)(h),b=(0,a.useId)(),f=`${b}-email`,[N,T]=(0,a.useState)(""),[$,_]=(0,a.useState)({
      kind:"idle"
    }),I=(0,a.useRef)(null),E=e??`/${"ko"===h?C.KO_FULL?"ko":"en":h}/broker/vantage`,S=(0,a.useCallback)(async()=>{
      let e,t=d(N);
      if(""===t)return void _({
        kind:"error",messageKey:"errEmpty"
      });
      if(!(""!==(e=d(t))&&!(e.length>254)&&c.test(e)))return void _({
        kind:"error",messageKey:"errEmail"
      });
      _({
        kind:"loading"
      });
      try{
        let e=new URLSearchParams({
          q:t
        }),a=await fetch(`/api/checkers/vantage/lookup?${e.toString()}`,{
          cache:"no-store"
        }),r=await a.json();
        if(!a.ok)return void _({
          kind:"error",messageKey:function(e){
            if("string"==typeof e&&B.has(e)){
              let t=M[e];
              if(void 0!==t)return t
            }return"errLookup"
          }("object"!=typeof r||null===r||Array.isArray(r)?null:Object.hasOwn(r,"error")?Reflect.get(r,"error"):null)
        });
        _({
          kind:"result",result:function(e,t){
            if(!e.ok)return{
              kind:"error"
            };
            let a=function(e){
              let t=o(e)?e:{
              },a=t.profile,r=null;
              if(o(a)){
                let e=a.mt5_accounts;
                r={
                  name:l(a.name),email:l(a.email),mt5_accounts:Array.isArray(e)?e.map(e=>l(e)).filter(e=>""!==e):[]
                }
              }let n=o(t.totals)?t.totals:{
              },i={
                rebate:s(n.rebate),lots:s(n.lots),currency:l(n.currency)||"USD"
              },c=Array.isArray(t.accounts)?t.accounts:[],d=[];
              for(let e of c)o(e)&&d.push({
                mt5_account:l(e.mt5_account),account_currency:l(e.account_currency),rebate:s(e.rebate),lots:s(e.lots),periods:s(e.periods)
              });
              let x=Array.isArray(t.history)?t.history:[],u=[];
              for(let e of x)o(e)&&u.push({
                date_from:l(e.date_from),date_to:l(e.date_to),mt5_account:l(e.mt5_account),rebate:s(e.rebate),lots:s(e.lots),currency:l(e.currency),account_currency:l(e.account_currency)
              });
              return{
                query:l(t.query),found:!!t.found,profile:r,totals:i,accounts:d,history:u
              }
            }(e.body);
            return a.found?{
              kind:"found",lookup:a
            }:{
              kind:"notFound",query:""!==a.query?a.query:t
            }
          }({
            ok:!0,body:r
          },t)
        })
      }catch{
        _({
          kind:"error",messageKey:"errConn"
        })
      }
    },[N]);
    (0,a.useEffect)(()=>{
      ("result"===$.kind||"error"===$.kind)&&I.current?.scrollIntoView({
        behavior:"smooth",block:"nearest"
      })
    },[$]);
    let H="loading"===$.kind,U=()=>_({
      kind:"idle"
    });
    return(0,t.jsx)(y.CheckerLock,{
      locked:u,broker:"Vantage",titleAs:i?"h2":"p",children:(0,t.jsxs)("div",{
        className:["mx-auto flex w-full max-w-[680px] flex-col gap-4",x].filter(Boolean).join(" "),children:[(0,t.jsxs)("div",{
          className:(0,g.fxCx)(F,"border-hairline",(0,k.fxElevatedPanel)()),children:[(0,t.jsxs)("div",{
            className:"mb-[18px] flex flex-wrap items-center justify-between gap-[10px] border-b border-hairline pb-[18px]",children:[(0,t.jsx)(j.BrandLockup,{
              broker:"vantage"
            }),(0,t.jsxs)("span",{
              className:"inline-flex items-center gap-[6px] rounded-full border border-accent-edge bg-accent-faint px-[11px] py-[5px] text-[11px] font-bold uppercase tracking-[0.05em] text-accent",children:[(0,t.jsx)("span",{
                className:"h-[7px] w-[7px] rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)] motion-safe:animate-pulse"
              }),m.liveApi]
            })]
          }),i?(0,t.jsxs)(t.Fragment,{
            children:[(0,t.jsx)("h3",{
              className:"mb-[6px] text-[18px] font-extrabold text-ink",children:(0,v.titleCase)(p("title"))
            }),(0,t.jsx)("p",{
              className:"mb-[18px] text-[13px] leading-[1.55] text-chart-label",children:p("desc")
            })]
          }):null,(0,t.jsxs)("div",{
            className:"mb-[18px] flex flex-col gap-[7px]",children:[(0,t.jsx)("label",{
              htmlFor:f,className:"text-[11px] font-bold uppercase tracking-[0.05em] text-chart-axis",children:p("emailLabel")
            }),(0,t.jsx)("input",{
              id:f,type:"email",inputMode:"email",autoComplete:"email",maxLength:254,"aria-label":p("ariaEmail"),placeholder:"youremail@gmail.com",value:N,onChange:e=>T(e.target.value),onKeyDown:e=>{
                "Enter"===e.key&&S()
              },className:"h-[46px] w-full rounded-[12px] border border-edge-soft bg-surface-1 px-[14px] text-[14px] text-ink outline-none transition-colors focus:border-accent/50 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            })]
          }),(0,t.jsxs)("button",{
            type:"button",disabled:H,onClick:()=>void S(),className:"bc-cta inline-flex h-[50px] w-full items-center justify-center gap-[9px] rounded-[13px] bg-cta text-[15px] font-extrabold capitalize text-cta-ink transition disabled:cursor-wait disabled:opacity-75 hover:brightness-[1.06]",children:[H?(0,t.jsx)("span",{
              className:"h-[17px] w-[17px] shrink-0 rounded-full border-[2.5px] border-cta-ink/[0.22] border-t-cta-ink motion-safe:animate-spin"
            }):null,(0,t.jsx)("span",{
              children:p(H?"checking":"btnLabel")
            })]
          }),(0,t.jsx)("p",{
            className:"mt-4 text-[12px] leading-[1.55] text-chart-axis",children:p("note")
          })]
        }),(0,t.jsxs)("div",{
          ref:I,"aria-live":"polite","aria-busy":H,children:["loading"===$.kind?(0,t.jsx)(K,{
          }):null,"error"===$.kind?(0,t.jsx)(R,{
            tone:"err",icon:(0,t.jsx)(L,{
              className:"h-[15px] w-[15px]"
            }),title:p($.messageKey),onClose:U,closeLabel:p("ariaClose")
          }):null,"result"===$.kind&&"error"===$.result.kind?(0,t.jsx)(R,{
            tone:"err",icon:(0,t.jsx)(L,{
              className:"h-[15px] w-[15px]"
            }),title:p("errLookup"),onClose:U,closeLabel:p("ariaClose")
          }):null,"result"===$.kind&&"notFound"===$.result.kind?(0,t.jsx)(A,{
            query:$.result.query,cta:E,onClose:U
          }):null,"result"===$.kind&&"found"===$.result.kind?(0,t.jsx)(D,{
            lookup:$.result.lookup,onClose:U
          }):null]
        })]
      })
    })
  }],68961)
},51370,e=>{
  "use strict";
  var t=e.i(43476),a=e.i(71645),r=e.i(61745),n=e.i(48148);
  function o(e){
    return"object"==typeof e&&null!==e&&!Array.isArray(e)
  }function s(e){
    return Number(e)||0
  }function l(e){
    return"string"==typeof e?e:""
  }let i=/^\d{
    4,12
  }$/,c=[{
    id:2,label:"IB2"
  }],d=["today","yesterday","last7days","thisMonth","lastMonth","thisYear"];
  d.slice(0,5);
  var x=e.i(58621),u=e.i(22878),p=e.i(50694),h=e.i(81006),m=e.i(76176),b=e.i(83802),f=e.i(63566);
  let k={
    notConfigured:"errNotConfigured",badInput:"errInvalid",tooMany:"errTooMany",unreachable:"errConn",badResponse:"errBadResponse",upstreamError:"errReady"
  },g=new Set(Object.keys(k));
  function j(){
    return(0,t.jsx)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round",strokeLinejoin:"round",className:"h-[15px] w-[15px]","aria-hidden":"true",children:(0,t.jsx)("path",{
        d:"M20 6 9 17l-5-5"
      })
    })
  }function y(){
    return(0,t.jsx)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round",className:"h-[15px] w-[15px]","aria-hidden":"true",children:(0,t.jsx)("path",{
        d:"M18 6 6 18M6 6l12 12"
      })
    })
  }function v(){
    return(0,t.jsxs)("svg",{
      viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",className:"h-[15px] w-[15px]","aria-hidden":"true",children:[(0,t.jsx)("circle",{
        cx:"12",cy:"12",r:"10"
      }),(0,t.jsx)("path",{
        d:"M12 8v4M12 16h.01"
      })]
    })
  }let N="rounded-[20px] border bg-gradient-to-b from-surface-1 to-well p-[22px] text-[14px] text-chart-ink";
  function w({
    id:e,result:a,clientShare:o,onClose:s
  }){
    var l;
    let i=(0,n.useTranslations)("tools.checkers.xm"),c=(0,f.checkerChrome)((0,r.useLocale)()),x=i("ariaClose");
    if("notReady"===a.kind){
      let e="upstreamError"===a.reason?"errConn":"errReady";
      return(0,t.jsx)(M,{
        tone:"err",icon:(0,t.jsx)(y,{
        }),title:i(e),onClose:s,closeLabel:x
      })
    }if("notFound"===a.kind)return(0,t.jsxs)(M,{
      tone:"warn",icon:(0,t.jsx)(v,{
      }),title:i("notFound"),onClose:s,closeLabel:x,children:[(0,t.jsx)(B,{
        children:(0,t.jsx)(T,{
          label:c.mt5Id,value:`${e} — ${i("notFoundSub")}`
        })
      }),(0,t.jsx)(b.BrokerGuideCta,{
        slug:"xm",name:"XM"
      })]
    });
    let u=a.trader,p=null===a.stats?null:(l=a.stats,d.map(e=>{
      let t=l[e],a=null===t?null:t.autoRebate,r=null===t?null:t.lots,n=null===a?null:a*o;
      return{
        period:e,rebate:n,lots:r,rebateText:null==n?"—":`$${parseFloat(String(n)).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}`,lotsText:null==r||0===r?"—":`${parseFloat(String(r)).toFixed(2)} lots`,zero:!n&&!r,fullWidth:"thisYear"===e
      }
    }));
    return(0,t.jsxs)(M,{
      tone:"ok",icon:(0,t.jsx)(j,{
      }),title:i("found"),onClose:s,closeLabel:x,children:[(0,t.jsxs)(B,{
        children:[(0,t.jsx)(T,{
          label:c.mt5Id,value:e
        }),null!==u&&""!==u.platform?(0,t.jsx)(T,{
          label:c.platform,value:u.platform
        }):null,null!==u&&""!==u.accountType?(0,t.jsx)(T,{
          label:i("accType"),value:u.accountType
        }):null,null!==u&&""!==u.registrationDate?(0,t.jsx)(T,{
          label:i("regDate"),value:u.registrationDate
        }):null]
      }),null===p?(0,t.jsx)(B,{
        children:(0,t.jsx)(T,{
          label:"",value:i("noStats")
        })
      }):(0,t.jsx)(L,{
        cells:p
      }),(0,t.jsx)(b.AppTrackCta,{
      })]
    })
  }let C={
    ok:{
      border:"border-accent/[0.28]",badge:"bg-cta/[0.16] text-accent"
    },warn:{
      border:"border-warn/[0.34]",badge:"bg-warn/[0.16] text-warn"
    },err:{
      border:"border-alert/[0.34]",badge:"bg-alert/[0.16] text-alert"
    }
  };
  function M({
    tone:e,icon:a,title:r,onClose:n,closeLabel:o,children:s
  }){
    let l=C[e];
    return(0,t.jsxs)("div",{
      className:`relative ${N} ${l.border}`,children:[(0,t.jsx)("button",{
        type:"button",onClick:n,"aria-label":o,className:"absolute right-[18px] top-[21px] flex h-8 w-8 items-center justify-center rounded-full border border-edge-soft bg-surface-1/[0.72] text-chart-label transition hover:border-alert/50 hover:bg-alert/[0.14] hover:text-down",children:(0,t.jsx)("svg",{
          viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",className:"h-[15px] w-[15px]","aria-hidden":"true",children:(0,t.jsx)("path",{
            d:"M6 6l12 12M18 6L6 18"
          })
        })
      }),(0,t.jsxs)("div",{
        className:"flex items-center gap-[10px] pr-[34px] text-[15px] font-extrabold text-ink",children:[(0,t.jsx)("span",{
          className:`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full ${l.badge}`,children:a
        }),(0,t.jsx)("span",{
          children:r
        })]
      }),s]
    })
  }function B({
    children:e
  }){
    return(0,t.jsx)("div",{
      className:"mt-[14px] flex flex-col gap-px overflow-hidden rounded-[12px] border border-hairline",children:e
    })
  }function T({
    label:e,value:a
  }){
    return(0,t.jsxs)("div",{
      className:"flex items-center justify-between gap-3 px-[14px] py-[11px] text-[13.5px] odd:bg-surface-1 even:bg-surface-1",children:[(0,t.jsx)("span",{
        className:"text-chart-label",children:e
      }),(0,t.jsx)("b",{
        className:"font-mono font-bold text-ink",children:a
      })]
    })
  }function L({
    cells:e
  }){
    let a=(0,n.useTranslations)("tools.checkers.xm");
    return(0,t.jsxs)("div",{
      className:"mt-[14px] rounded-[16px] border border-hairline bg-surface-1 p-4",children:[(0,t.jsx)("div",{
        className:"mb-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-chart-label",children:a("statsTitle")
      }),(0,t.jsx)("div",{
        className:"grid grid-cols-2 gap-2 sm:grid-cols-3",children:e.map(e=>(0,t.jsxs)("div",{
          className:["rounded-[12px] border border-hairline bg-surface-1 px-[10px] py-3 text-center",e.fullWidth?"col-span-2 sm:col-span-3":""].filter(Boolean).join(" "),children:[(0,t.jsx)("div",{
            className:"mb-[5px] text-[11px] font-semibold uppercase tracking-[0.04em] text-chart-axis",children:a(e.period)
          }),(0,t.jsx)("div",{
            className:["text-[17px] font-extrabold leading-[1.15]",e.zero?"text-ink-dim":"text-accent"].join(" "),children:e.rebateText
          }),(0,t.jsx)("div",{
            className:"mt-[3px] text-[11px] text-chart-axis",children:e.lotsText
          })]
        },e.period))
      }),(0,t.jsx)("p",{
        className:"mt-3 text-[11px] leading-[1.5] text-chart-axis",children:a("shareNote")
      })]
    })
  }function $(){
    return(0,t.jsxs)("div",{
      className:`${N} border-hairline`,"aria-hidden":"true",children:[(0,t.jsx)("div",{
        className:"h-[14px] w-2/5 rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsx)("div",{
        className:"mt-3 h-[14px] w-[70%] rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsx)("div",{
        className:"mt-3 h-[14px] w-[55%] rounded-[7px] bg-surface-2 motion-safe:animate-pulse"
      }),(0,t.jsxs)("div",{
        className:"mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3",children:[(0,t.jsx)("div",{
          className:"h-[74px] rounded-[12px] bg-surface-2 motion-safe:animate-pulse"
        }),(0,t.jsx)("div",{
          className:"h-[74px] rounded-[12px] bg-surface-2 motion-safe:animate-pulse"
        }),(0,t.jsx)("div",{
          className:"h-[74px] rounded-[12px] bg-surface-2 motion-safe:animate-pulse"
        })]
      })]
    })
  }e.s(["default",0,function({
    clientShare:e=.9,showHeading:b=!0,className:j,locked:v=!1
  }){
    let C=(0,n.useTranslations)("tools.checkers.xm"),B=(0,f.checkerChrome)((0,r.useLocale)()),T=(0,a.useId)(),L=`${T}-id`,[_,F]=(0,a.useState)(""),[I,A]=(0,a.useState)({
      kind:"idle"
    }),[D,E]=(0,a.useState)(c),S=(0,a.useRef)(null);
    (0,a.useEffect)(()=>{
      if(v)return;
      let e=!0;
      return(async()=>{
        try{
          var t;
          let a,r=await fetch("/api/checkers/xm/profiles",{
            cache:"no-store"
          }),n=await r.json();
          if(!e)return;
          E((t="object"!=typeof n||null===n||Array.isArray(n)?null:Object.hasOwn(n,"profiles")?Reflect.get(n,"profiles"):null,(a=function(e){
            if(!Array.isArray(e))return[];
            let t=[];
            for(let a of e){
              if(!o(a))continue;
              let e=Math.trunc(s(a.id));
              2===e&&t.push({
                id:e,label:l(a.label)||`IB${e}`
              })
            }return t
          }(t)).length>0?a:c))
        }catch{
        }
      })(),()=>{
        e=!1
      }
    },[v]);
    let H=(0,a.useCallback)(async()=>{
      var e;
      let t=_.trim();
      if(""===t)return void A({
        kind:"error",messageKey:"errEmpty"
      });
      if(!i.test(t))return void A({
        kind:"error",messageKey:"errInvalid"
      });
      A({
        kind:"loading"
      });
      let a=await Promise.all(D.map(async e=>{
        try{
          let a=new URLSearchParams({
            id:t,profile:String(e.id)
          }),r=await fetch(`/api/checkers/xm/check?${a.toString()}`,{
            cache:"no-store"
          }),n=await r.json();
          return{
            ok:r.ok,body:n
          }
        }catch{
          return{
            ok:!1,body:null
          }
        }
      })),r=a.find(e=>!e.ok);
      void 0!==r&&a.every(e=>!e.ok)?A({
        kind:"error",messageKey:function(e){
          if("string"==typeof e&&g.has(e)){
            let t=k[e];
            if(void 0!==t)return t
          }return"errReady"
        }("object"!=typeof(e=r.body)||null===e||Array.isArray(e)?null:Object.hasOwn(e,"error")?Reflect.get(e,"error"):null)
      }):A({
        kind:"result",id:t,result:function(e){
          var t;
          let a=e.filter(e=>!!e.ok&&!!o(e.body)&&!!e.body.synced);
          if(0===a.length)return{
            kind:"notReady",reason:e.some(e=>!e.ok)?"upstreamError":"notSynced"
          };
          let r=a.filter(e=>o(e.body)&&!!e.body.found);
          if(0===r.length)return{
            kind:"notFound"
          };
          let n=r[0],i=void 0!==n&&o(n.body)?n.body:{
          },c=o(t=i.trader)?{
            platform:l(t.platform),accountType:l(t.accountType),registrationDate:l(t.registrationDate)
          }:null,x=r.map(e=>o(e.body)?e.body.traderStats:void 0).filter(e=>o(e));
          return{
            kind:"found",trader:c,stats:x.length>0?function(e){
              let t={
                today:null,yesterday:null,last7days:null,thisMonth:null,lastMonth:null,thisYear:null
              };
              for(let a of d){
                let r=0,n=0,l=!1;
                for(let t of e){
                  if(!o(t))continue;
                  let e=t[a];
                  null!=e&&(l=!0,o(e)&&(r+=s(e.autoRebate),n+=s(e.lots)))
                }t[a]=l?{
                  autoRebate:Number(r.toFixed(5)),lots:Number(n.toFixed(5))
                }:null
              }return t
            }(x):null
          }
        }(a)
      })
    },[D,_]);
    (0,a.useEffect)(()=>{
      ("result"===I.kind||"error"===I.kind)&&S.current?.scrollIntoView({
        behavior:"smooth",block:"nearest"
      })
    },[I]);
    let R="loading"===I.kind;
    return(0,t.jsx)(h.CheckerLock,{
      locked:v,broker:"XM",titleAs:b?"h2":"p",children:(0,t.jsxs)("div",{
        className:["mx-auto flex w-full max-w-[680px] flex-col gap-4",j].filter(Boolean).join(" "),children:[(0,t.jsxs)("div",{
          className:(0,u.fxCx)(N,"border-hairline",(0,x.fxElevatedPanel)()),children:[(0,t.jsxs)("div",{
            className:"mb-[18px] flex flex-wrap items-center justify-between gap-[10px] border-b border-hairline pb-[18px]",children:[(0,t.jsx)(p.BrandLockup,{
              broker:"xm"
            }),(0,t.jsxs)("span",{
              className:"inline-flex items-center gap-[6px] rounded-full border border-accent-edge bg-accent-faint px-[11px] py-[5px] text-[11px] font-bold uppercase tracking-[0.05em] text-accent",children:[(0,t.jsx)("span",{
                className:"h-[7px] w-[7px] rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)] motion-safe:animate-pulse"
              }),B.liveApi]
            })]
          }),b?(0,t.jsxs)(t.Fragment,{
            children:[(0,t.jsx)("h3",{
              className:"mb-[6px] text-[18px] font-extrabold text-ink",children:(0,m.titleCase)(C("title"))
            }),(0,t.jsx)("p",{
              className:"mb-[18px] text-[13px] leading-[1.55] text-chart-label",children:C("desc")
            })]
          }):null,(0,t.jsxs)("div",{
            className:"mb-[18px] flex flex-col gap-[7px]",children:[(0,t.jsx)("label",{
              htmlFor:L,className:"text-[11px] font-bold uppercase tracking-[0.05em] text-chart-axis",children:B.mt5LoginId
            }),(0,t.jsx)("input",{
              id:L,type:"text",inputMode:"numeric",autoComplete:"off",maxLength:12,"aria-label":C("ariaId"),placeholder:C("idPlaceholder"),value:_,onChange:e=>F(e.target.value.replace(/\D/g,"")),onKeyDown:e=>{
                "Enter"===e.key&&H()
              },className:"h-[46px] w-full rounded-[12px] border border-edge-soft bg-surface-1 px-[14px] text-[14px] text-ink outline-none transition-colors focus:border-accent/50 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            })]
          }),(0,t.jsxs)("button",{
            type:"button",disabled:R,onClick:()=>void H(),className:"bc-cta inline-flex h-[50px] w-full items-center justify-center gap-[9px] rounded-[13px] bg-cta text-[15px] font-extrabold capitalize text-cta-ink transition disabled:cursor-wait disabled:opacity-75 hover:brightness-[1.06]",children:[R?(0,t.jsx)("span",{
              className:"h-[17px] w-[17px] shrink-0 rounded-full border-[2.5px] border-cta-ink/[0.22] border-t-cta-ink motion-safe:animate-spin"
            }):null,(0,t.jsx)("span",{
              children:C(R?"checking":"btnLabel")
            })]
          }),(0,t.jsx)("p",{
            className:"mt-4 text-[12px] leading-[1.55] text-chart-axis",children:C("note")
          })]
        }),(0,t.jsxs)("div",{
          ref:S,"aria-live":"polite","aria-busy":R,children:["loading"===I.kind?(0,t.jsx)($,{
          }):null,"error"===I.kind?(0,t.jsx)(M,{
            tone:"err",icon:(0,t.jsx)(y,{
            }),title:C(I.messageKey),onClose:()=>A({
              kind:"idle"
            }),closeLabel:C("ariaClose")
          }):null,"result"===I.kind?(0,t.jsx)(w,{
            id:I.id,result:I.result,clientShare:e,onClose:()=>A({
              kind:"idle"
            })
          }):null]
        })]
      })
    })
  }],51370)
},36543,e=>{
  "use strict";
  e.s(["appUrl",0,function(e,t){
    return`https://app.backcom.io${"vi"===e?"/vi":""}/${t}`
  }])
},91883,e=>{
  "use strict";
  e.i(81130),e.i(6218),e.s([])
},86830,e=>{
  "use strict";
  e.i(6218);
  var t=e.i(81130);
  let a={
    "xm-checker":{
      title:"XM 캐시백 조회 도구 — MT5 로그인 ID로 확인 | Backcom.io",description:"MT5 로그인 ID를 입력해 XM 계좌가 Backcom.io 캐시백에 가입되어 있는지 확인하고, 일간·주간·월간 캐시백 수치를 조회하세요.",h1:"XM 캐시백 조회 도구",lead:"XM 계좌 ID(MT4/MT5)를 입력해 Backcom.io 캐시백 가입 여부를 확인하고 일간·주간·월간 캐시백을 조회하세요."
    },"hfm-checker":{
      title:"HFM 캐시백 조회 도구 – HFM 계좌·캐시백 확인 | Backcom.io",description:"HFM 계좌 ID(MT4/MT5) 또는 myHF 지갑 ID를 입력해 Backcom.io 캐시백 연결 여부를 확인하세요 — HFM 공식 API로 대조하며 90일 거래량 차트를 제공합니다.",h1:"HFM 캐시백 조회 도구",lead:null
    },"vantage-checker":{
      title:"Vantage 캐시백 조회 도구 — 가입 이메일로 확인 | Backcom.io",description:"Backcom.io의 Vantage 캐시백 조회 도구입니다. Vantage 가입 이메일을 입력해 연결된 계좌와 기간별 캐시백 내역을 확인하세요.",h1:"Vantage 캐시백 조회 도구",lead:"Vantage 가입 이메일을 입력하면 Backcom.io를 통해 캐시백이 적립되는 회원님의 모든 계좌를 확인할 수 있습니다."
    },"exness-checker":{
      title:"Exness 캐시백 조회·계산 도구 | Backcom.io",description:"Exness 계좌가 Backcom.io 캐시백에 연결되어 있는지 확인하고, 계좌 유형·상품·거래량별 캐시백을 바로 계산해 보세요.",h1:"Exness 캐시백 조회 도구",lead:null
    }
  },r=[{
    id:"xm-checker",slug:"xm-checker",heroOwner:"page",breadcrumbLeaf:"XM Checker",ogImage:"https://backcom.io/wp-content/uploads/2026/03/huong-dan-check-backcom-xm-1.png",seo:{
      vi:{
        title:"Backcom XM Checker - Công Cụ Tính Backcom XM Chi Tiết Nhất",description:"Backcom XM Checker giúp trader kiểm tra Backcom XM và tính toán hoàn phí giao dịch nhanh chóng. Nhập UID MT5 để xem số tiền đã hoàn, số lot giao chính xác nhất!",h1:"Backcom XM Checker",lead:"Nhập ID tài khoản XM (MT4/MT5) để kiểm tra tài khoản đã kích hoạt Backcom hay chưa và theo dõi số tiền hoàn phí theo ngày, tuần, tháng."
      },en:{
        title:"XM Checker — XM Rebate Calculator | Backcom.io",description:"XM Checker helps traders verify XM rebates and calculate trading cashback quickly and accurately. Check your XM rebate rate now.",h1:"Backcom XM Checker",lead:"Enter your XM account ID (MT4/MT5) to check whether it has activated Backcom and track your rebates by day, week and month."
      },ko:{
        title:"Backcom XM Checker - 도구 Tính Backcom XM Chi Tiết Nhất",jsonLdTitle:"Backcom XM Checker - Công Cụ Tính Backcom XM Chi Tiết Nhất",description:"Backcom XM Checker giúp trader kiểm tra Backcom XM và tính toán hoàn phí giao dịch nhanh chóng. Nhập UID MT5 để xem số tiền đã hoàn, số lot giao chính xác nhất!",h1:"Backcom XM Checker",lead:"XM 계정 ID(MT4/MT5)를 입력하여 Backcom 활성화 여부를 확인하고 일간·주간·월간 캐시백을 조회하세요."
      }
    }
  },{
    id:"hfm-checker",slug:"hfm-checker",heroOwner:"widget",breadcrumbLeaf:"HFM Checker – Kiểm Tra Tài Khoản Backcom HFM",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg",seo:{
      vi:{
        title:"HFM Checker - Kiểm Tra Tài Khoản Backcom HFM | Backcom.io",description:"Nhập ID tài khoản HFM (MT4/MT5) hoặc ID ví myHF để kiểm tra liên kết hoàn phí với Backcom.io — đối chiếu qua API chính thức HFM, kèm biểu đồ khối lượng 90 ngày.",h1:"Backcom HFM Checker",lead:null
      },en:{
        title:"HFM Checker – Verify Your HFM Account & Rebates | Backcom.io",description:"Enter your HFM account ID (MT4/MT5) or myHF wallet ID to check whether it is linked to Backcom.io rebates — verified via the official HFM API, with a 90-day volume chart.",h1:"Backcom HFM Checker",lead:null
      },ko:{
        title:"HFM 체커 – HFM 계좌 & 캐시백 확인 | Backcom.io",description:"HFM 계좌 ID(MT4/MT5) 또는 myHF 지갑 ID를 입력해 Backcom.io 캐시백 연결 여부를 확인하세요 — HFM 공식 API로 대조하며 90일 거래량 차트를 제공합니다.",h1:"Backcom HFM Checker",lead:null
      }
    }
  },{
    id:"vantage-checker",slug:"vantage-checker",heroOwner:"page",breadcrumbLeaf:"Vantage Checker",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg",seo:{
      vi:{
        title:"Kiểm Tra Hoàn Phí Vantage: Tra Cứu Bằng UID Hoặc Email",description:"Công cụ kiểm tra hoàn phí Vantage của Backcom.io — nhập UID/email để tra tài khoản đã liên kết và xem số tiền hoàn phí theo thời gian thực.",h1:"Backcom Vantage Checker",lead:"Nhập email đăng ký Vantage để xem toàn bộ tài khoản có hoàn phí (backcom) của bạn qua Backcom.io."
      },en:{
        title:"Vantage Checker — Check Your Vantage Rebates | Backcom.io",description:"Backcom.io's Vantage rebate checker — enter your UID/email to look up linked accounts and calculate your trading cashback instantly.",h1:"Backcom Vantage Checker",lead:"Enter your registered Vantage email to see all of your accounts earning rebates (backcom) through Backcom.io."
      },ko:{
        title:"Kiểm Tra Hoàn Phí Vantage: Tra Cứu Bằng UID Hoặc Email",description:"Công cụ kiểm tra hoàn phí Vantage của Backcom.io — nhập UID/email để tra tài khoản đã liên kết và xem số tiền hoàn phí theo thời gian thực.",h1:"Backcom Vantage Checker",lead:"Enter your registered Vantage email to see all of your accounts earning rebates (backcom) through Backcom.io."
      }
    }
  },{
    id:"exness-checker",slug:"exness-checker",heroOwner:"widget",breadcrumbLeaf:"Exness Checker",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Huong-Dan-Check-Backom-Exness.png",seo:{
      vi:{
        title:"Exness Checker - Công Cụ Tính Backcom Exness Chi Tiết Nhất",description:"Exness Checker giúp trader kiểm tra Backcom Exness và tính toán hoàn phí giao dịch nhanh chóng. Nhập UID MT5 để xem số tiền đã hoàn, số lot giao chính xác nhất!",h1:"Backcom Exness Checker",lead:null
      },en:{
        title:"Exness Checker — Exness Rebate Calculator | Backcom.io",description:"Exness Checker helps traders verify Exness rebates and calculate trading cashback quickly and accurately. Check your Exness rebate rate now.",h1:"Backcom Exness Checker",lead:null
      },ko:{
        title:"Exness Checker - 도구 Tính Backcom Exness Chi Tiết Nhất",jsonLdTitle:"Exness Checker - Công Cụ Tính Backcom Exness Chi Tiết Nhất",description:"Exness Checker giúp trader kiểm tra Backcom Exness và tính toán hoàn phí giao dịch nhanh chóng. Nhập UID MT5 để xem số tiền đã hoàn, số lot giao chính xác nhất!",h1:"Backcom Exness Checker",lead:null
      }
    }
  }],n=new Map(r.map(e=>[e.id,e]));
  r.map(e=>[e.slug,e]),e.s(["checkerSeo",0,function(e,r){
    return"ko"===r&&t.KO_FULL?a[e.id]:e.seo[r]
  },"getCheckerById",0,function(e){
    let t=n.get(e);
    if(!t)throw Error(`Kh\xf4ng c\xf3 checker n\xe0o mang id "${e}" trong CHECKER_ROUTES.`);
    return t
  }])
},76176,e=>{
  "use strict";
  e.s(["titleCase",0,function(e){
    return e?e.replace(/(?<![\p{
      L
    }\p{
      N
    }'’])(?<![\p{L}\p{N}]\.)(\p{L})/gu,e=>e.toLocaleUpperCase("vi-VN")):e}])},48148,22878,58621,e=>{"use strict";var t=e.i(61745);function a(e,t){return(...e)=>{try{return t(...e)}catch{throw Error(void 0)}}}let r=a(0,t.useTranslations);a(0,t.useFormatter),e.s(["useTranslations",0,r],48148);var n=e.i(47167);function o(...e){return"0"===n.default.env.NEXT_PUBLIC_BC_FX?"":e.filter(e=>e.length>0).join(" ")}e.s(["fxClass",0,o,"fxCx",0,function(...e){return e.filter(e=>"string"==typeof e&&e.length>0).join(" ")}],22878),e.s(["fxElevatedPanel",0,function(){return o("bc-fx-elev")},"fxPanelElevation",0,function(){return o("bc-fx-elev-1")}],58621)}]);