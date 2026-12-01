(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,46591,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  e.i(91883);
  var n=e.i(81130);
  let a={
    vi:{
      ad:"Quảng cáo",info:"Thông tin về quảng cáo",title:"Lưu ý trước khi bấm",body:"Đây là quảng cáo của sàn đối tác. Backcom.io là đối tác giới thiệu (IB): khi bạn giao dịch qua liên kết này, sàn trả hoa hồng IB cho Backcom.io và khoản hoàn phí của bạn được trích từ hoa hồng đó. Giao dịch Forex/CFD dùng đòn bẩy, rủi ro cao và có thể dẫn đến mất vốn."
    },en:{
      ad:"Advertisement",info:"About this ad",title:"Before you click",body:"This is an ad from a partner broker. Backcom.io is an introducing broker (IB): when you trade through this link, the broker pays Backcom.io an IB commission, and your rebate comes out of that commission. Forex/CFD trading uses leverage, is high-risk and can lead to losing money."
    },ko:{
      ad:"광고",info:"광고 안내",title:"클릭하기 전에",body:"파트너 브로커의 광고입니다. Backcom.io는 소개 브로커(IB)로서, 이 링크를 통해 거래하면 브로커가 Backcom.io에 IB 수수료를 지급하고 귀하의 리베이트는 그 수수료에서 지급됩니다. 레버리지를 사용하는 FX/CFD 거래는 위험이 높으며 원금 손실이 발생할 수 있습니다."
    }
  },s={
    ...a.ko,body:"파트너 브로커의 광고입니다. Backcom.io는 소개 브로커(IB)로서, 이 링크를 통해 거래하면 브로커가 Backcom.io에 IB 커미션을 지급하고 고객님의 캐시백은 그 커미션에서 지급됩니다. 레버리지를 사용하는 FX/CFD 거래는 위험이 높으며 원금 손실이 발생할 수 있습니다."
  };
  e.s(["AdLabel",0,function({
    locale:e
  }){
    let i=("ko"===e&&n.KO_FULL?s:a[e])??a.en,o=(0,r.useId)(),[l,c]=(0,r.useState)(!1),d=(0,r.useRef)(null),u=(0,r.useRef)("");
    return(0,r.useEffect)(()=>{
      if(!l)return;
      let e=e=>{
        d.current&&!d.current.contains(e.target)&&c(!1)
      },t=e=>{
        "Escape"===e.key&&c(!1)
      };
      return document.addEventListener("pointerdown",e),document.addEventListener("keydown",t),()=>{
        document.removeEventListener("pointerdown",e),document.removeEventListener("keydown",t)
      }
    },[l]),(0,t.jsxs)("div",{
      ref:d,className:"relative mb-2 flex items-center justify-between gap-2",onMouseLeave:()=>c(!1),children:[(0,t.jsx)("p",{
        className:"text-micro tracking-wider text-ink-dim uppercase",children:i.ad
      }),(0,t.jsx)("button",{
        type:"button","aria-label":i.info,"aria-describedby":o,"aria-expanded":l,onPointerDown:e=>{
          u.current=e.pointerType
        },onClick:()=>{
          let e=u.current;
          u.current="","mouse"===e?c(!0):c(e=>!e)
        },onMouseEnter:()=>{
          "touch"!==u.current&&"pen"!==u.current&&c(!0)
        },onFocus:e=>{
          e.currentTarget.matches(":focus-visible")&&c(!0)
        },onBlur:()=>c(!1),className:`-my-1.5 -mr-1.5 grid size-8 place-items-center rounded-full transition-colors hover:text-warn focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${l?"text-warn":"text-ink-dim"}`,children:(0,t.jsxs)("svg",{
          "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:"size-4",children:[(0,t.jsx)("circle",{
            cx:"12",cy:"12",r:"9"
          }),(0,t.jsx)("path",{
            d:"M12 11v5M12 8h.01"
          })]
        })
      }),(0,t.jsxs)("div",{
        id:o,role:"tooltip","data-nosnippet":!0,className:`absolute top-full right-0 z-30 mt-1.5 w-full max-w-[22rem] rounded-xl border border-hairline bg-surface-3 p-3.5 shadow-lg shadow-shade/40 ${l?"block":"hidden"}`,children:[(0,t.jsxs)("p",{
          className:"flex items-center gap-1.5 text-caption font-semibold text-warn",children:[(0,t.jsxs)("svg",{
            "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",strokeLinejoin:"round",className:"size-[15px] shrink-0",children:[(0,t.jsx)("path",{
              d:"M12 3 2 20h20L12 3z"
            }),(0,t.jsx)("path",{
              d:"M12 10v4M12 17h.01"
            })]
          }),i.title]
        }),(0,t.jsx)("p",{
          className:"mt-1.5 text-caption leading-relaxed text-ink-3",children:i.body
        })]
      })]
    })
  }])
},90631,e=>{
  "use strict";
  var t=e.i(71645),r=e.i(36152);
  e.s(["BlogElementorRuntime",0,function(){
    return(0,t.useEffect)(()=>{
      let e=document.querySelector("[data-bc-blog-body]");
      return e?(0,r.startCountdowns)(e):void 0
    },[]),null
  }])
},90087,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  let n=/\.(?:jpe?g|png|webp|gif|avif)(?:[?#].*)?$/i;
  function a(e){
    if(!e)return null;
    let t=null;
    for(let r of e.split(/,\s+/)){
      let[e,n]=r.trim().split(/\s+/),a=n?.endsWith("w")?parseInt(n,10):0;
      e&&(!t||a>t.w)&&(t={
        u:e,w:a
      })
    }return t?.u??null
  }function s(e){
    if(!e.closest("[data-bc-blog-body] .bct-article, [data-bc-zoom]"))return!1;
    let t=e.closest("a");
    return(!t||!!n.test(t.getAttribute("href")??""))&&e.getBoundingClientRect().width>=160
  }e.s(["BlogImageZoom",0,function({
    title:e,closeLabel:i,prevLabel:o,nextLabel:l
  }){
    let c=(0,r.useRef)(null),d=(0,r.useRef)(null),u=(0,r.useRef)([]),[h,m]=(0,r.useState)(-1),[p,x]=(0,r.useState)(0),[f,b]=(0,r.useState)(null),[g,v]=(0,r.useState)(""),[k,w]=(0,r.useState)(null),j=(0,r.useRef)(null),y=(0,r.useCallback)(e=>{
      let t,r,s,i,o=u.current[e];
      if(!o)return;
      let l=(t=o.closest("a"),r=o.parentElement?.tagName==="PICTURE"?o.parentElement:null,s=(t&&n.test(t.getAttribute("href")??"")?t.href:null)??a(r?.querySelector('source[type="image/webp"]')?.getAttribute("srcset"))??a(o.getAttribute("srcset"))??o.currentSrc??o.src,i=o.closest("figure")?.querySelector("figcaption")?.textContent?.trim()??"",{
        src:o.currentSrc||o.src,hi:s,alt:o.alt,caption:i||o.alt.trim(),w:o.naturalWidth||o.width,h:o.naturalHeight||o.height
      });
      if(m(e),b(l),v(l.src),w(null),l.hi!==l.src){
        let e=new Image;
        e.onload=()=>v(e=>e===l.src?l.hi:e),e.src=l.hi
      }
    },[]),N=(0,r.useCallback)(e=>{
      let t=u.current.length;
      t>1&&h>=0&&y((h+e+t)%t)
    },[h,y]);
    (0,r.useEffect)(()=>{
      let e=document.getElementById("bc-article");
      if(!e)return;
      let t=()=>e.querySelectorAll("img").forEach(e=>{
        s(e)&&(e.style.cursor="zoom-in")
      });
      t();
      let r=t=>{
        if(t.defaultPrevented||0!==t.button||t.metaKey||t.ctrlKey||t.shiftKey||t.altKey)return;
        let r=t.target?.closest?.("img");
        if(!(r instanceof HTMLImageElement)||!s(r))return;
        t.preventDefault(),u.current=Array.from(e.querySelectorAll("img")).filter(s),x(u.current.length),y(Math.max(0,u.current.indexOf(r)));
        let n=c.current;
        n&&!n.open&&(n.showModal(),document.documentElement.style.overflow="hidden")
      };
      return e.addEventListener("click",r),window.addEventListener("load",t),()=>{
        e.removeEventListener("click",r),window.removeEventListener("load",t)
      }
    },[y]),(0,r.useEffect)(()=>{
      let e=d.current;
      k&&e&&(e.scrollLeft=k.fx*e.scrollWidth-e.clientWidth/2,e.scrollTop=k.fy*e.scrollHeight-e.clientHeight/2)
    },[k]);
    let M=()=>c.current?.close(),C=p>1,E="grid size-11 place-items-center rounded-full border border-hairline bg-surface-1/90 text-ink shadow-lg shadow-shade/30 backdrop-blur-md hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
    return(0,t.jsx)("dialog",{
      ref:c,"aria-label":f?.caption||e,onClose:()=>{
        document.documentElement.style.overflow="",b(null),w(null)
      },onKeyDown:e=>{
        "ArrowLeft"===e.key?N(-1):"ArrowRight"===e.key&&N(1)
      },onClick:e=>{
        (e.target===e.currentTarget||void 0!==e.target.dataset.bcZoomBg)&&M()
      },onTouchStart:e=>{
        let t=e.touches[0];
        j.current=!k&&1===e.touches.length&&t?{
          x:t.clientX,y:t.clientY
        }:null
      },onTouchEnd:e=>{
        let t=j.current,r=e.changedTouches[0];
        if(j.current=null,!t||!r)return;
        let n=r.clientX-t.x;
        Math.abs(n)>60&&Math.abs(n)>1.5*Math.abs(r.clientY-t.y)&&N(n<0?1:-1)
      },className:"m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-ink backdrop:bg-scrim backdrop:backdrop-blur-sm",children:f&&(0,t.jsxs)("div",{
        "data-bc-zoom-bg":!0,className:"flex h-full flex-col",children:[(0,t.jsxs)("div",{
          "data-bc-zoom-bg":!0,className:"flex shrink-0 items-center justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5",children:[(0,t.jsx)("span",{
            className:C?"rounded-full border border-hairline bg-surface-1/90 px-3 py-1 text-caption text-ink-2 tabular-nums backdrop-blur-md":"",children:C?`${h+1} / ${p}`:""
          }),(0,t.jsx)("button",{
            type:"button","aria-label":i,onClick:M,className:E,children:(0,t.jsx)("svg",{
              "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",className:"size-[18px]",children:(0,t.jsx)("path",{
                d:"M6 6l12 12M18 6 6 18"
              })
            })
          })]
        }),(0,t.jsxs)("div",{
          ref:d,"data-bc-zoom-bg":!0,className:`relative min-h-0 flex-1 overscroll-contain ${k?"overflow-auto":"grid place-items-center overflow-hidden px-3 sm:px-16"}`,children:[(0,t.jsx)("img",{
            src:g,alt:f.alt,width:f.w||void 0,height:f.h||void 0,decoding:"async",draggable:!1,onClick:e=>{
              if(k)return w(null);
              let t=e.currentTarget.getBoundingClientRect();
              w({
                w:Math.min(Math.max(2*t.width,e.currentTarget.naturalWidth),3*t.width),fx:(e.clientX-t.left)/t.width,fy:(e.clientY-t.top)/t.height
              })
            },style:k?{
              width:k.w,maxWidth:"none",height:"auto"
            }:void 0,className:k?"mx-auto block cursor-zoom-out":"max-h-full w-auto max-w-full cursor-zoom-in rounded-xl object-contain shadow-2xl shadow-shade/40 transition-[opacity,scale] duration-200 ease-out select-none starting:scale-[0.97] starting:opacity-0 motion-reduce:transition-none"
          },f.hi),C&&!k&&(0,t.jsxs)(t.Fragment,{
            children:[(0,t.jsx)("button",{
              type:"button","aria-label":o,onClick:()=>N(-1),className:`${E} absolute top-1/2 left-3 hidden -translate-y-1/2 sm:grid`,children:(0,t.jsx)("svg",{
                "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:"size-5",children:(0,t.jsx)("path",{
                  d:"m15 18-6-6 6-6"
                })
              })
            }),(0,t.jsx)("button",{
              type:"button","aria-label":l,onClick:()=>N(1),className:`${E} absolute top-1/2 right-3 hidden -translate-y-1/2 sm:grid`,children:(0,t.jsx)("svg",{
                "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:"size-5",children:(0,t.jsx)("path",{
                  d:"m9 18 6-6-6-6"
                })
              })
            })]
          })]
        }),(0,t.jsx)("p",{
          "data-bc-zoom-bg":!0,className:"mx-auto min-h-[3rem] max-w-3xl shrink-0 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-center",children:f.caption&&(0,t.jsx)("span",{
            className:"inline-block rounded-xl border border-hairline bg-surface-1/90 px-3 py-1.5 text-small text-ink-2 backdrop-blur-md",children:f.caption
          })
        })]
      })
    })
  }])
},53993,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  let n="cubic-bezier(0.23, 1, 0.32, 1)",a=(e,t,r)=>Math.min(r,Math.max(t,e)),s=()=>!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,i=({
    value:e,defaultValue:i=0,onChange:o,onPreview:l,count:c=5,icon:d,labels:u=[],activeColor:h="#f5b400",idleColor:m="#52525b",tipColor:p="#27272a",tipTextColor:x="#f5f5f5",size:f=28,lift:b=6,magnify:g=1.15,riseDuration:v=320,popScale:k=1.3,showTip:w=!0,allowClear:j=!0,readOnly:y=!1,disabled:N=!1,ariaLabel:M="Rating",className:C=""
  })=>{
    let[E,L]=(0,r.useState)(i),S=a(e??E,0,c),$=!y&&!N,T=(0,r.useRef)(null),B=(0,r.useRef)(null),I=(0,r.useRef)(null),z=(0,r.useRef)([]),A=(0,r.useRef)([]),_=(0,r.useRef)([]),R=(0,r.useRef)({
      hover:null,pressing:!1,pointerId:null,settled:!1,rect:null,rtl:!1
    }),F=()=>{
      let{
        hover:e,settled:t,rtl:r
      }=R.current,n=null!==e&&!t,a=n?e+1:S,i=s();
      for(let t=0;
      t<c;
      t++){
        let r=A.current[t],s=_.current[t];
        if(!r||!s)continue;
        let o=n&&!i&&t<=e;
        r.style.transform=o?`translateY(${-b}px) scale(${t===e?g:1})`:"translateY(0px) scale(1)",s.dataset.lit=String(t<a)
      }let o=I.current;
      if(o)if(n&&w){
        let t=B.current,n=t?t.clientWidth/c:f,a=r?c-1-e:e,s="true"!==o.dataset.show;
        s&&(o.style.transition="none"),o.textContent=u[e]??String(e+1),o.style.transform=`translate(calc(${n*(a+.5)}px - 50%), 0)`,s&&(o.offsetWidth,o.style.transition=""),o.dataset.show="true"
      }else o.dataset.show="false"
    };
    (0,r.useLayoutEffect)(F);
    let W=e=>{
      e!==R.current.hover&&(R.current.hover=e,null!==e&&(R.current.settled=!1),F(),l?.(null===e?null:e+1))
    },P=(0,r.useRef)(W);
    P.current=W;
    let D=()=>{
      let e=B.current;
      e&&(R.current.rect=e.getBoundingClientRect(),R.current.rtl="rtl"===getComputedStyle(e).direction)
    },O=(e,t)=>{
      let{
        rect:r,pressing:n,rtl:s
      }=R.current;
      if(!r||!r.width||n&&(t<r.top-f||t>r.bottom+f))return null;
      let i=a(Math.floor((e-r.left)/r.width*c),0,c-1);
      return s?c-1-i:i
    },q=(t,r=!0)=>{
      void 0===e&&L(t),o?.(t),R.current.settled=!0,F();
      let a=_.current[t-1];
      r&&t>0&&k>1&&a&&"function"==typeof a.animate&&!s()&&(a.getAnimations().forEach(e=>e.cancel()),a.animate([{
        transform:"scale(1)",easing:n
      },{
        transform:`scale(${k})`,offset:.35,easing:n
      },{
        transform:"scale(1)"
      }],{
        duration:300
      }))
    },V=e=>{
      let{
        pressing:t,pointerId:r,hover:n
      }=R.current;
      if(t&&e.pointerId===r){
        if(R.current.pressing=!1,R.current.pointerId=null,"pointerup"===e.type&&null!==n){
          let e=n+1;
          q(j&&e===S?0:e)
        }"mouse"!==e.pointerType&&W(null)
      }
    };
    (0,r.useEffect)(()=>{
      let e=()=>{
        R.current.pressing=!1,R.current.pointerId=null,P.current(null)
      },t=()=>{
        document.hidden&&e()
      };
      return document.addEventListener("visibilitychange",t),window.addEventListener("blur",e),()=>{
        document.removeEventListener("visibilitychange",t),window.removeEventListener("blur",e)
      }
    },[]);
    let H=y?"span":"button",X=$&&w?Math.round(.9*f):0,U={
      "--pr-active":h,"--pr-idle":m,"--pr-tip":p,"--pr-tip-text":x,"--pr-size":`${f}px`,"--pr-gap":`${Math.round(.22*f)}px`,"--pr-room":`${b+X}px`,"--pr-rise":`${v}ms`
    };
    return(0,t.jsx)("div",{
      ref:T,role:y?"img":"radiogroup","aria-label":y?`${S} of ${c}`:M,"aria-disabled":N||void 0,className:`peek-rating${C?` ${
        C
      }`:""}`,style:U,onKeyDown:y?void 0:e=>{
        let t;
        if(!$)return;
        let r=+!j;
        switch(e.key){
          case"ArrowRight":case"ArrowUp":t=a(S+1,r,c);
          break;
          case"ArrowLeft":case"ArrowDown":t=a(S-1,r,c);
          break;
          case"Home":t=1;
          break;
          case"End":t=c;
          break;
          case"Backspace":case"Delete":if(!j)return;
          t=0;
          break;
          case" ":case"Enter":{
            let r=z.current.indexOf(e.target);
            if(-1===r)return;
            t=j&&r+1===S?0:r+1;
            break
          }default:return
        }e.preventDefault(),T.current?.setAttribute("data-instant","true"),R.current.hover=null,q(t,!1),z.current[Math.max(t,1)-1]?.focus()
      },children:(0,t.jsxs)("div",{
        ref:B,className:"peek-rating__row",onPointerEnter:e=>{
          $&&"mouse"===e.pointerType&&(T.current?.removeAttribute("data-instant"),D())
        },onPointerDown:e=>{
          if($&&0===e.button&&null===R.current.pointerId){
            T.current?.removeAttribute("data-instant");
            try{
              e.currentTarget.setPointerCapture(e.pointerId)
            }catch{
            }R.current.pointerId=e.pointerId,R.current.pressing=!0,D(),W(O(e.clientX,e.clientY))
          }
        },onPointerMove:e=>{
          if(!$)return;
          let{
            pressing:t,pointerId:r
          }=R.current;
          "mouse"!==e.pointerType&&!t||t&&e.pointerId!==r||(t||R.current.rect||D(),W(O(e.clientX,e.clientY)))
        },onPointerUp:V,onPointerCancel:V,onLostPointerCapture:V,onPointerLeave:()=>{
          R.current.pressing||W(null)
        },children:[$&&w?(0,t.jsx)("span",{
          ref:I,className:"peek-rating__tip","aria-hidden":"true"
        }):null,Array.from({
          length:c
        },(e,r)=>{
          let n=S===r+1,a=u[r]?`${r+1} of ${c}, ${u[r]}`:`${r+1} of ${c}`;
          return(0,t.jsx)(H,{
            ref:e=>{
              z.current[r]=e
            },type:y?void 0:"button",className:"peek-rating__star",role:y?void 0:"radio","aria-checked":y?void 0:n,"aria-label":y?void 0:a,"aria-hidden":y||void 0,tabIndex:$&&(0===S?0===r:n)?0:-1,children:(0,t.jsx)("span",{
              ref:e=>{
                A.current[r]=e
              },className:"peek-rating__lift",children:(0,t.jsx)("span",{
                ref:e=>{
                  _.current[r]=e
                },className:"peek-rating__glyph",children:d??(0,t.jsx)("svg",{
                  viewBox:"0 0 24 24",width:f,height:f,fill:"currentColor","aria-hidden":"true",children:(0,t.jsx)("path",{
                    d:"M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z",stroke:"currentColor",strokeWidth:"1.2",strokeLinejoin:"round"
                  })
                })
              })
            })
          },r)
        })]
      })
    })
  };
  var o=e.i(3466);
  let l={
    vi:{
      labels:["Tệ","Chưa tốt","Ổn","Hay","Rất hay"],aria:"Đánh giá bài viết",votes:"lượt",none:"Chưa có đánh giá"
    },en:{
      labels:["Poor","Fair","Good","Great","Excellent"],aria:"Rate this post",votes:"votes",none:"No ratings yet"
    },ko:{
      labels:["별로","보통 이하","보통","좋음","아주 좋음"],aria:"이 글 평가하기",votes:"표",none:"아직 평가 없음"
    }
  },c="bc-rate",d="bc_voter",u=/^[A-Za-z0-9_-]{
    16,64
  }$/,h=new Map;
  function m(e){
    let t=Number(e?.count),r=Number(e?.sum);
    return Number.isFinite(t)&&Number.isFinite(r)&&t>=0&&r>=0?{
      count:t,sum:r
    }:null
  }e.s(["BlogRating",0,function({
    id:e,score:n,count:a,locale:s,size:p=18,showNone:x=!0,compact:f=!1,initial:b,ariaLabel:g,stack:v=!1,tx:k
  }){
    let w=void 0!==k?(0,o.overlayText)(l.en,k):l[s]??l.en,j=`bc_rate_${e}`,[y,N]=(0,r.useState)(0),[M,C]=(0,r.useState)(b??null);
    (0,r.useEffect)(()=>{
      let t,r=!0;
      try{
        N(Number(localStorage.getItem(j))||0)
      }catch{
      }(!(t=h.get(e))&&(t=fetch(`/api/post-rating?path=${encodeURIComponent(e)}`,{
        cache:"no-store"
      }).then(e=>e.ok?e.json():null).then(e=>m(e?.data)).catch(()=>null),h.set(e,t)),t).then(e=>{
        r&&e&&C(e)
      });
      let n=e=>{
        let t=e.detail;
        t&&t.key===j&&(N(t.v),t.live&&C(t.live))
      },a=e=>{
        e.key===j&&N(Number(e.newValue)||0)
      };
      return window.addEventListener(c,n),window.addEventListener("storage",a),()=>{
        r=!1,window.removeEventListener(c,n),window.removeEventListener("storage",a)
      }
    },[j,e]);
    let E={
      count:a+(M?.count??0),sum:n*a+(M?.sum??0)
    },L=E.count>0?E.sum/E.count:0,S=y||(f&&E.count>0?Math.round(L):0),$=f?3:4,T=$+Math.round(.9*p);
    return(0,t.jsxs)("div",{
      className:v?"flex flex-col items-start gap-1":f?"flex items-center gap-2":"flex items-end gap-2",children:[(0,t.jsx)("div",{
        style:f?{
          marginTop:-T
        }:void 0,children:(0,t.jsx)(i,{
          value:S,allowClear:y>0,onChange:t=>{
            N(t);
            try{
              t?localStorage.setItem(j,String(t)):localStorage.removeItem(j)
            }catch{
            }window.dispatchEvent(new CustomEvent(c,{
              detail:{
                key:j,v:t
              }
            }));
            let r=function(){
              try{
                let e=localStorage.getItem(d);
                if(!e||!u.test(e)){
                  let t=new Uint8Array(16);
                  crypto.getRandomValues(t),e=Array.from(t,e=>e.toString(16).padStart(2,"0")).join(""),localStorage.setItem(d,e)
                }return e
              }catch{
                return null
              }
            }();
            r&&fetch("/api/post-rating",{
              method:"POST",headers:{
                "Content-Type":"application/json"
              },body:JSON.stringify({
                path:e,stars:t,voter:r
              })
            }).then(e=>e.ok?e.json():null).then(r=>{
              let n=m(r?.data);
              n&&(h.set(e,Promise.resolve(n)),window.dispatchEvent(new CustomEvent(c,{
                detail:{
                  key:j,v:t,live:n
                }
              })))
            }).catch(()=>{
            })
          },labels:w.labels,ariaLabel:g??w.aria,size:p,lift:$,activeColor:"#f5b400",idleColor:"color-mix(in srgb, var(--color-ink) 22%, transparent)",tipColor:"var(--color-surface-3)",tipTextColor:"var(--color-ink)"
        })
      }),(E.count>0||x)&&(0,t.jsx)("span",{
        className:`${f||v?"":"pb-2 "}text-caption whitespace-nowrap text-ink-4 tabular-nums`,"aria-live":"polite",children:E.count>0?(0,t.jsxs)(t.Fragment,{
          children:[(0,t.jsx)("b",{
            className:"font-semibold text-ink-2",children:L.toFixed(1)
          }),"/5 · ",E.count," ",w.votes]
        }):w.none
      })]
    })
  }],53993)
},36459,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645),n=e.i(9752);
  let a={
    fill:"none",stroke:"currentColor",strokeWidth:1.75,strokeLinecap:"round",strokeLinejoin:"round"
  };
  function s({
    name:e,className:r
  }){
    return(0,t.jsxs)("svg",{
      "aria-hidden":"true",viewBox:"0 0 24 24",className:r,...a,children:["facebook"===e&&(0,t.jsx)("path",{
        d:"M7 10v4h3v7h4v-7h3l1-4h-4V8a1 1 0 0 1 1-1h3V3h-3a5 5 0 0 0-5 5v2H7"
      }),"telegram"===e&&(0,t.jsx)("path",{
        d:"m15 10-4 4 6 6 4-16-18 7 4 2 2 6 3-4"
      }),"x"===e&&(0,t.jsxs)(t.Fragment,{
        children:[(0,t.jsx)("path",{
          d:"M4 4l11.7 16H20L8.3 4z"
        }),(0,t.jsx)("path",{
          d:"m4 20 6.8-6.8m2.4-2.4L20 4"
        })]
      }),"link"===e&&(0,t.jsxs)(t.Fragment,{
        children:[(0,t.jsx)("path",{
          d:"m9 15 6-6"
        }),(0,t.jsx)("path",{
          d:"m11 6 .46-.54a5 5 0 0 1 7.08 7.08l-.54.46"
        }),(0,t.jsx)("path",{
          d:"m13 18-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07l.52-.46"
        })]
      }),"check"===e&&(0,t.jsx)("path",{
        d:"M20 6 9 17l-5-5"
      }),"share"===e&&(0,t.jsxs)(t.Fragment,{
        children:[(0,t.jsx)("path",{
          d:"M8 9H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1"
        }),(0,t.jsx)("path",{
          d:"M12 14V3"
        }),(0,t.jsx)("path",{
          d:"m9 6 3-3 3 3"
        })]
      })]
    })
  }let i="inline-flex items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-3 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus";
  e.s(["BlogShareButton",0,function({
    url:e,title:a,label:i,copiedLabel:o
  }){
    let[l,c]=(0,r.useState)(!1),d=async()=>{
      let t=navigator;
      if("function"==typeof t.share){
        try{
          await t.share({
            title:a,url:e
          })
        }catch{
        }return
      }await (0,n.copyText)(e)&&(c(!0),window.setTimeout(()=>c(!1),n.COPIED_MS))
    };
    return(0,t.jsxs)(t.Fragment,{
      children:[(0,t.jsx)("button",{
        type:"button",onClick:d,"aria-label":i,className:`inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface-1 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${l?"text-accent":"text-ink-3"}`,children:(0,t.jsx)(s,{
          name:l?"check":"share",className:"size-[19px]"
        })
      }),(0,t.jsx)("span",{
        role:"status",className:"sr-only",children:l?o:""
      })]
    })
  },"BlogSharePill",0,function({
    url:e,title:a,groupLabel:o,copyLabel:l,copiedLabel:c,withCopyText:d=!1,large:u=!1
  }){
    let[h,m]=(0,r.useState)(!1),p=encodeURIComponent(e),x=encodeURIComponent(a),f=u?"size-11 sm:size-[34px]":"size-[34px]",b=u?"size-[19px] sm:size-[17px]":"size-[17px]",g=async()=>{
      await (0,n.copyText)(e)&&(m(!0),window.setTimeout(()=>m(!1),n.COPIED_MS))
    };
    return(0,t.jsxs)("div",{
      role:"group","aria-label":o,className:"inline-flex items-center gap-0.5 rounded-full border border-hairline bg-surface-1 p-[3px]",children:[(0,t.jsx)("a",{
        href:`https://www.facebook.com/sharer/sharer.php?u=${p}`,target:"_blank",rel:"noopener","aria-label":"Facebook",className:`${i} ${f}`,children:(0,t.jsx)(s,{
          name:"facebook",className:b
        })
      }),(0,t.jsx)("a",{
        href:`https://t.me/share/url?url=${p}&text=${x}`,target:"_blank",rel:"noopener","aria-label":"Telegram",className:`${i} ${f}`,children:(0,t.jsx)(s,{
          name:"telegram",className:b
        })
      }),(0,t.jsx)("a",{
        href:`https://twitter.com/intent/tweet?url=${p}&text=${x}`,target:"_blank",rel:"noopener","aria-label":"X",className:`${i} ${f}`,children:(0,t.jsx)(s,{
          name:"x",className:u?"size-[18px] sm:size-4":"size-4"
        })
      }),(0,t.jsx)("span",{
        "aria-hidden":"true",className:"mx-0.5 h-[18px] w-px bg-hairline"
      }),(0,t.jsxs)("button",{
        type:"button",onClick:g,"aria-label":l,className:`${i} ${d?`${
          u?"h-11 sm:h-[34px] sm:w-[34px]":"h-[34px] sm:w-[34px]"
        } gap-1.5 pr-3.5 pl-2.5 text-small font-medium sm:p-0`:f} ${h?"text-accent":""}`,children:[(0,t.jsx)(s,{
          name:h?"check":"link",className:b
        }),d&&(0,t.jsx)("span",{
          "aria-hidden":"true",className:"sm:hidden",children:h?c:l
        })]
      }),(0,t.jsx)("span",{
        role:"status",className:"sr-only",children:h?c:""
      })]
    })
  }])
},79334,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  function n(e){
    return e.split(/(\s+)/).map((e,r)=>/^[a-z]+[A-Z]/.test(e)?(0,t.jsx)("span",{
      className:"normal-case",children:e
    },r):e)
  }var a=e.i(58552);
  let s={
    vi:{
      read:"Đã đọc",left:"còn khoảng {n} phút"
    },en:{
      read:"Read",left:"about {n} min left"
    },ko:{
      read:"읽음",left:"약 {n}분 남음"
    }
  },i=s.en;
  function o({
    nodes:e,hidden:r,close:a,deep:s=!1
  }){
    return(0,t.jsx)("ol",{
      className:`${s?"ml-4":"mb-1 ml-10"} ${r?"hidden":""}`,children:e.map(e=>(0,t.jsxs)("li",{
        children:[(0,t.jsx)("a",{
          href:`#${e.item.id}`,onClick:a,className:"block px-2.5 py-2 text-small leading-snug text-ink-4 capitalize active:text-accent",children:n(e.item.text)
        }),e.children.length>0&&(0,t.jsx)(o,{
          nodes:e.children,hidden:!1,close:a,deep:!0
        })]
      },e.item.id))
    })
  }e.s(["BLOG_TOC_BAR_EN",0,i,"BlogTocBar",0,function({
    tree:e,title:i,navLabel:l,closeLabel:c,readMinutes:d,locale:u,labels:h
  }){
    let m=(0,r.useRef)(null),[p,x]=(0,r.useState)(null);
    if((0,r.useEffect)(()=>{
      let e=e=>x(e.detail.id);
      return window.addEventListener(a.TOC_EVENT,e),()=>window.removeEventListener(a.TOC_EVENT,e)
    },[]),0===e.length)return null;
    let f=h??s[u]??s.en,b=p?Math.max(0,e.findIndex(e=>(function e(t,r){
      return t.item.id===r||t.children.some(t=>e(t,r))
    })(e,p))):0,g=e[b],v=()=>m.current?.close();
    return(0,t.jsxs)(t.Fragment,{
      children:[(0,t.jsx)("nav",{
        "aria-label":l,className:"sticky top-[4.75rem] z-30 mb-6 min-[1025px]:hidden sm:top-20",children:(0,t.jsxs)("button",{
          type:"button","aria-haspopup":"dialog",onClick:()=>m.current?.showModal(),className:"block w-full overflow-hidden rounded-2xl border border-hairline bg-surface-1/95 text-left shadow-lg shadow-shade/30 backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",children:[(0,t.jsxs)("span",{
            className:"flex items-center gap-3 px-3 py-2",children:[(0,t.jsx)("span",{
              "aria-hidden":"true",className:"grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent",children:(0,t.jsx)("svg",{
                viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round",className:"size-4",children:(0,t.jsx)("path",{
                  d:"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"
                })
              })
            }),(0,t.jsxs)("span",{
              className:"min-w-0 flex-1",children:[(0,t.jsxs)("span",{
                className:"block text-micro font-semibold tracking-wider text-ink-dim uppercase tabular-nums",children:[i," · ",b+1,"/",e.length]
              }),(0,t.jsx)("span",{
                className:"block truncate text-small font-medium text-ink capitalize",children:n(g.item.text)
              })]
            }),(0,t.jsx)("svg",{
              "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round",className:"size-[18px] shrink-0 text-ink-4",children:(0,t.jsx)("path",{
                d:"m6 9 6 6 6-6"
              })
            })]
          }),(0,t.jsx)("span",{
            "aria-hidden":"true",className:"block h-0.5 bg-hairline",children:(0,t.jsx)("span",{
              "data-read-fill":!0,className:"block h-full origin-left bg-accent",style:{
                transform:"scaleX(0)"
              }
            })
          })]
        })
      }),(0,t.jsxs)("dialog",{
        ref:m,"aria-labelledby":"bc-toc-sheet-title",onClick:e=>{
          e.target===e.currentTarget&&v()
        },className:"mt-auto mb-0 max-h-[78dvh] w-full max-w-none overflow-hidden rounded-t-[22px] border-t border-hairline bg-surface-1 p-0 text-ink backdrop:bg-scrim backdrop:backdrop-blur-[2px] min-[1025px]:hidden",children:[(0,t.jsx)("span",{
          "aria-hidden":"true",className:"mx-auto mt-2.5 block h-1 w-10 rounded-full bg-hairline"
        }),(0,t.jsxs)("div",{
          className:"flex items-center justify-between gap-3 px-4 pt-3 pb-2.5",children:[(0,t.jsxs)("div",{
            children:[(0,t.jsx)("p",{
              id:"bc-toc-sheet-title",className:"text-title font-semibold text-ink",children:i
            }),(0,t.jsxs)("p",{
              className:"mt-0.5 text-caption text-ink-dim tabular-nums",children:[f.read," ",(0,t.jsx)("span",{
                "data-read-pct":!0,children:"0%"
              })," · ",(0,t.jsx)("span",{
                "data-read-left":d,"data-tpl":f.left,children:f.left.replace("{n}",String(d))
              })]
            })]
          }),(0,t.jsx)("button",{
            type:"button","aria-label":c,onClick:v,className:"grid size-11 place-items-center rounded-full border border-hairline text-ink-3 hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-focus",children:(0,t.jsx)("svg",{
              "aria-hidden":"true",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",className:"size-[18px]",children:(0,t.jsx)("path",{
                d:"M6 6l12 12M18 6 6 18"
              })
            })
          })]
        }),(0,t.jsx)("span",{
          "aria-hidden":"true",className:"mx-4 block h-0.5 bg-hairline",children:(0,t.jsx)("span",{
            "data-read-fill":!0,className:"block h-full origin-left bg-accent",style:{
              transform:"scaleX(0)"
            }
          })
        }),(0,t.jsx)("ol",{
          className:"max-h-[calc(78dvh-6rem)] overflow-y-auto overscroll-contain px-2 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]",children:e.map((e,r)=>{
            let a=r===b;
            return(0,t.jsxs)("li",{
              children:[(0,t.jsxs)("a",{
                href:`#${e.item.id}`,onClick:v,className:`flex items-baseline gap-2.5 rounded-xl px-2.5 py-3 text-body leading-snug capitalize transition-colors active:bg-accent-soft ${a?"bg-accent-soft font-semibold text-ink":"text-ink-3"}`,children:[(0,t.jsx)("span",{
                  className:`w-5 shrink-0 text-caption tabular-nums ${a?"text-accent":"text-ink-dim"}`,children:r+1
                }),(0,t.jsx)("span",{
                  children:n(e.item.text)
                })]
              }),e.children.length>0&&(0,t.jsx)(o,{
                nodes:e.children,hidden:!a,close:v
              })]
            },e.item.id)
          })
        })]
      })]
    })
  }],79334)
},84955,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  let n=e=>e<10?`0${e}`:String(e);
  var a=e.i(9752);
  let s=[{
    u:"d",label:"D"
  },{
    u:"h",label:"H"
  },{
    u:"m",label:"M"
  },{
    u:"s",label:"S"
  }],i=(0,r.memo)(function({
    timerLabel:e
  }){
    let a=(0,r.useRef)({
    });
    return(0,r.useEffect)(()=>{
      let e=()=>{
        var e,t;
        let r,i,o,l,c,d=(o=Math.floor(((r=new Date(e=new Date)).setHours(24,0,0,0),(i=t=Math.max(0,Math.floor((r.getTime()-e.getTime())/1e3)))/86400)),l=Math.floor((i-=86400*o)/3600),c=Math.floor((i-=3600*l)/60),i-=60*c,{
          d:o,h:l,m:c,s:i
        });
        for(let{
          u:e
        }of s){
          let t=a.current[e];
          t&&(t.textContent=n(d[e]))
        }
      };
      e();
      let t=window.setInterval(e,1e3);
      return()=>window.clearInterval(t)
    },[]),(0,t.jsx)("div",{
      role:"timer","aria-label":e,className:"mb-4 flex justify-center gap-[18px] border-y border-hairline py-4 max-[560px]:gap-3",children:s.map(({
        u:e,label:r
      })=>(0,t.jsxs)("span",{
        className:"flex items-baseline gap-[3px]",children:[(0,t.jsx)("b",{
          ref:t=>{
            a.current[e]=t
          },"data-u":e,className:"min-w-[46px] text-center text-h3 font-semibold leading-none text-brand-lime tabular-nums max-[560px]:min-w-[36px]",children:"00"
        }),(0,t.jsx)("i",{
          className:"-translate-y-[2px] text-micro font-bold not-italic text-chart-axis",children:r
        })]
      },e))
    })
  });
  e.s(["default",0,function({
    block:e,a11y:n
  }){
    let s=(0,r.useId)(),[o,l]=(0,r.useState)(!1),c=(0,r.useRef)(null);
    (0,r.useEffect)(()=>()=>{
      null!==c.current&&window.clearTimeout(c.current)
    },[]);
    let d=(0,r.useCallback)(()=>{
      let{
        code:t,copyUrl:r
      }=e;
      (0,a.copyText)(t).then(e=>{
        e&&(l(!0),null!==c.current&&window.clearTimeout(c.current),c.current=window.setTimeout(()=>l(!1),a.COPIED_MS))
      }),r&&window.open(r,"_blank","noopener")
    },[e]);
    return(0,t.jsxs)("div",{
      "data-bc-blog":"cta","data-broker":e.brokerName,className:"mx-auto my-[22px] w-full rounded-[18px] border border-accent-edge bg-gradient-to-b from-surface-1 to-well p-[22px] text-chart-ink",children:[(0,t.jsxs)("div",{
        className:"mb-4 flex items-center gap-4 max-[560px]:flex-col max-[560px]:text-center",children:[e.logoSrc?(0,t.jsx)("span",{
          className:"flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[15px] bg-well",children:(0,t.jsx)("img",{
            src:e.logoSrc,alt:e.brokerName,width:72,height:72,loading:"lazy",decoding:"async",className:"h-full w-full rounded-[15px] object-cover"
          })
        }):null,(0,t.jsxs)("div",{
          className:"min-w-0",children:[(0,t.jsx)("p",{
            className:"mb-[9px] text-body font-semibold leading-[1.5]",dangerouslySetInnerHTML:{
              __html:e.lineHtml
            }
          }),e.code?(0,t.jsxs)("p",{
            className:"flex flex-wrap items-center gap-[7px] text-caption text-chart-axis max-[560px]:justify-center",children:[e.codeLabel,(0,t.jsxs)("button",{
              type:"button",onClick:d,title:e.copyTitle,"aria-describedby":`${s}-live`,"data-copied":o?"1":void 0,className:["inline-flex cursor-pointer items-center gap-[7px] rounded-lg border border-dashed px-[10px] py-1 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out",o?"border-solid border-brand-lime bg-brand-lime text-[#0a0a0a]":"border-accent-edge bg-accent-soft text-accent hover:bg-accent-faint"].join(" "),children:[(0,t.jsx)("b",{
                className:"font-mono text-caption font-extrabold tracking-[0.04em]",children:e.code
              }),(0,t.jsx)("svg",{
                viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",className:"h-[15px] w-[15px]",children:o?(0,t.jsx)("path",{
                  d:"M20 6 9 17l-5-5"
                }):(0,t.jsxs)(t.Fragment,{
                  children:[(0,t.jsx)("rect",{
                    x:"9",y:"9",width:"11",height:"11",rx:"2"
                  }),(0,t.jsx)("path",{
                    d:"M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                  })]
                })
              }),o&&(0,t.jsx)("span",{
                className:"text-micro font-semibold",children:(0,a.copiedWord)(document.documentElement.lang)
              })]
            }),(0,t.jsx)("span",{
              id:`${s}-live`,role:"status","aria-live":"polite",className:"sr-only",children:o?n.copied:""
            })]
          }):null]
        })]
      }),(0,t.jsx)(i,{
        timerLabel:n.timerLabel
      }),(0,t.jsxs)("a",{
        href:e.href,target:"_blank",rel:"nofollow noopener sponsored",className:"flex w-full items-center justify-center gap-[9px] rounded-xl p-[14px] bg-gradient-to-r from-brand-mint to-brand-lime text-body font-extrabold tracking-[0.2px] text-[#052b0e] motion-safe:transition-[transform,box-shadow] motion-safe:duration-150 motion-safe:ease-out motion-safe:hover:-translate-y-px",children:[e.buttonLabel,(0,t.jsxs)("span",{
          className:"sr-only",children:[" ",n.opensNewTab]
        })]
      })]
    })
  }],84955)
},74985,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  e.i(91883);
  var n=e.i(81130);
  let a=["a","b","c","d"],s={
    vi:"Exness: hoàn 40% spread qua Backcom.io",en:"Exness: get 40% of your spread back via Backcom.io",ko:"Exness: Backcom.io를 통한 스프레드 40% 리베이트"
  },i=null,o=()=>i??=Math.floor(Math.random()*a.length),l=()=>()=>{
  };
  e.s(["ExnessAdBanner",0,function({
    locale:e,logo:i,href:c,rel:d,trackId:u,className:h=""
  }){
    let m="vi"===e?"vi":"ko"===e&&n.KO_FULL?"ko":"en",p=(0,r.useSyncExternalStore)(l,o,()=>null),x=null===p?null:a[p],f=e=>`/ads/exness/${e}-${m}.webp`,b=x&&/[?&]utm_medium=/.test(c)?`${c}&utm_content=ad-${x}`:c;
    return(0,t.jsxs)("a",{
      href:b,target:"_blank",rel:d,"data-track":"cta_click","data-track-id":x?`${u}_${x}`:u,className:`bc-xad-img group mx-auto block w-full max-w-[300px] overflow-hidden rounded-2xl border border-hairline bg-black transition-colors hover:border-accent-edge focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${h}`,children:[(0,t.jsxs)("span",{
        className:"flex items-center gap-2.5 px-4 pt-3.5 pb-1",children:[(0,t.jsx)("img",{
          src:"/brand/logo-backcom.png",alt:"Backcom.io",width:120,height:16,loading:"lazy",className:"h-4 w-auto"
        }),i&&(0,t.jsxs)(t.Fragment,{
          children:[(0,t.jsx)("span",{
            "aria-hidden":!0,className:"text-small text-white/50",children:"×"
          }),(0,t.jsx)("img",{
            src:i,alt:"Exness",width:26,height:26,loading:"lazy",className:"size-6.5 rounded-md"
          })]
        })]
      }),(0,t.jsx)("span",{
        className:"relative block aspect-[2/3] w-full",children:x?(0,t.jsx)("img",{
          src:f(x),alt:s[m],width:600,height:900,loading:"lazy",decoding:"async",className:"absolute inset-0 size-full object-cover"
        }):(0,t.jsx)("noscript",{
          children:(0,t.jsx)("img",{
            src:f("a"),alt:s[m],width:600,height:900,className:"absolute inset-0 size-full object-cover"
          })
        })
      })]
    })
  }])
},13664,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645);
  e.s(["ReadingProgress",0,function({
    targetId:e
  }){
    let n=(0,r.useRef)(null);
    return(0,r.useEffect)(()=>{
      let t=document.getElementById(e);
      if(!t)return;
      let r=[...document.querySelectorAll("[data-read-fill]")],a=[...document.querySelectorAll("[data-read-pct]")],s=[...document.querySelectorAll("[data-read-left]")],i=0,o=-1,l=()=>{
        i=0;
        let e=t.getBoundingClientRect(),l=e.height-.6*window.innerHeight,c=l<=0?1:Math.min(1,Math.max(0,-e.top/l)),d=Math.round(100*c);
        if(d===o)return;
        o=d;
        let u=`scaleX(${c})`;
        for(let e of(n.current&&(n.current.style.transform=u),r))e.style.transform=u;
        for(let e of a)e.textContent=`${d}%`;
        for(let e of s){
          let t=Math.max(1,Math.ceil((Number(e.dataset.readLeft)||0)*(1-c)));
          e.textContent=(e.dataset.tpl??"{n}").replace("{n}",String(t))
        }
      },c=()=>{
        i||(i=requestAnimationFrame(l))
      };
      return l(),window.addEventListener("scroll",c,{
        passive:!0
      }),window.addEventListener("resize",c,{
        passive:!0
      }),()=>{
        window.removeEventListener("scroll",c),window.removeEventListener("resize",c),i&&cancelAnimationFrame(i)
      }
    },[e]),(0,t.jsx)("div",{
      "aria-hidden":"true",className:"pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]",children:(0,t.jsx)("div",{
        ref:n,className:"h-full origin-left bg-linear-to-r from-brand-lime to-brand-mint",style:{
          transform:"scaleX(0)"
        }
      })
    })
  }])
},12912,e=>{
  "use strict";
  var t=e.i(43476),r=e.i(71645),n=e.i(19674);
  [{
    name:"Exness",href:"https://go.backcom.io/exness",webp:"https://backcom.io/wp-content/uploads/2026/01/exness.webp",fallback:"https://backcom.io/wp-content/uploads/2026/01/exness.jpeg",alt:"Exness",rate:"4.9",cashback:"phanTram"
  },{
    name:"XM",href:"https://go.backcom.io/xm",webp:"https://backcom.io/wp-content/uploads/2025/12/xm.webp",fallback:"https://backcom.io/wp-content/uploads/2025/12/xm.png",alt:"XM",percent:90,rate:"4.8",cashback:"phanTram"
  },{
    name:"HFM",href:"https://go.backcom.io/hfm",webp:"https://backcom.io/wp-content/uploads/2025/05/hfm.webp",fallback:"https://backcom.io/wp-content/uploads/2025/05/hfm.jpg",alt:"HFM",rate:"4.7",cashback:"phanTram"
  },{
    name:"Vantage",href:"https://go.backcom.io/vantage",webp:"https://backcom.io/wp-content/uploads/2026/03/idQAXq_VIl_logos.webp",fallback:"https://backcom.io/wp-content/uploads/2026/03/idQAXq_VIl_logos.jpeg",alt:"Vantage",rate:"4.6",cashback:"phanTram"
  },{
    name:"IC Markets",href:"https://ic.com/?camp=95095",webp:"https://backcom.io/wp-content/uploads/2026/08/ICMarkets.webp",fallback:"https://backcom.io/wp-content/uploads/2026/08/ICMarkets.png",alt:"IC Markets",rate:"4.6",cashback:"moiLot"
  },{
    name:"VTMarkets",href:"https://vtm.pro/la5-com/vi/0kpZyuRX",webp:"https://backcom.io/wp-content/uploads/2026/04/vtmarkets.webp",fallback:"https://backcom.io/wp-content/uploads/2026/04/vtmarkets.png",alt:"VTMarkets",rate:"4.5",cashback:"phanTram"
  },{
    name:"ECMarkets",href:"https://go.backcom.io/ecmarkets",webp:"https://backcom.io/wp-content/uploads/2026/04/ec-markets.webp",fallback:"https://backcom.io/wp-content/uploads/2026/04/ec-markets.jpeg",alt:"ECMarkets",rate:"4.4",cashback:"phanTram"
  },{
    name:"Ultima",href:"https://ultgo.com/la-com/ENGLISH/BX0KiiF3",webp:"https://backcom.io/wp-content/uploads/2025/12/ultima.webp",fallback:"https://backcom.io/wp-content/uploads/2025/12/ultima.jpeg",alt:"Ultima",rate:"4.4",cashback:"phanTram"
  }].filter(e=>!(0,n.isRetiredName)(e.name));
  let a={
    prev:"m15 18-6-6 6-6",next:"m9 18 6-6-6-6"
  };
  e.s(["default",0,function({
    prevLabel:e,nextLabel:n
  }){
    let s=(0,r.useCallback)((e,t)=>{
      let r=e.closest("[data-bc-tcx]"),n=r?.querySelector("[data-track]");
      if(!n)return;
      let a=n.querySelector("[data-tcx-card]"),s=(a?a.offsetWidth:158)+11,i="function"==typeof window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      n.scrollBy({
        left:t*s*2,behavior:i?"auto":"smooth"
      })
    },[]);
    return(0,t.jsx)("div",{
      className:"flex shrink-0 gap-[7px] max-[520px]:hidden",children:[["prev",e,-1],["next",n,1]].map(([e,r,n])=>(0,t.jsx)("button",{
        type:"button","aria-label":r,[`data-${e}`]:"",onClick:e=>s(e.currentTarget,n),className:"flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[10px] border border-edge-soft bg-surface-2 text-chart-axis hover:border-accent-edge hover:bg-accent-soft hover:text-accent motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out",children:(0,t.jsx)("svg",{
          viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2.4,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",className:"h-[17px] w-[17px]",children:(0,t.jsx)("path",{
            d:a[e]
          })
        })
      },e))
    })
  }],12912)
},58552,e=>{
  "use strict";
  var t=e.i(71645);
  let r="bc:toc";
  e.s(["TOC_EVENT",0,r,"TocSpy",0,function(){
    return(0,t.useEffect)(()=>{
      let e=[...document.querySelectorAll("a[data-tocl]")],t=new Map(e.map(e=>[decodeURIComponent(e.hash.slice(1)),e])),n=[...t.keys()].map(e=>document.getElementById(e)).filter(e=>!!e);
      if(0===n.length||!("IntersectionObserver"in window))return;
      let a=new IntersectionObserver(n=>{
        for(let a of n)a.isIntersecting&&(e.forEach(e=>e.classList.remove("is-on")),t.get(a.target.id)?.classList.add("is-on"),window.dispatchEvent(new CustomEvent(r,{
          detail:{
            id:a.target.id
          }
        })))
      },{
        rootMargin:"-15% 0px -70% 0px"
      });
      return n.forEach(e=>a.observe(e)),()=>a.disconnect()
    },[]),null
  }])
},59496,e=>{
  "use strict";
  var t=e.i(43476);
  let r={
    viewBox:"0 0 24 24",width:18,height:18,fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":!0
  };
  e.s(["Arrow",0,()=>(0,t.jsx)("svg",{
    viewBox:"0 0 24 24",width:"17",height:"17",fill:"none",stroke:"currentColor",strokeWidth:"2.5",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",children:(0,t.jsx)("path",{
      d:"M5 12h14M13 6l6 6-6 6"
    })
  }),"Copy",0,()=>(0,t.jsxs)("svg",{
    className:"bk-copy-ic",viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"1.7","aria-hidden":"true",children:[(0,t.jsx)("rect",{
      x:"9",y:"9",width:"11",height:"11",rx:"2"
    }),(0,t.jsx)("path",{
      d:"M5 15V5a2 2 0 0 1 2-2h10"
    })]
  }),"CopyOk",0,()=>(0,t.jsx)("svg",{
    className:"bk-copy-ok",viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"2.2","aria-hidden":"true",children:(0,t.jsx)("path",{
      d:"M20 6L9 17l-5-5"
    })
  }),"Lock",0,()=>(0,t.jsxs)("svg",{
    ...r,children:[(0,t.jsx)("rect",{
      x:"5",y:"10.5",width:"14",height:"10",rx:"2.5"
    }),(0,t.jsx)("path",{
      d:"M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2"
    })]
  }),"PayIcon",0,({
    name:e
  })=>{
    switch(e){
      case"credit-card":return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("rect",{
          x:"3",y:"5",width:"18",height:"14",rx:"2.5"
        }),(0,t.jsx)("path",{
          d:"M3 10h18M7 15h4"
        })]
      });
      case"calendar":return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("rect",{
          x:"3.5",y:"5",width:"17",height:"15.5",rx:"2.5"
        }),(0,t.jsx)("path",{
          d:"M3.5 10h17M8 3v4M16 3v4"
        })]
      });
      case"clock":return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("circle",{
          cx:"12",cy:"12",r:"9"
        }),(0,t.jsx)("path",{
          d:"M12 7v5l3 2"
        })]
      });
      case"wallet":return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("path",{
          d:"M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"
        }),(0,t.jsx)("rect",{
          x:"4",y:"8",width:"16.5",height:"11.5",rx:"2.5"
        }),(0,t.jsx)("path",{
          d:"M16 13.75h.01"
        })]
      });
      case"coins":return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("ellipse",{
          cx:"9",cy:"7",rx:"5.5",ry:"2.5"
        }),(0,t.jsx)("path",{
          d:"M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5M3.5 11v4c0 1.4 2.5 2.5 5.5 2.5"
        }),(0,t.jsx)("ellipse",{
          cx:"15",cy:"13",rx:"5.5",ry:"2.5"
        }),(0,t.jsx)("path",{
          d:"M9.5 13v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4"
        })]
      });
      default:return(0,t.jsxs)("svg",{
        ...r,children:[(0,t.jsx)("circle",{
          cx:"12",cy:"12",r:"9"
        }),(0,t.jsx)("path",{
          d:"M14.5 9.25c-.4-.9-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 1.9 0 2.6 5.25 1.5 5.25 4.2 0 1.15-1.15 2.05-2.75 2.05-1.25 0-2.35-.6-2.75-1.6M12 6v1.75M12 16.25V18"
        })]
      })
    }
  },"Search",0,()=>(0,t.jsxs)("svg",{
    ...r,width:16,height:16,children:[(0,t.jsx)("circle",{
      cx:"11",cy:"11",r:"6.5"
    }),(0,t.jsx)("path",{
      d:"m20 20-4.2-4.2"
    })]
  }),"Star",0,()=>(0,t.jsx)("svg",{
    viewBox:"0 0 24 24",width:"14",height:"14",fill:"currentColor","aria-hidden":"true",children:(0,t.jsx)("path",{
      d:"M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"
    })
  }),"Tick",0,()=>(0,t.jsx)("svg",{
    ...r,width:14,height:14,strokeWidth:3,children:(0,t.jsx)("path",{
      d:"M20 6 9 17l-5-5"
    })
  }),"Users",0,()=>(0,t.jsxs)("svg",{
    ...r,children:[(0,t.jsx)("path",{
      d:"M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"
    }),(0,t.jsx)("circle",{
      cx:"10",cy:"8",r:"3.5"
    }),(0,t.jsx)("path",{
      d:"M20 20v-1.5a3.5 3.5 0 0 0-2.6-3.38M15.5 4.6a3.5 3.5 0 0 1 0 6.8"
    })]
  }),"YouTube",0,function({
    className:e,size:r
  }){
    return(0,t.jsxs)("svg",{
      className:e,viewBox:"0 0 24 24",width:r,height:r,"aria-hidden":"true",children:[(0,t.jsx)("path",{
        fill:"#FF0000",d:"M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.5 31.5 0 0 0 0 12a31.5 31.5 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.5 31.5 0 0 0 24 12a31.5 31.5 0 0 0-.5-5.8z"
      }),(0,t.jsx)("path",{
        fill:"#fff",d:"M9.6 15.5V8.5l6.2 3.5-6.2 3.5z"
      })]
    })
  }])
},36152,e=>{
  "use strict";
  e.s(["startCountdowns",0,function(e){
    let t=[];
    for(let r of e.querySelectorAll(".elementor-countdown-wrapper")){
      let e=r.closest(".elementor-element[data-id]")?.dataset.id??"",n=Number(r.dataset.evergreenInterval??0),a=1e3*Number(r.dataset.date??0);
      if(n>0)try{
        let t=localStorage.getItem(`${e}-evergreen_interval`),r=Number(localStorage.getItem(`${e}-evergreen_due_date`)??0);
        t===String(n)&&r>0?a=r:(a=Date.now()+1e3*n,localStorage.setItem(`${e}-evergreen_interval`,String(n)),localStorage.setItem(`${e}-evergreen_due_date`,String(a)))
      }catch{
        a=Date.now()+1e3*n
      }a>0&&t.push({
        el:r,due:a
      })
    }if(!t.length)return()=>{
    };
    let r=e=>String(e).padStart(2,"0"),n=()=>{
      for(let{
        el:e,due:n
      }of t){
        let t=Math.max(0,Math.floor((n-Date.now())/1e3)),a=(t,n)=>{
          let a=e.querySelector(`.elementor-countdown-${t}`);
          a&&(a.textContent=r(n))
        };
        a("days",Math.floor(t/86400)),a("hours",Math.floor(t%86400/3600)),a("minutes",Math.floor(t%3600/60)),a("seconds",t%60)
      }
    };
    n();
    let a=window.setInterval(n,1e3);
    return()=>window.clearInterval(a)
  }])
},9752,e=>{
  "use strict";
  async function t(e){
    if("u">typeof navigator&&navigator.clipboard?.writeText)try{
      return await navigator.clipboard.writeText(e),!0
    }catch{
    }if("u"<typeof document)return!1;
    let t=document.createElement("textarea");
    t.value=e,t.setAttribute("readonly",""),t.style.position="fixed",t.style.opacity="0",document.body.appendChild(t),t.select();
    let r=!1;
    try{
      r=document.execCommand("copy")
    }catch{
      r=!1
    }return t.remove(),r
  }e.s(["COPIED_MS",0,1600,"copiedWord",0,function(e){
    let t=(e??"").slice(0,2).toLowerCase();
    return"en"===t?"Copied":"ko"===t?"복사됨":"Đã sao chép"
  },"copyText",0,t])
},19674,e=>{
  "use strict";
  let t=new Set([]),r={
    vtmarkets:"vt[\\s-]?markets",ultima:"ultima"
  };
  e.s(["isRetiredExchange",0,function(e){
    return!!e&&t.has(e)
  },"isRetiredName",0,function(e){
    if(!e||0===t.size)return!1;
    let n=[...t].map(e=>r[e]??e.replace(/[^a-z0-9]/gi,""));
    return RegExp(`\\b(?:${n.join("|")})\\b`,"i").test(e)
  }])
},3466,e=>{
  "use strict";
  let t=e=>!!e&&"object"==typeof e&&!Array.isArray(e);
  e.s(["overlayText",0,function e(r,n){
    if(null==n)return r;
    if("string"==typeof r)return"string"==typeof n&&""!==n.trim()?n:r;
    if("function"==typeof r)return"string"==typeof n&&""!==n.trim()?(...e)=>n.replace(/\{
      (\d+)\
    }/g,(t,r)=>Number(r)<e.length?String(e[Number(r)]):t):r;
    if(Array.isArray(r))return Array.isArray(n)&&n.length===r.length?r.map((t,r)=>e(t,n[r])):r;
    if(t(r)){
      if(!t(n))return r;
      let a={
        ...r
      };
      for(let t of Object.keys(r))a[t]=e(r[t],n[t]);
      return a
    }return r
  }])
}]);
