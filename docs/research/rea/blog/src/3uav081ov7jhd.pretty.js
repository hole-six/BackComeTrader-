(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,13409,e=>{
  "use strict";
  var o=e.i(71645);
  let t={
    "exness-1111":"44806"
  },a={
    exness:"https://one.toexness.com/a/backcomio/"
  },n=/(^|\.)(go\.backcom\.io|ic\.com|ultgo\.com)$/i,i=/(^|\.)(toexness\.com|exnessonelink\.com)$/i,c=/(^|\.)exness\.[a-z]+$/i;
  function l(e){
    return("https:"===e.protocol||"http:"===e.protocol)&&(i.test(e.hostname)||c.test(e.hostname)&&/^\/a\/[^/]+/i.test(e.pathname))
  }let s="bc_ad_src",r=["utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id","fbclid"],g=r.filter(e=>"fbclid"!==e),u=/^[A-Za-z0-9_-]{
    1,40
  }$/;
  function p(e,o){
    for(let[t,a]of Object.entries(e))if(t.trim().toLowerCase()===o)return a;
    return""
  }function h(e,o){
    let t={
      luc:o
    };
    for(let o of r){
      let a=e[o];
      "string"==typeof a&&a.trim()&&(t[o]=a.trim().slice(0,500))
    }return t.utm_source||t.utm_campaign||t.fbclid?t:null
  }function d(e,o){
    try{
      let t=new URL(e,o);
      return"https:"===t.protocol||"http:"===t.protocol?t:null
    }catch{
      return null
    }
  }let m=null,b="";
  function k(){
    try{
      return window.sessionStorage
    }catch{
      return null
    }
  }function f(){
    try{
      let e=window.location.href;
      if(e===b)return;
      b=e;
      let o=function(e,o=Date.now()){
        try{
          let t=new URLSearchParams(e),a={
          };
          for(let e of r){
            let o=t.get(e);
            null!==o&&(a[e]=o)
          }return h(a,o)
        }catch{
          return null
        }
      }(window.location.search);
      if(!o)return;
      m=o,function(e,o){
        if(o)try{
          o.setItem(s,JSON.stringify(e))
        }catch{
          return!1
        }
      }(o,k())
    }catch{
    }
  }function v(e){
    try{
      let o=(f(),m??function(e){
        if(!e)return null;
        try{
          let o=e.getItem(s);
          if(!o)return null;
          let t=JSON.parse(o);
          if(!t||"object"!=typeof t)return null;
          return h(t,"number"==typeof t.luc&&Number.isFinite(t.luc)?t.luc:0)
        }catch{
          return null
        }
      }(k()));
      if(!o)return;
      let n=e.getAttribute("href");
      if(!n)return;
      let i=function(e,o,n,i=t,c=a){
        return o?function(e,o,t,n=a){
          if(!o||!u.test(o))return null;
          let i=d(e,t);
          if(!i)return null;
          if("go.backcom.io"===i.hostname.toLowerCase()){
            let e=p(n,i.pathname.replace(/^\/+|\/+$/g,"").toLowerCase());
            if(!(i=e?d(e):null))return null
          }if(!l(i)||!/^\/a\/backcomio\/?$/i.test(i.pathname))return null;
          i.pathname=i.pathname.replace(/\/?$/,"/"),i.searchParams.set("campaign",o);
          let c=i.toString();
          return c===new URL(e,t).toString()?null:c
        }(e,function(e,o=t){
          let a=e?.utm_campaign?.trim().toLowerCase();
          if(!a)return"";
          let n=p(o,a).trim();
          return u.test(n)?n:""
        }(o,i),n,c)??function(e,o,t){
          if(!o)return null;
          let a=d(e,t);
          if(!a||"app.backcom.io"!==a.hostname.toLowerCase())return null;
          for(let e of a.searchParams.keys())if(e.toLowerCase().startsWith("utm_"))return null;
          let n=!1;
          for(let e of g){
            let t=o[e];
            t&&(a.searchParams.set(e,t),n=!0)
          }return n?a.toString():null
        }(e,o,n):null
      }(n,o,location.href);
      i&&e.setAttribute("href",i)
    }catch{
    }
  }function w(e){
    return e instanceof Element?e.closest("a[href]"):null
  }e.s(["TrackClicks",0,function(){
    return(0,o.useEffect)(()=>{
      let e=e=>{
        let o=e.target;
        if(!o)return;
        let t=w(o),a=o.closest("[data-track]:not([data-track=''])"),i=null;
        if(a){
          let e={
          };
          for(let[o,t]of Object.entries(a.dataset))o.startsWith("track")&&"track"!==o&&t&&(e[o.slice(5).replace(/^./,e=>e.toLowerCase())]=t);
          i={
            name:a.dataset.track,params:e
          }
        }else t&&(i=function(e,o="https://backcom.io"){
          let t;
          try{
            t=new URL(e,o)
          }catch{
            return null
          }if(l(t))return{
            name:"broker_signup",params:{
              broker:"exness",link_url:t.href
            }
          };
          if(n.test(t.hostname)||t.searchParams.has("camp"))return{
            name:"broker_signup",params:{
              broker:"go.backcom.io"===t.hostname?t.pathname.replace(/^\/+|\/+$/g,""):t.hostname.replace(/^www\./,""),link_url:t.href
            }
          };
          if("app.backcom.io"===t.hostname)return{
            name:"app_open",params:{
              link_url:t.href
            }
          };
          let a=t.hostname===new URL(o).hostname||"localhost"===t.hostname||"127.0.0.1"===t.hostname;
          return a&&/-checker\/?$/.test(t.pathname)?{
            name:"checker_open",params:{
              checker:t.pathname.split("/").filter(Boolean).pop()??""
            }
          }:a&&/\/(dang-ky-hoan-phi|rebate-signup|register-rebate|contact|lien-he)\/?$/.test(t.pathname)?{
            name:"consult_open",params:{
              link_url:t.pathname
            }
          }:null
        }(t.getAttribute("href")??"",location.origin));
        if(i){
          let e,t,n=a??o;
          var c={
            ...i,params:{
              ...i.params,section:(e=n.closest("section"),t=e?.querySelector("h1, h2"),(t?.textContent??"").replace(/\s+/g," ").trim().slice(0,60)),page:location.pathname
            }
          };
          let l=window;
          try{
            l.dataLayer?.push({
              event:c.name,...c.params
            }),l.gtag?.("event",c.name,c.params),"broker_signup"===c.name?l.fbq?.("track","Lead",c.params):l.fbq?.("trackCustom",c.name,c.params)
          }catch{
          }
        }t&&v(t)
      },o=e=>{
        let o=w(e.target);
        o&&v(o)
      },t={
        capture:!0
      };
      document.addEventListener("click",e,t),document.addEventListener("auxclick",o,t),document.addEventListener("contextmenu",o,t);
      let a="function"==typeof window.requestIdleCallback,i=a?window.requestIdleCallback(f,{
        timeout:3e3
      }):null,c=a?null:window.setTimeout(f,1);
      return()=>{
        document.removeEventListener("click",e,t),document.removeEventListener("auxclick",o,t),document.removeEventListener("contextmenu",o,t),null!==i&&window.cancelIdleCallback?.(i),null!==c&&window.clearTimeout(c)
      }
    },[]),null
  }],13409)
},85315,e=>{
  "use strict";
  var o=e.i(43476),t=e.i(71645);
  let a=[{
    id:"ga4",name:"Google Analytics",category:"analytics"
  },{
    id:"meta-pixel",name:"Meta Pixel",category:"marketing"
  }],n=["analytics","marketing"],i="bc_consent_v1";
  JSON.stringify(["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IS","IE","IT","LV","LI","LT","LU","MT","NL","NO","PL","PT","RO","SK","SI","ES","SE","GB","CH"]),JSON.stringify(i);
  let c={
    analytics:!1,marketing:!1
  },l={
    analytics:!0,marketing:!0
  },s={
    analytics:!0,marketing:!1
  };
  function r(e){
    let o,t=window;
    t.gtag?.("consent","update",{
      analytics_storage:(o=e=>e?"granted":"denied")(!e||e.analytics),ad_storage:o(e?.marketing),ad_user_data:o(e?.marketing),ad_personalization:o(e?.marketing)
    }),t.fbq?.("consent",e.marketing?"grant":"revoke")
  }let g="button:not([disabled]), input:not([disabled]), a[href]";
  function u(){
    return new URLSearchParams(window.location.search).has("cookie-preview")
  }function p({
    children:e,size:t=20
  }){
    return(0,o.jsx)("svg",{
      "aria-hidden":!0,viewBox:"0 0 24 24",width:t,height:t,fill:"none",stroke:"currentColor",strokeWidth:"1.8",strokeLinecap:"round",strokeLinejoin:"round",children:e
    })
  }let h=(0,o.jsxs)(o.Fragment,{
    children:[(0,o.jsx)("path",{
      d:"M12 2.5a9.5 9.5 0 1 0 9.5 9.5 4 4 0 0 1-4.75-4.75A4 4 0 0 1 12 2.5z"
    }),(0,o.jsx)("path",{
      d:"M8.5 8.5h.01M16 15.5h.01M12 12h.01M11 17h.01M7 14h.01",strokeWidth:"2.6"
    })]
  }),d=(0,o.jsxs)(o.Fragment,{
    children:[(0,o.jsx)("path",{
      d:"M4 7h10M18 7h2M4 17h2M10 17h10"
    }),(0,o.jsx)("circle",{
      cx:"16",cy:"7",r:"2"
    }),(0,o.jsx)("circle",{
      cx:"8",cy:"17",r:"2"
    })]
  }),m=(0,o.jsxs)(o.Fragment,{
    children:[(0,o.jsx)("path",{
      d:"M12 3l7.5 3v5.2c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V6L12 3z"
    }),(0,o.jsx)("path",{
      d:"M9 12l2 2 4-4"
    })]
  }),b={
    analytics:(0,o.jsx)("path",{
      d:"M4 20h16M7.5 16v-4M12 16V7M16.5 16v-6.5"
    }),marketing:(0,o.jsxs)(o.Fragment,{
      children:[(0,o.jsx)("path",{
        d:"M3 10.5v3a1 1 0 0 0 1 1h3l9 4.5V5L7 9.5H4a1 1 0 0 0-1 1z"
      }),(0,o.jsx)("path",{
        d:"M7 14.5l1.4 5h2.4l-1.2-4.4M19.5 9.5a3.5 3.5 0 0 1 0 5"
      })]
    })
  };
  e.s(["CookieConsent",0,function({
    copy:e,required:k
  }){
    let[f,v]=(0,t.useState)(!1),[w,x]=(0,t.useState)(!1),[y]=(0,t.useState)(u),[I,j]=(0,t.useState)(s),L=(0,t.useRef)(s),C=(0,t.useRef)(null),N=(0,t.useRef)(null),T=(0,t.useId)(),_=`${T}-t`,M=`${T}-i`,E=k?function(e=a){
      return n.filter(o=>e.some(e=>e.category===o))
    }():y?n:[],P=(0,t.useCallback)(e=>{
      C.current=e??(document.activeElement instanceof HTMLElement?document.activeElement:null),j(L.current),x(!0)
    },[]),S=(0,t.useCallback)(()=>{
      x(!1);
      let e=C.current;
      C.current=null,e&&document.contains(e)&&requestAnimationFrame(()=>e.focus())
    },[]);
    (0,t.useEffect)(()=>{
      let e=null;
      try{
        e=function(e,o){
          if(!e)return null;
          try{
            let t=JSON.parse(e);
            if(!t||2!==t.rev||"number"!=typeof t.ts||o-t.ts>31536e6||t.ts>o+6e4)return null;
            return{
              rev:t.rev,ts:t.ts,analytics:!0===t.analytics,marketing:!0===t.marketing
            }
          }catch{
            return null
          }
        }(window.localStorage.getItem(i),Date.now())
      }catch{
      }e&&(L.current={
        analytics:e.analytics,marketing:e.marketing
      },r(L.current));
      let o=e=>{
        let o=e.target instanceof Element?e.target.closest("[data-cookie-settings]"):null;
        o&&(e.preventDefault(),P(o))
      },t=()=>{
        ("#cai-dat-cookie"===window.location.hash||"#cookie-settings"===window.location.hash)&&P(null)
      };
      document.addEventListener("click",o),window.addEventListener("hashchange",t),t();
      let a=null;
      if(k&&!e||y){
        let e=document.getElementById("bcdc");
        e&&!e.hidden?(a=new MutationObserver(()=>{
          e.hidden&&(a?.disconnect(),v(!0))
        })).observe(e,{
          attributes:!0,attributeFilter:["hidden"]
        }):v(!0)
      }return()=>{
        document.removeEventListener("click",o),window.removeEventListener("hashchange",t),a?.disconnect()
      }
    },[k,y,P]),(0,t.useEffect)(()=>{
      if(!w)return;
      let e=document.documentElement,o=e.style.overflow;
      return e.style.overflow="hidden",N.current?.querySelector(g)?.focus(),()=>{
        e.style.overflow=o
      }
    },[w]);
    let $=e=>{
      let o={
        analytics:E.includes("analytics")&&e.analytics,marketing:E.includes("marketing")&&e.marketing
      },t=L.current.analytics;
      y||function(e){
        try{
          let o={
            rev:2,ts:Date.now(),analytics:e.analytics,marketing:e.marketing
          };
          window.localStorage.setItem(i,JSON.stringify(o))
        }catch{
        }
      }(o),L.current=o,r(o),y||!t||o.analytics||function(){
        try{
          let e=document.cookie.split(";").map(e=>e.split("=")[0]?.trim()??"").filter(e=>/^_ga($|_)|^_gid$|^_gat/.test(e));
          if(!e.length)return;
          let o=window.location.hostname.split("."),t=[null];
          for(let e=0;
          e<o.length-1;
          e++)t.push("."+o.slice(e).join("."));
          for(let o of e)for(let e of t)document.cookie=`${o}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${e?`;
           domain=${
            e
          }`:""}`
        }catch{
        }
      }(),window.dispatchEvent(new CustomEvent("bc:consent",{
        detail:o
      })),v(!1),w&&S()
    };
    return f||w?(0,o.jsxs)(o.Fragment,{
      children:[f&&(0,o.jsxs)("div",{
        className:"bc-ck-bar bc-glass",role:"region","aria-label":e.region,inert:w,children:[y&&(0,o.jsx)("span",{
          className:"bc-ck-tag",title:e.previewNote,children:e.previewTag
        }),(0,o.jsx)("span",{
          className:"bc-ck-ic","aria-hidden":!0,children:(0,o.jsx)(p,{
            children:h
          })
        }),(0,o.jsx)("p",{
          className:"bc-ck-title",children:e.barTitle
        }),(0,o.jsxs)("p",{
          className:"bc-ck-text",children:[e.barText," ",(0,o.jsx)("a",{
            href:e.policyHref,children:e.policy
          })]
        }),(0,o.jsxs)("div",{
          className:"bc-ck-actions",children:[(0,o.jsxs)("button",{
            type:"button",className:"bc-ck-btn is-quiet bc-press",onClick:e=>P(e.currentTarget),children:[(0,o.jsx)(p,{
              size:18,children:d
            }),e.customize]
          }),(0,o.jsx)("button",{
            type:"button",className:"bc-ck-btn is-solid bc-press",onClick:()=>$(c),children:e.reject
          }),(0,o.jsx)("button",{
            type:"button",className:"bc-ck-btn is-solid bc-press",onClick:()=>$(l),children:e.accept
          })]
        })]
      }),w&&(0,o.jsx)("div",{
        className:"bc-ck-scrim",onMouseDown:e=>{
          e.target===e.currentTarget&&S()
        },children:(0,o.jsxs)("div",{
          ref:N,className:"bc-ck-panel",role:"dialog","aria-modal":"true","aria-labelledby":_,"aria-describedby":M,onKeyDown:e=>{
            if("Escape"===e.key){
              e.preventDefault(),S();
              return
            }if("Tab"!==e.key||!N.current)return;
            let o=[...N.current.querySelectorAll(g)];
            if(!o.length)return;
            let t=o[0],a=o[o.length-1];
            e.shiftKey&&document.activeElement===t?(e.preventDefault(),a.focus()):e.shiftKey||document.activeElement!==a||(e.preventDefault(),t.focus())
          },children:[(0,o.jsx)("span",{
            className:"bc-ck-grip","aria-hidden":!0
          }),(0,o.jsxs)("div",{
            className:"bc-ck-head",children:[(0,o.jsx)("span",{
              className:"bc-ck-ic","aria-hidden":!0,children:(0,o.jsx)(p,{
                children:h
              })
            }),(0,o.jsx)("h2",{
              id:_,children:e.panelTitle
            }),(0,o.jsx)("button",{
              type:"button",className:"bc-ck-x bc-press","aria-label":e.close,onClick:S,children:(0,o.jsx)(p,{
                children:(0,o.jsx)("path",{
                  d:"M6 6l12 12M18 6L6 18"
                })
              })
            })]
          }),(0,o.jsxs)("p",{
            id:M,className:"bc-ck-intro",children:[e.panelIntro," ",(0,o.jsx)("a",{
              href:e.policyHref,children:e.policy
            })]
          }),y&&(0,o.jsx)("p",{
            className:"bc-ck-note",children:e.previewNote
          }),(0,o.jsxs)("ul",{
            className:"bc-ck-cats",children:[(0,o.jsx)("li",{
              className:"bc-ck-cat",children:(0,o.jsxs)("div",{
                className:"bc-ck-row",children:[(0,o.jsx)("span",{
                  className:"bc-ck-cat-ic","aria-hidden":!0,children:(0,o.jsx)(p,{
                    children:m
                  })
                }),(0,o.jsxs)("span",{
                  className:"bc-ck-cat-body",children:[(0,o.jsx)("span",{
                    className:"bc-ck-t",children:e.necessary.title
                  }),(0,o.jsx)("span",{
                    className:"bc-ck-d",children:e.necessary.desc
                  })]
                }),(0,o.jsx)("span",{
                  className:"bc-ck-pill",children:e.alwaysOn
                })]
              })
            }),E.map(t=>{
              let a=`${T}-${t}`;
              return(0,o.jsx)("li",{
                className:"bc-ck-cat",children:(0,o.jsxs)("label",{
                  className:"bc-ck-row",htmlFor:a,children:[(0,o.jsx)("span",{
                    className:"bc-ck-cat-ic","aria-hidden":!0,children:(0,o.jsx)(p,{
                      children:b[t]
                    })
                  }),(0,o.jsxs)("span",{
                    className:"bc-ck-cat-body",children:[(0,o.jsx)("span",{
                      id:`${a}-t`,className:"bc-ck-t",children:e[t].title
                    }),(0,o.jsx)("span",{
                      id:`${a}-d`,className:"bc-ck-d",children:e[t].desc
                    })]
                  }),(0,o.jsxs)("span",{
                    className:"bc-ck-switch",children:[(0,o.jsx)("input",{
                      id:a,type:"checkbox",role:"switch","aria-labelledby":`${a}-t`,"aria-describedby":`${a}-d`,checked:I[t],onChange:e=>j(o=>({
                        ...o,[t]:e.target.checked
                      }))
                    }),(0,o.jsx)("span",{
                      className:"bc-ck-track","aria-hidden":!0
                    })]
                  })]
                })
              },t)
            })]
          }),(0,o.jsxs)("div",{
            className:"bc-ck-foot",children:[(0,o.jsx)("button",{
              type:"button",className:"bc-ck-btn is-line bc-press",onClick:()=>$(c),children:e.rejectAll
            }),(0,o.jsx)("button",{
              type:"button",className:"bc-ck-btn is-line bc-press",onClick:()=>$(l),children:e.acceptAll
            }),(0,o.jsx)("button",{
              type:"button",className:"bc-ck-btn is-cta bc-cta bc-press",onClick:()=>$(I),children:e.save
            })]
          })]
        })
      })]
    }):null
  }],85315)
},38332,e=>{
  "use strict";
  var o=e.i(43476),t=e.i(70703),a=e.i(71645);
  let n=e.i(98900).SIGNUP_PATH_RE,i=()=>e.A(61687),c=(0,t.default)(i,{
    ssr:!1,loading:()=>(0,o.jsx)(s,{
    })
  });
  function l(e){
    let o=e instanceof Element?e.closest("a[href]"):null;
    if(!o)return null;
    try{
      let e=new URL(o.href,location.href);
      return e.origin===location.origin&&n.test(e.pathname)?o:null
    }catch{
      return null
    }
  }function s(){
    return(0,o.jsxs)("div",{
      "aria-hidden":!0,className:"grid grid-cols-2 gap-2.5",children:[[0,1,2,3,4].map(e=>(0,o.jsx)("div",{
        className:`h-[58px] rounded-[14px] bg-surface-2 motion-safe:animate-pulse ${2===e||3===e?"max-[479px]:col-span-2":"col-span-2"}`
      },e)),(0,o.jsx)("div",{
        className:"col-span-2 mt-1 h-[54px] rounded-[14px] bg-surface-2 motion-safe:animate-pulse"
      })]
    })
  }e.s(["CONSULT_PATH",0,n,"ConsultModal",0,function({
    locale:e,copy:t,thanksHref:s
  }){
    let[r,g]=(0,a.useState)(!1),[u,p]=(0,a.useState)(!1),h=(0,a.useRef)(null),d=(0,a.useRef)(null),m=(0,a.useId)(),b=(0,a.useCallback)(()=>p(!1),[]);
    return((0,a.useEffect)(()=>{
      let e=e=>{
        if(e.defaultPrevented||0!==e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
        let o=l(e.target);
        !o||o.target&&"_self"!==o.target||o.hasAttribute("download")||n.test(location.pathname)||o.closest(".bc-consult")||(e.preventDefault(),d.current=o,g(!0),p(!0))
      },o=e=>{
        l(e.target)&&i()
      };
      return document.addEventListener("click",e,{
        capture:!0
      }),document.addEventListener("pointerover",o,{
        passive:!0
      }),document.addEventListener("focusin",o),()=>{
        document.removeEventListener("click",e,{
          capture:!0
        }),document.removeEventListener("pointerover",o),document.removeEventListener("focusin",o)
      }
    },[]),(0,a.useEffect)(()=>{
      if(!u)return;
      let e=document.documentElement,o=e.style.overflow,t=e.style.paddingRight,a=window.innerWidth-e.clientWidth;
      e.style.overflow="hidden",a>0&&(e.style.paddingRight=`${a}px`),h.current?.focus();
      let n=e=>{
        if("Escape"===e.key){
          e.preventDefault(),p(!1);
          return
        }if("Tab"!==e.key||!h.current)return;
        let o=[...h.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea, iframe, [tabindex]:not([tabindex="-1"])')].filter(e=>null!==e.offsetParent);
        if(!o.length)return;
        let t=o[0],a=o[o.length-1],n=document.activeElement;
        h.current.contains(n)?e.shiftKey&&(n===t||n===h.current)?(e.preventDefault(),a.focus()):e.shiftKey||n!==a||(e.preventDefault(),t.focus()):(e.preventDefault(),t.focus())
      };
      return document.addEventListener("keydown",n),()=>{
        document.removeEventListener("keydown",n),e.style.overflow=o,e.style.paddingRight=t;
        let a=d.current;
        a&&document.contains(a)&&a.focus({
          preventScroll:!0
        })
      }
    },[u]),r)?(0,o.jsxs)("div",{
      className:"bc-consult fixed inset-0 z-[100001] flex items-end justify-center sm:items-center sm:p-6",hidden:!u,children:[(0,o.jsx)("div",{
        "aria-hidden":!0,className:"bc-consult-scrim absolute inset-0 bg-scrim backdrop-blur-[5px]",onClick:b
      }),(0,o.jsxs)("div",{
        ref:h,role:"dialog","aria-modal":"true","aria-labelledby":m,tabIndex:-1,className:"bc-consult-panel relative flex max-h-[92dvh] w-full max-w-[520px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[24px] border border-hairline bg-surface-1 px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl shadow-shade-glow outline-none sm:gap-[18px] sm:rounded-[28px] sm:px-8 sm:pt-7 sm:pb-7",children:[(0,o.jsx)("span",{
          "aria-hidden":!0,className:"mx-auto block h-1 w-10 shrink-0 rounded-full bg-edge-soft sm:hidden"
        }),(0,o.jsx)("button",{
          type:"button",onClick:b,"aria-label":t.close,className:"bc-press absolute top-3 right-3 grid size-10 place-items-center rounded-full text-ink-4 transition-colors hover:bg-surface-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:top-4 sm:right-4",children:(0,o.jsx)("svg",{
            "aria-hidden":!0,viewBox:"0 0 24 24",className:"size-5",fill:"none",stroke:"currentColor",strokeWidth:"2",strokeLinecap:"round",children:(0,o.jsx)("path",{
              d:"M6 6l12 12M18 6 6 18"
            })
          })
        }),(0,o.jsxs)("div",{
          className:"flex items-center gap-3.5 pr-12",children:[(0,o.jsx)("span",{
            className:"relative size-14 shrink-0 overflow-hidden rounded-full border-2 border-accent bg-accent-soft",children:(0,o.jsx)("img",{
              src:"/brand/mascot-consult-128.webp",alt:"",width:64,height:61,decoding:"async",className:"absolute top-1 left-1/2 w-16 max-w-none -translate-x-1/2"
            })
          }),(0,o.jsxs)("span",{
            className:"flex min-w-0 flex-col gap-1",children:[(0,o.jsx)("span",{
              className:"text-small font-semibold text-ink",children:t.team
            }),(0,o.jsxs)("span",{
              className:"inline-flex items-center gap-1.5 text-caption font-medium text-accent",children:[(0,o.jsx)("span",{
                "aria-hidden":!0,className:"size-1.5 rounded-full bg-accent"
              }),t.tag]
            })]
          })]
        }),(0,o.jsxs)("div",{
          className:"flex flex-col gap-2",children:[(0,o.jsx)("h2",{
            id:m,className:"text-h4 text-ink",children:t.title
          }),(0,o.jsx)("p",{
            className:"text-small text-ink-4 sm:text-body",children:t.intro
          })]
        }),(0,o.jsx)(c,{
          locale:e,copy:t,thanksHref:s
        }),(0,o.jsxs)("div",{
          className:"flex flex-col gap-2.5",children:[(0,o.jsx)("p",{
            className:"text-caption font-medium text-ink-4",children:t.chatTitle
          }),(0,o.jsx)("div",{
            className:"grid grid-cols-3 gap-2",children:t.channels.map(e=>(0,o.jsxs)("a",{
              href:e.href,...e.newTab?{
                target:"_blank",rel:"noopener"
              }:{
              },"data-track":"cta_click","data-track-id":`consult_${e.name.toLowerCase()}`,className:"bc-press flex h-16 flex-col items-center justify-center gap-1.5 rounded-[14px] border border-edge-soft bg-surface-2 text-caption font-semibold text-ink-2 transition-colors hover:border-accent-edge hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",children:[e.icon&&"Zalo"===e.name?(0,o.jsx)("span",{
                className:"grid size-[26px] place-items-center rounded-full bg-white ring-1 ring-black/10",children:(0,o.jsx)("img",{
                  src:e.icon,alt:"",width:20,height:20,decoding:"async",className:"size-5"
                })
              }):e.icon?(0,o.jsx)("img",{
                src:e.icon,alt:"",width:22,height:22,decoding:"async",className:"size-[22px]"
              }):(0,o.jsx)("svg",{
                "aria-hidden":!0,viewBox:"0 0 24 24",className:"size-[22px] text-accent",fill:"none",stroke:"currentColor",strokeWidth:"2",strokeLinecap:"round",strokeLinejoin:"round",children:(0,o.jsx)("path",{
                  d:"M3.5 6.5h17v11h-17zm0 0 8.5 6.5 8.5-6.5"
                })
              }),e.label??e.name]
            },e.name))
          })]
        }),(0,o.jsxs)("p",{
          className:"flex items-center justify-center gap-2 border-t border-hairline pt-4 text-center text-caption text-ink-4",children:[(0,o.jsx)("svg",{
            "aria-hidden":!0,viewBox:"0 0 24 24",className:"size-4 shrink-0 text-accent",fill:"none",stroke:"currentColor",strokeWidth:"2.4",strokeLinecap:"round",strokeLinejoin:"round",children:(0,o.jsx)("path",{
              d:"M5 12.5l4.5 4.5L19 7.5"
            })
          }),(0,o.jsx)("span",{
            children:t.trust.map((e,t)=>(0,o.jsxs)("span",{
              children:[t>0&&" · ",(0,o.jsx)("strong",{
                className:"font-semibold text-ink tabular-nums",children:e.val
              })," ",e.label]
            },e.val))
          })]
        })]
      })]
    }):null
  }])
},68760,e=>{
  "use strict";
  var o=e.i(71645);
  e.s(["SpotlightRoot",0,function(){
    return(0,o.useEffect)(()=>{
      if(!window.matchMedia?.("(hover: hover)").matches)return;
      let e=e=>{
        if("touch"===e.pointerType)return;
        let o=e.target?.closest?.(".bc-spot, .vtp-whycard, .vtp-trust-card, .bca-card, .bca-member");
        if(!o)return;
        let t=o.getBoundingClientRect();
        o.style.setProperty("--fx-x",`${Math.round(e.clientX-t.left)}px`),o.style.setProperty("--fx-y",`${Math.round(e.clientY-t.top)}px`)
      };
      return document.addEventListener("pointermove",e,{
        passive:!0
      }),()=>document.removeEventListener("pointermove",e)
    },[]),null
  }])
},44100,e=>{
  "use strict";
  var o=e.i(43476),t=e.i(71645);
  e.s(["BackToTop",0,function({
    label:e
  }){
    let[a,n]=(0,t.useState)(!1);
    return(0,t.useEffect)(()=>{
      let e=()=>n(window.scrollY>500);
      return e(),window.addEventListener("scroll",e,{
        passive:!0
      }),()=>window.removeEventListener("scroll",e)
    },[]),(0,o.jsx)("button",{
      type:"button","aria-label":e,"aria-hidden":!a,tabIndex:a?void 0:-1,onClick:()=>{
        let e;
        return a&&(e=window.matchMedia("(prefers-reduced-motion: reduce)").matches,void window.scrollTo({
          top:0,behavior:e?"auto":"smooth"
        }))
      },className:`flex size-11 items-center justify-center rounded-full border border-edge bg-surface-2 text-ink shadow-lg shadow-shade-glow transition-[opacity,translate,scale,border-color] duration-300 hover:border-accent-edge hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-safe:active:scale-[0.94] ${a?"pointer-events-auto translate-y-0 opacity-100":"pointer-events-none translate-y-3 opacity-0"}`,children:(0,o.jsx)("svg",{
        "aria-hidden":!0,viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"2",strokeLinecap:"round",strokeLinejoin:"round",children:(0,o.jsx)("path",{
          d:"M12 19V5M5 12l7-7 7 7"
        })
      })
    })
  }])
},28876,e=>{
  "use strict";
  var o=e.i(43476),t=e.i(71645),a=e.i(18566),n=e.i(61745),i=t["use".trim()],c=e.i(49092),l=e.i(77105),s=e.i(89790),r=e.i(33165),g=e.i(6218);
  let u={
    locales:g.locales,defaultLocale:g.defaultLocale,localePrefix:"always",localeDetection:!1,alternateLinks:!1
  };
  ({
    ...u,locales:g.routedLocales
  });
  let{
    Link:p,redirect:h,usePathname:d,useRouter:m,getPathname:b
  }=function(e){
    let{
      Link:g,config:u,getPathname:p,...h
    }=function(e,n){
      var r,g,u;
      let p={
        ...r=n||{
        },localePrefix:"object"==typeof(u=r.localePrefix)?u:{
          mode:u||"always"
        },localeCookie:!!((g=r.localeCookie)??1)&&{
          name:"NEXT_LOCALE",sameSite:"lax",..."object"==typeof g&&g
        },localeDetection:r.localeDetection??!0,alternateLinks:r.alternateLinks??!0
      },h=p.pathnames,d=(0,t.forwardRef)(function({
        href:t,locale:a,...n
      },s){
        let r,g;
        "object"==typeof t?(r=t.pathname,g=t.params):r=t;
        let u=(0,c.isLocalizableHref)(t),d=e(),b=(0,c.isPromise)(d)?i(d):d,k=u?m({
          locale:a||b,href:null==h?r:{
            pathname:r,params:g
          },forcePrefix:null!=a||void 0
        }):r;
        return(0,o.jsx)(l.default,{
          ref:s,href:"object"==typeof t?{
            ...t,pathname:k
          }:k,locale:a,localeCookie:p.localeCookie,...n
        })
      });
      function m(e){
        let o,{
          forcePrefix:t,href:a,locale:n
        }=e;
        return null==h?"object"==typeof a?(o=a.pathname,a.query&&(o+=(0,s.serializeSearchParams)(a.query))):o=a:o=(0,s.compileLocalizedPathname)({
          locale:n,...(0,s.normalizeNameOrNameWithParams)(a),pathnames:p.pathnames
        }),(0,s.applyPathnamePrefix)(o,n,p,t)
      }function b(e){
        return function(o,...t){
          return e(m(o),...t)
        }
      }return{
        config:p,Link:d,redirect:b(a.redirect),permanentRedirect:b(a.permanentRedirect),getPathname:m
      }
    }(n.useLocale,e);
    return{
      ...h,Link:g,usePathname:function(){
        let e,o,i=(e=(0,a.usePathname)(),o=(0,n.useLocale)(),(0,t.useMemo)(()=>{
          if(!e)return e;
          let t=e,a=(0,c.getLocalePrefix)(o,u.localePrefix);
          if((0,c.hasPathnamePrefixed)(a,e))t=(0,c.unprefixPathname)(e,a);
          else if("never"!==u.localePrefix.mode&&u.localePrefix.prefixes){
            let a=(0,c.getLocaleAsPrefix)(o);
            (0,c.hasPathnamePrefixed)(a,e)&&(t=(0,c.unprefixPathname)(e,a))
          }return t
        },[u.localePrefix,o,e])),l=(0,n.useLocale)();
        return(0,t.useMemo)(()=>i&&u.pathnames?(0,s.getRoute)(l,i,u.pathnames):i,[l,i])
      },useRouter:function(){
        let e=(0,a.useRouter)(),o=(0,n.useLocale)();
        return(0,t.useMemo)(()=>{
          function t(e){
            return function(t,a){
              let{
                locale:n,...i
              }=a||{
              },c=[p({
                href:t,locale:n||o,forcePrefix:null!=n||void 0
              })];
              Object.keys(i).length>0&&c.push(i),(0,r.default)(u.localeCookie,o,n),e(...c)
            }
          }return{
            ...e,push:t(e.push),replace:t(e.replace),prefetch:t(e.prefetch)
          }
        },[o,e])
      },getPathname:p
    }
  }(u);
  var k=e.i(17817),f=e.i(81130);
  let v={
    "/vi/xm":"/vi/broker/xm","/en/xm":"/en/broker/xm","/vi/exness":"/vi/broker/exness","/en/exness":"/en/broker/exness","/vi/vantage":"/vi/broker/vantage","/en/vantage":"/en/broker/vantage","/vi/hfm":"/vi/broker/hfm","/en/hfm":"/en/broker/hfm","/vi/ecmarkets":"/vi/broker/ecmarkets","/en/ecmarkets":"/en/broker/ecmarkets"
  },w={
    "/en/forex":"/en/broker","/en/kucoin-2":"/en/exchange/kucoin","/vi/ma-gioi-thieu-backcom-crypto":"/en/ma-gioi-thieu-backcom-crypto","/vi/kucoin-2":"/en/exchange/kucoin","/vi/huong-dan-nhap-ma-moi-okx":"/en/exchange/okx","/vi/thi-truong/crypto":"/vi/blog"
  };
  function x(e,o){
    let t=e=>{
      let o=e;
      try{
        o=decodeURIComponent(e)
      }catch{
      }return o.normalize("NFC").toLowerCase().replace(/\/+$/,"")
    };
    return t(e)===t(o)
  }function y(e,o,t,a){
    let n={
    },i=null,c=a?.locale.toLowerCase();
    for(let{
      hreflang:o,href:t
    }of e){
      let e=o.toLowerCase(),a=function(e){
        try{
          return new URL(e,"https://backcom.io").pathname
        }catch{
          return null
        }
      }(t);
      c&&e===c&&a&&null===i&&(i=a),g.locales.includes(e)&&!n[e]&&a&&(a===`/${e}`||a.startsWith(`/${e}/`))&&(n[e]=a)
    }if(a){
      if(!i||!x(i,a.path))return{
      }
    }else if(!n[o]||!x(n[o],t))return{
    };
    let l={
    };
    for(let e of g.locales){
      let t=n[e];
      t&&(a||e!==o)&&("ko"===e&&(0,f.isRetiredKoUrl)(t)||(l[e]=t))
    }return l
  }let I={
    "/en/binance-account-security-checklist":["/vi/bao-mat-tai-khoan-binance","/en/binance-account-security-checklist",null],"/en/binance-deposit-and-withdrawal-p2p":["/vi/nap-rut-tien-binance-p2p","/en/binance-deposit-and-withdrawal-p2p",null],"/en/binance-vs-bybit-exchange-comparison":["/vi/so-sanh-binance-va-bybit","/en/binance-vs-bybit-exchange-comparison",null],"/en/cross-margin-vs-isolated-margin":["/vi/cross-va-isolated-ky-quy-cheo-co-lap","/en/cross-margin-vs-isolated-margin",null],"/en/crypto-copy-trading-platforms-risks":["/vi/copy-trade-crypto-so-sanh-san","/en/crypto-copy-trading-platforms-risks",null],"/en/crypto-tax-in-vietnam-guide":["/vi/thue-crypto-viet-nam-cach-tinh","/en/crypto-tax-in-vietnam-guide",null],"/en/deposit-usdt-to-a-forex-broker":["/vi/nap-tien-san-forex-bang-usdt","/en/deposit-usdt-to-a-forex-broker",null],"/en/e8-markets-review-rules-payouts":["/vi/quy-e8-markets-review","/en/e8-markets-review-rules-payouts",null],"/en/forex-brokers-for-ea-trading":["/vi/san-forex-chay-ea-tot-nhat","/en/forex-brokers-for-ea-trading",null],"/en/forex-order-types-mt5-guide":["/vi/cac-loai-lenh-trong-forex-lenh-cho","/en/forex-order-types-mt5-guide",null],"/en/gate-trading-fees":["/vi/phi-giao-dich-gate-io","/en/gate-trading-fees",null],"/en/grid-trading-bot-setup-risks":["/vi/bot-grid-la-gi-cach-cai-bot-luoi","/en/grid-trading-bot-setup-risks",null],"/en/hfm-vs-vantage-gold-trading-costs":["/vi/so-sanh-hfm-va-vantage-phi-hoan-phi","/en/hfm-vs-vantage-gold-trading-costs",null],"/en/how-to-calculate-liquidation-price":["/vi/cach-tinh-gia-thanh-ly-futures","/en/how-to-calculate-liquidation-price",null],"/en/how-to-open-a-vantage-account":["/vi/cach-dang-ky-tai-khoan-vantage","/en/how-to-open-a-vantage-account",null],"/en/how-to-open-a-vt-markets-account":["/vi/cach-dang-ky-tai-khoan-vt-markets","/en/how-to-open-a-vt-markets-account",null],"/en/how-to-open-an-exness-account":["/vi/cach-dang-ky-tai-khoan-exness","/en/how-to-open-an-exness-account",null],"/en/how-to-register-on-binance-kyc":[null,"/en/how-to-register-on-binance-kyc",null],"/en/how-to-sign-up-for-bybit":[null,"/en/how-to-sign-up-for-bybit",null],"/en/ic-markets-rebates-per-lot":["/vi/hoan-phi-ic-markets-muc-hoan-moi-lot","/en/ic-markets-rebates-per-lot",null],"/en/is-bybit-legit-review":["/vi/bybit-co-uy-tin-khong","/en/is-bybit-legit-review",null],"/en/is-ec-markets-legit":["/vi/ec-markets-co-uy-tin-khong","/en/is-ec-markets-legit",null],"/en/is-forex-trading-legal-in-vietnam":["/vi/forex-co-hop-phap-o-viet-nam-khong","/en/is-forex-trading-legal-in-vietnam",null],"/en/is-mexc-legit":["/vi/san-mexc-co-uy-tin-khong","/en/is-mexc-legit",null],"/en/is-okx-legit-review":["/vi/san-okx-co-uy-tin-khong","/en/is-okx-legit-review",null],"/en/is-vt-markets-legit":["/vi/vt-markets-co-uy-tin-khong-giay-phep","/en/is-vt-markets-legit",null],"/en/maven-trading-review-challenge-fees":["/vi/quy-maven-trading-review","/en/maven-trading-review-challenge-fees",null],"/en/open-an-ultima-markets-account":["/vi/cach-dang-ky-tai-khoan-ultima-markets","/en/open-an-ultima-markets-account",null],"/en/prop-firm-consistency-rule-guide":["/vi/consistency-rule-la-gi-trade-quy","/en/prop-firm-consistency-rule-guide",null],"/en/prop-firm-ea-trading-rules":["/vi/trade-quy-bang-ea-quy-cho-phep","/en/prop-firm-ea-trading-rules",null],"/en/prop-firm-news-trading-rules":["/vi/trade-tin-khi-thi-quy-news-trading","/en/prop-firm-news-trading-rules",null],"/en/ultima-markets-rebates-markup-links":["/vi/hoan-phi-ultima-markets-chon-link","/en/ultima-markets-rebates-markup-links",null],"/en/vantage-vs-ic-markets-gold-costs":["/vi/so-sanh-vantage-va-ic-markets","/en/vantage-vs-ic-markets-gold-costs",null],"/en/what-is-a-forex-expert-advisor":["/vi/ea-forex-la-gi-robot-giao-dich","/en/what-is-a-forex-expert-advisor",null],"/en/what-is-a-trailing-stop-mt5":["/vi/trailing-stop-la-gi-cach-cai-mt5","/en/what-is-a-trailing-stop-mt5",null],"/en/what-is-an-ecn-account-costs":["/vi/tai-khoan-ecn-la-gi","/en/what-is-an-ecn-account-costs",null],"/en/what-is-funding-rate-guide":["/vi/funding-rate-la-gi-cach-tinh","/en/what-is-funding-rate-guide",null],"/en/what-is-leverage-in-forex":["/vi/don-bay-trong-forex-la-gi-cach-tinh","/en/what-is-leverage-in-forex",null],"/en/xm-vs-hfm-gold-trading-costs":["/vi/so-sanh-xm-va-hfm-phi-hoan-phi","/en/xm-vs-hfm-gold-trading-costs",null],"/vi/bao-mat-tai-khoan-binance":["/vi/bao-mat-tai-khoan-binance","/en/binance-account-security-checklist",null],"/vi/bot-grid-la-gi-cach-cai-bot-luoi":["/vi/bot-grid-la-gi-cach-cai-bot-luoi","/en/grid-trading-bot-setup-risks",null],"/vi/bybit-co-uy-tin-khong":["/vi/bybit-co-uy-tin-khong","/en/is-bybit-legit-review",null],"/vi/cac-loai-lenh-trong-forex-lenh-cho":["/vi/cac-loai-lenh-trong-forex-lenh-cho","/en/forex-order-types-mt5-guide",null],"/vi/cach-dang-ky-tai-khoan-ec-markets":["/vi/cach-dang-ky-tai-khoan-ec-markets",null,null],"/vi/cach-dang-ky-tai-khoan-exness":["/vi/cach-dang-ky-tai-khoan-exness","/en/how-to-open-an-exness-account",null],"/vi/cach-dang-ky-tai-khoan-ultima-markets":["/vi/cach-dang-ky-tai-khoan-ultima-markets","/en/open-an-ultima-markets-account",null],"/vi/cach-dang-ky-tai-khoan-vantage":["/vi/cach-dang-ky-tai-khoan-vantage","/en/how-to-open-a-vantage-account",null],"/vi/cach-dang-ky-tai-khoan-vt-markets":["/vi/cach-dang-ky-tai-khoan-vt-markets","/en/how-to-open-a-vt-markets-account",null],"/vi/cach-tinh-gia-thanh-ly-futures":["/vi/cach-tinh-gia-thanh-ly-futures","/en/how-to-calculate-liquidation-price",null],"/vi/cach-tinh-pip-vang-xauusd-theo-lot":["/vi/cach-tinh-pip-vang-xauusd-theo-lot",null,null],"/vi/chi-bao-rsi-la-gi-cach-dung":["/vi/chi-bao-rsi-la-gi-cach-dung",null,null],"/vi/chi-so-dxy-la-gi-usd-index":["/vi/chi-so-dxy-la-gi-usd-index",null,null],"/vi/consistency-rule-la-gi-trade-quy":["/vi/consistency-rule-la-gi-trade-quy","/en/prop-firm-consistency-rule-guide",null],"/vi/copy-trade-crypto-so-sanh-san":["/vi/copy-trade-crypto-so-sanh-san","/en/crypto-copy-trading-platforms-risks",null],"/vi/cross-va-isolated-ky-quy-cheo-co-lap":["/vi/cross-va-isolated-ky-quy-cheo-co-lap","/en/cross-margin-vs-isolated-margin",null],"/vi/don-bay-trong-forex-la-gi-cach-tinh":["/vi/don-bay-trong-forex-la-gi-cach-tinh","/en/what-is-leverage-in-forex",null],"/vi/ea-forex-la-gi-robot-giao-dich":["/vi/ea-forex-la-gi-robot-giao-dich","/en/what-is-a-forex-expert-advisor",null],"/vi/ec-markets-co-uy-tin-khong":["/vi/ec-markets-co-uy-tin-khong","/en/is-ec-markets-legit",null],"/vi/forex-co-hop-phap-o-viet-nam-khong":["/vi/forex-co-hop-phap-o-viet-nam-khong","/en/is-forex-trading-legal-in-vietnam",null],"/vi/funding-rate-la-gi-cach-tinh":["/vi/funding-rate-la-gi-cach-tinh","/en/what-is-funding-rate-guide",null],"/vi/gap-gia-la-gi-gap-dau-tuan":["/vi/gap-gia-la-gi-gap-dau-tuan",null,null],"/vi/hedging-trong-forex-khoa-lenh":["/vi/hedging-trong-forex-khoa-lenh",null,null],"/vi/ho-tro-va-khang-cu-cach-xac-dinh":["/vi/ho-tro-va-khang-cu-cach-xac-dinh",null,null],"/vi/hoan-phi-ec-markets-chon-link-markup":["/vi/hoan-phi-ec-markets-chon-link-markup",null,null],"/vi/hoan-phi-ic-markets-muc-hoan-moi-lot":["/vi/hoan-phi-ic-markets-muc-hoan-moi-lot","/en/ic-markets-rebates-per-lot",null],"/vi/hoan-phi-ultima-markets-chon-link":["/vi/hoan-phi-ultima-markets-chon-link","/en/ultima-markets-rebates-markup-links",null],"/vi/hoan-phi-vt-markets-muc-hoan-moi-lot":["/vi/hoan-phi-vt-markets-muc-hoan-moi-lot",null,null],"/vi/nap-rut-tien-binance-p2p":["/vi/nap-rut-tien-binance-p2p","/en/binance-deposit-and-withdrawal-p2p",null],"/vi/nap-rut-tien-exness-thoi-gian-xu-ly":["/vi/nap-rut-tien-exness-thoi-gian-xu-ly",null,null],"/vi/nap-tien-san-forex-bang-usdt":["/vi/nap-tien-san-forex-bang-usdt","/en/deposit-usdt-to-a-forex-broker",null],"/vi/nhat-ky-giao-dich-trading-journal":["/vi/nhat-ky-giao-dich-trading-journal",null,null],"/vi/phi-giao-dich-gate-io":["/vi/phi-giao-dich-gate-io","/en/gate-trading-fees",null],"/vi/phi-swap-la-gi-phi-qua-dem-forex":["/vi/phi-swap-la-gi-phi-qua-dem-forex",null,null],"/vi/quy-e8-markets-review":["/vi/quy-e8-markets-review","/en/e8-markets-review-rules-payouts",null],"/vi/quy-maven-trading-review":["/vi/quy-maven-trading-review","/en/maven-trading-review-challenge-fees",null],"/vi/san-forex-chay-ea-tot-nhat":["/vi/san-forex-chay-ea-tot-nhat","/en/forex-brokers-for-ea-trading",null],"/vi/san-mexc-co-uy-tin-khong":["/vi/san-mexc-co-uy-tin-khong","/en/is-mexc-legit",null],"/vi/san-okx-co-uy-tin-khong":["/vi/san-okx-co-uy-tin-khong","/en/is-okx-legit-review",null],"/vi/scaling-plan-la-gi-tang-von-quy":["/vi/scaling-plan-la-gi-tang-von-quy",null,null],"/vi/so-sanh-binance-va-bybit":["/vi/so-sanh-binance-va-bybit","/en/binance-vs-bybit-exchange-comparison",null],"/vi/so-sanh-ftmo-va-the5ers-nen-chon-quy":["/vi/so-sanh-ftmo-va-the5ers-nen-chon-quy",null,null],"/vi/so-sanh-hfm-va-vantage-phi-hoan-phi":["/vi/so-sanh-hfm-va-vantage-phi-hoan-phi","/en/hfm-vs-vantage-gold-trading-costs",null],"/vi/so-sanh-vantage-va-ic-markets":["/vi/so-sanh-vantage-va-ic-markets","/en/vantage-vs-ic-markets-gold-costs",null],"/vi/so-sanh-xm-va-hfm-phi-hoan-phi":["/vi/so-sanh-xm-va-hfm-phi-hoan-phi","/en/xm-vs-hfm-gold-trading-costs",null],"/vi/swing-trading-la-gi-giao-dich-swing":["/vi/swing-trading-la-gi-giao-dich-swing",null,null],"/vi/tai-khoan-ecn-la-gi":["/vi/tai-khoan-ecn-la-gi","/en/what-is-an-ecn-account-costs",null],"/vi/thi-quy-1-buoc-hay-2-buoc":["/vi/thi-quy-1-buoc-hay-2-buoc",null,null],"/vi/thue-crypto-viet-nam-cach-tinh":["/vi/thue-crypto-viet-nam-cach-tinh","/en/crypto-tax-in-vietnam-guide",null],"/vi/trade-quy-bang-ea-quy-cho-phep":["/vi/trade-quy-bang-ea-quy-cho-phep","/en/prop-firm-ea-trading-rules",null],"/vi/trade-tin-khi-thi-quy-news-trading":["/vi/trade-tin-khi-thi-quy-news-trading","/en/prop-firm-news-trading-rules",null],"/vi/trailing-stop-la-gi-cach-cai-mt5":["/vi/trailing-stop-la-gi-cach-cai-mt5","/en/what-is-a-trailing-stop-mt5",null],"/vi/truot-gia-la-gi-slippage-forex":["/vi/truot-gia-la-gi-slippage-forex",null,null],"/vi/vt-markets-co-uy-tin-khong-giay-phep":["/vi/vt-markets-co-uy-tin-khong-giay-phep","/en/is-vt-markets-legit",null]
  };
  var j=e.i(86011);
  let L=["vi","en","ko"],C=["mrdat","bermouth","backcom","jack"],N=e=>L.includes(e),T={
    "/en/blog/exness":["/vi/blog/exness","/en/blog/exness","/ko/blog/exness"],"/en/blog/guides":["/vi/blog/huong-dan","/en/blog/guides","/ko/blog"],"/en/blog/hfm":["/vi/blog/hfm","/en/blog/hfm","/ko/blog"],"/en/blog/ic-markets":["/vi/blog/ic-markets","/en/blog/ic-markets","/ko/blog/ic-markets"],"/en/blog/insight":["/vi/blog/insight","/en/blog/insight","/ko/blog/insight"],"/en/blog/knowledge":["/vi/blog/kien-thuc","/en/blog/knowledge","/ko/blog"],"/en/blog/prop-trading":["/vi/blog/trade-quy","/en/blog/prop-trading","/ko/blog"],"/en/blog/ultima-markets":["/vi/blog/ultima","/en/blog/ultima-markets","/ko/blog/ultima-markets"],"/en/blog/vantage":["/vi/blog/vantage","/en/blog/vantage","/ko/blog"],"/ko/blog/exness":["/vi/blog/exness","/en/blog/exness","/ko/blog/exness"],"/ko/blog/ic-markets":["/vi/blog/ic-markets","/en/blog/ic-markets","/ko/blog/ic-markets"],"/ko/blog/insight":["/vi/blog/insight","/en/blog/insight","/ko/blog/insight"],"/ko/blog/ultima-markets":["/vi/blog/ultima","/en/blog/ultima-markets","/ko/blog/ultima-markets"],"/vi/blog/binance":["/vi/blog/binance","/en/blog","/ko/blog"],"/vi/blog/bingx":["/vi/blog/bingx","/en/blog","/ko/blog"],"/vi/blog/bybit":["/vi/blog/bybit","/en/blog","/ko/blog"],"/vi/blog/exness":["/vi/blog/exness","/en/blog/exness","/ko/blog/exness"],"/vi/blog/hashkey":["/vi/blog/hashkey","/en/blog","/ko/blog"],"/vi/blog/hfm":["/vi/blog/hfm","/en/blog/hfm","/ko/blog"],"/vi/blog/huong-dan":["/vi/blog/huong-dan","/en/blog/guides","/ko/blog"],"/vi/blog/ic-markets":["/vi/blog/ic-markets","/en/blog/ic-markets","/ko/blog/ic-markets"],"/vi/blog/insight":["/vi/blog/insight","/en/blog/insight","/ko/blog/insight"],"/vi/blog/kien-thuc":["/vi/blog/kien-thuc","/en/blog/knowledge","/ko/blog"],"/vi/blog/kucoin":["/vi/blog/kucoin","/en/blog","/ko/blog"],"/vi/blog/mexc":["/vi/blog/mexc","/en/blog","/ko/blog"],"/vi/blog/okx":["/vi/blog/okx","/en/blog","/ko/blog"],"/vi/blog/su-kien":["/vi/blog/su-kien","/en/blog","/ko/blog"],"/vi/blog/tin-tuc":["/vi/blog/tin-tuc","/en/blog","/ko/blog"],"/vi/blog/trade-quy":["/vi/blog/trade-quy","/en/blog/prop-trading","/ko/blog"],"/vi/blog/ultima":["/vi/blog/ultima","/en/blog/ultima-markets","/ko/blog/ultima-markets"],"/vi/blog/vantage":["/vi/blog/vantage","/en/blog/vantage","/ko/blog"],"/vi/blog/xm":["/vi/blog/xm","/en/blog","/ko/blog"]
  };
  function _(e){
    try{
      return decodeURIComponent(e)
    }catch{
      return e
    }
  }let M=new Map,E=new Map;
  for(let e of[{
    wpId:6018,locale:"vi",slug:"10-du-doan-crypto-cua-bitwise-gui-toi-2026",group:"g083",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Bitwise_chay-1024x576.png"
  },{
    wpId:6176,locale:"vi",slug:"1011-whale-la-ai",group:"g084",ogImage:"https://backcom.io/wp-content/uploads/2025/12/1011_Whale-1024x576.png"
  },{
    wpId:9580,locale:"vi",slug:"3-buoc-chuyen-doi-tac-backcom-vantage",group:"g085",ogImage:"https://backcom.io/wp-content/uploads/2026/03/chuyen-doi-tac-vantage-1024x576.png"
  },{
    wpId:6594,locale:"vi",slug:"3-loai-phi-giao-dich-futures-trader-can-biet",group:"g086",ogImage:"https://backcom.io/wp-content/uploads/2025/12/3-Loai-Phi-Giao-Dich-Futures-Phai-Biet-Loai-Thu-3-Khien-99-Trader-Chay-Tai-Khoan-1.png"
  },{
    wpId:15820,locale:"vi",slug:"7-loi-thi-quy-truot-challenge",group:"g087",ogImage:"https://backcom.io/wp-content/uploads/2026/09/7-Loi-Thi-Quy-Khien-Trader-Truot-Challenge-Va-Cach-Tranh.png"
  },{
    wpId:7870,locale:"vi",slug:"altcoin-la-gi-vi-sao-loi-nhuan-khong-den-tu-bitcoin",group:"g088",ogImage:"https://backcom.io/wp-content/uploads/2026/01/Altcoin-la-gi.png"
  },{
    wpId:9925,locale:"vi",slug:"backcom-1-lot-bac-exness",group:"g089",ogImage:"https://backcom.io/wp-content/uploads/2026/03/backcom-1-lot-bac-exness.png"
  },{
    wpId:10394,locale:"vi",slug:"backcom-1-lot-bac-xm",group:"g090",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Backcom_1_lot_bac_xm-1-1024x576.png"
  },{
    wpId:9872,locale:"vi",slug:"backcom-1-lot-btc-exness",group:"g091",ogImage:"https://backcom.io/wp-content/uploads/2026/03/backcom-1-lot-btc-exness.png"
  },{
    wpId:9908,locale:"vi",slug:"backcom-1-lot-vang-exness",group:"g092",ogImage:"https://backcom.io/wp-content/uploads/2026/03/backcom-1-lot-vang-exness.png"
  },{
    wpId:10334,locale:"vi",slug:"backcom-1-lot-vang-xm",group:"g093",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Backcom_1_lot_vang_xm-1-1024x576.png"
  },{
    wpId:8053,locale:"vi",slug:"backcom-bybit-co-gi-vuot-troi",group:"g094",ogImage:"https://backcom.io/wp-content/uploads/2026/01/Backcom_Bybit.png"
  },{
    wpId:12136,locale:"vi",slug:"backcom-exness-la-gi-cach-nhan-hoan-phi-giao-dich-exness",group:"g061",ogImage:"https://backcom.io/wp-content/uploads/2026/07/thumnail-1.png"
  },{
    wpId:12274,locale:"vi",slug:"backcom-forex-la-gi-cach-trader-nhan-lai-mot-phan-phi-giao-dich",group:"g062",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-backcom-forex.png"
  },{
    wpId:10486,locale:"vi",slug:"backcom-hfm-hoan-phi-hfm",group:"g095",ogImage:"https://backcom.io/wp-content/uploads/2026/03/backcom-hfm-la-gi-cach-nhan-backcom-hfm-chi-tiet.png"
  },{
    wpId:12423,locale:"vi",slug:"backcom-hfm-la-gi-giai-dap-backcom-hf-markets",group:"g060",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Backcom-HFM-La-Gi-Giai-Dap-Ngon-Nganh-Cac-Thac-Mac-Ve-Backcom-HFM.png"
  },{
    wpId:12479,locale:"vi",slug:"backcom-vantage-la-gi-giai-dap-ve-backcomvantage",group:"g063",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Backcom-Vantage-H1-1.png"
  },{
    wpId:12307,locale:"vi",slug:"backcom-xm-la-gi-cach-nhan-hoan-phi-giao-dich-xm-webp",group:"g064",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-xm-1.png"
  },{
    wpId:5858,locale:"vi",slug:"bao-cao-cap-nhat-thi-truong-tai-san-so-giua-thang-12",group:"g096",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Bao-cao-Cap-nhat-Thi-truong-Giua-thang-12-1024x576.png"
  },{
    wpId:10863,locale:"vi",slug:"bao-cao-holder-token-solana-quy-1-nam-2026",group:"g097",ogImage:"https://backcom.io/wp-content/uploads/2026/04/bao-cao-holder-token-solana-quy-01-nam-2026-1024x576.png"
  },{
    wpId:13857,locale:"vi",slug:"bid-ask-la-gi",group:"g059",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-24.png"
  },{
    wpId:8563,locale:"vi",slug:"binance-futures-ra-mat-hien-thi-phi-giao-dich",group:"g098",ogImage:"https://backcom.io/wp-content/uploads/2026/01/binance_features.png"
  },{
    wpId:5977,locale:"vi",slug:"boj-quyet-dinh-tang-lai-suat-len-0-75",group:"g099",ogImage:"https://backcom.io/wp-content/uploads/2025/12/BOJ_0.75.png"
  },{
    wpId:11052,locale:"vi",slug:"bybit-affiliate-ma-gioi-thieu-bybit",group:"g100",ogImage:"https://backcom.io/wp-content/uploads/2026/04/bybit_affiliate_thumbnail-1024x576.png"
  },{
    wpId:10776,locale:"vi",slug:"bybit-airdrop-nhan-thuong-20-khi-tao-tai-khoan-bybit",group:"g101",ogImage:"https://backcom.io/wp-content/uploads/2026/04/BYBIT-AIRDROP-NHAN-THUONG-NGAY-20-USDT.png"
  },{
    wpId:9487,locale:"vi",slug:"bybit-api-canh-cua-bi-mat-trieu-do-2026",group:"g102",ogImage:"https://backcom.io/wp-content/uploads/2026/03/bybit_api_v5-1024x576.png"
  },{
    wpId:8610,locale:"vi",slug:"cac-loai-tai-khoan-exness",group:"g103",ogImage:"https://backcom.io/wp-content/uploads/2026/01/cach-loai-tai-khoan-exness-nen-chon-tai-khoan-nao.png"
  },{
    wpId:14256,locale:"vi",slug:"cac-loai-tai-khoan-exness-so-sanh-chi-tiet",group:"g004",ogImage:"https://backcom.io/wp-content/uploads/2026/09/anh-1-2.png"
  },{
    wpId:14554,locale:"vi",slug:"cac-loai-tai-khoan-hfm-so-sanh-chi-tiet",group:"g013",ogImage:"https://backcom.io/wp-content/uploads/2026/09/cac-loai-tai-khoan-hfm-2026-so-sanh-chi-tiet.png"
  },{
    wpId:14617,locale:"vi",slug:"cac-loai-tai-khoan-ic-markets",group:"g040",ogImage:"https://backcom.io/wp-content/uploads/2026/09/cac-loai-tai-khoan-ic-markets-2026-so-sanh.png"
  },{
    wpId:14482,locale:"vi",slug:"cac-loai-tai-khoan-ultima-markets",group:"g081",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_Cac-Loai-Tai-Khoan-Ultima-Markets.png"
  },{
    wpId:14373,locale:"vi",slug:"cac-loai-tai-khoan-vantage",group:"g055",ogImage:"https://backcom.io/wp-content/uploads/2026/09/anh-1-4.png"
  },{
    wpId:8403,locale:"vi",slug:"cac-loai-tai-khoan-xm-nen-dung",group:"g104",ogImage:"https://backcom.io/wp-content/uploads/2026/01/cac-loai-tai-khoan-xm.png"
  },{
    wpId:13529,locale:"vi",slug:"cac-loai-tai-khoan-xm-so-sanh-chi-tiet",group:"g077",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-19.png"
  },{
    wpId:12227,locale:"vi",slug:"cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi",group:"g035",ogImage:"https://backcom.io/wp-content/uploads/2026/07/h1-chuyen-ib.png"
  },{
    wpId:12404,locale:"vi",slug:"cach-chuyen-ib-doi-tac-xm-de-nhan-hoan-phi",group:"g038",ogImage:"https://backcom.io/wp-content/uploads/2026/08/chuyen-IBdoi-tac-XM.png"
  },{
    wpId:14531,locale:"vi",slug:"cach-dang-ky-tai-khoan-hfm",group:"g030",ogImage:"https://backcom.io/wp-content/uploads/2026/09/cach-dang-ky-tai-khoan-hfm.png"
  },{
    wpId:14594,locale:"vi",slug:"cach-dang-ky-tai-khoan-ic-markets",group:"g031",ogImage:"https://backcom.io/wp-content/uploads/2026/09/cach-dang-ky-tai-khoan-ic-markets-2026-huong-dan-tung-buoc.png"
  },{
    wpId:11061,locale:"vi",slug:"cach-dang-nhap-exness-khi-bi-chan",group:"g105",ogImage:"https://backcom.io/wp-content/uploads/2026/04/cach-truy-cap-exness-khi-bi-chan.png"
  },{
    wpId:8115,locale:"vi",slug:"cach-dang-nhap-vao-tai-khoan-bybit",group:"g106",ogImage:"https://backcom.io/wp-content/uploads/2026/01/dang-nhap-bybit.png"
  },{
    wpId:25,locale:"vi",slug:"cach-lay-binance-uid-2025",group:"g107",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg"
  },{
    wpId:15002,locale:"vi",slug:"cach-mo-remote-desktop-connection-vao-vps",group:"g108",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_Cach-Mo-Remote-Desktop-Connection-Vao-VPS-Tren-Win-10-11.png"
  },{
    wpId:10958,locale:"vi",slug:"cach-nhan-backcom-vantage-khi-da-co-tai-khoan",group:"g109",ogImage:"https://backcom.io/wp-content/uploads/2026/04/cach-nhan-backcom-vantage-khi-da-co-tai-khoan.png"
  },{
    wpId:13994,locale:"vi",slug:"cach-tinh-margin-margin-la-gi",group:"g019",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_margin-la-gi_cach-tinh-margin.png"
  },{
    wpId:15535,locale:"vi",slug:"cach-vuot-challenge-quy",group:"g032",ogImage:"https://backcom.io/wp-content/uploads/2026/09/cach-vuot-challenge-quy-pass-phase-1-va-2.png"
  },{
    wpId:15145,locale:"vi",slug:"cai-mt5-tren-vps",group:"g110",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Anh-Thumbnail-1024x576.png"
  },{
    wpId:15275,locale:"vi",slug:"cau-hinh-vps-forex-ram-cpu-chay-ea",group:"g111",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Anh_Thumbnail.png"
  },{
    wpId:13732,locale:"vi",slug:"cfd-la-gi-giao-dich-cfd",group:"g065",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-21.png"
  },{
    wpId:5457,locale:"vi",slug:"chuyen-danh-tinh-bybit-kyc-ref-hoan-phi",group:"g112",ogImage:"https://backcom.io/wp-content/uploads/2025/12/huong-dan-chuyen-dinh-danh-tai-khoan-bybit.png"
  },{
    wpId:12615,locale:"vi",slug:"chuyen-ib-doi-tac-hfm-nhan-hoan-phi-giao-dich-hfm",group:"g036",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Anh_Thumbnail.png"
  },{
    wpId:12852,locale:"vi",slug:"chuyen-ib-doi-tac-vantage-nhan-hoan-phi-giao-dich",group:"g037",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-2-1.png"
  },{
    wpId:6129,locale:"vi",slug:"cong-cu-arkham-intel-backcomio",group:"g113",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Intel_arkm-1024x576.png"
  },{
    wpId:10746,locale:"vi",slug:"cong-thuc-tinh-loi-nhuan-forex-moi-nhat",group:"g114",ogImage:"https://backcom.io/wp-content/uploads/2026/04/tinh_loi_nhuan_forex-1024x576.png"
  },{
    wpId:10836,locale:"vi",slug:"copy-trading-hfm-sao-chep-giao-dich-hfm",group:"g115",ogImage:"https://backcom.io/wp-content/uploads/2026/04/copy-trading-hfm-sao-chep-giao-dich-hfm-1024x576.png"
  },{
    wpId:13126,locale:"vi",slug:"cpi-la-gi",group:"g066",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-7.png"
  },{
    wpId:13163,locale:"vi",slug:"cpi-my-la-gi",group:"g075",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-8.png"
  },{
    wpId:13015,locale:"vi",slug:"dang-nhap-xm-vao-mt4-mt5-chi-tiet-cho-nguoi-moi",group:"g029",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-4.png"
  },{
    wpId:13429,locale:"vi",slug:"danh-gia-san-exness",group:"g007",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-18.png"
  },{
    wpId:14205,locale:"vi",slug:"danh-gia-san-ic-markets-lua-dao-hay-uy-tin",group:"g042",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_San-IC-Markets-Co-Uy-Tin-Khong.png"
  },{
    wpId:9340,locale:"vi",slug:"danh-gia-san-vantage-2026-san-vantage-co-uy-tin-khong",group:"g116",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Vantage_Bg-scaled.webp"
  },{
    wpId:12902,locale:"vi",slug:"dau-hieu-nhan-biet-san-forex-lua-dao-cach-phong-tranh",group:"g050",ogImage:"https://backcom.io/wp-content/uploads/2026/08/12-Dau-Hieu-Nhan-Biet-San-Forex-Lua-Dao-Cach-Phong-Tranh.png"
  },{
    wpId:13469,locale:"vi",slug:"doi-mat-khau-giao-dich-vantage",group:"g002",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_Cach-Doi-Mat-Khau-Giao-Dich-Tren-Vantage-Trong-5-Buoc.png"
  },{
    wpId:7904,locale:"vi",slug:"don-bay-futures-la-gi-vi-sao-nhieu-trader-chay-tai-khoan",group:"g117",ogImage:"https://backcom.io/wp-content/uploads/2026/01/don-bay-futures-backcom-1024x576.png"
  },{
    wpId:14417,locale:"vi",slug:"exness-bi-chan-truy-cap-dns-chrome",group:"g005",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_Exness-bi-chan.png"
  },{
    wpId:13431,locale:"vi",slug:"fed-la-gi-lai-suat-fed-vang-usd",group:"g074",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Fed-La-Gi-Vi-Sao-Quyet-Dinh-Lai-Suat-Fed-Anh-Huong-Den-Vang-Va-USD.png"
  },{
    wpId:13094,locale:"vi",slug:"fomc-la-gi-lich-hop-fomc-2026",group:"g067",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_FOMC-La-Gi.png"
  },{
    wpId:15641,locale:"vi",slug:"ftmo-la-gi-review-quy-ftmo",group:"g118",ogImage:"https://backcom.io/wp-content/uploads/2026/09/FTMO-La-Gi-Review-Quy-FTMO-2026-Rule-Phi-va-Payout.png"
  },{
    wpId:15730,locale:"vi",slug:"ftmo-vs-fundednext-nen-chon-quy-nao",group:"g119",ogImage:"https://backcom.io/wp-content/uploads/2026/09/FTMO-vs-FundedNext-2026-So-Sanh-Chi-Tiet-Nen-Chon-Quy-Nao-1.png"
  },{
    wpId:15586,locale:"vi",slug:"fundednext-review",group:"g012",ogImage:"https://backcom.io/wp-content/uploads/2026/09/fundednext-review-2026-co-uy-tin-khong.png"
  },{
    wpId:6571,locale:"vi",slug:"futures-hay-spot-cho-nguoi-dung-moi",group:"g120",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Futures_Spot-1024x576.png"
  },{
    wpId:13578,locale:"vi",slug:"gdp-la-gi-gdp-my-anh-huong-thi-truong",group:"g070",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_GDP-la-gi.png"
  },{
    wpId:8774,locale:"vi",slug:"giam-phi-binance-bang-bnb-moi-nhat-nam-2026",group:"g121",ogImage:"https://backcom.io/wp-content/uploads/2026/02/giam-phi-binance.png"
  },{
    wpId:13756,locale:"vi",slug:"gio-giao-dich-forex-theo-gio-viet-nam",group:"g010",ogImage:"https://backcom.io/anh/blog/2026/11/Thumbnail_Gio-Giao-Dich-Forex-Theo-Gio-Viet-Nam-Cap-Nhat-Moi-Nhat-v2.png"
  },{
    wpId:15450,locale:"vi",slug:"hfm-bi-chan-truy-cap-dns-chrome",group:"g014",ogImage:"https://backcom.io/wp-content/uploads/2026/09/hfm-bi-chan-cach-truy-cap-dns-1111-chrome.png"
  },{
    wpId:14157,locale:"vi",slug:"hfm-co-uy-tin-khong",group:"g016",ogImage:"https://backcom.io/wp-content/uploads/2026/09/anh-1.png"
  },{
    wpId:10818,locale:"vi",slug:"hfm-loyalty-backcom-hfm-hoan-phi-giao-dich",group:"g122",ogImage:"https://backcom.io/wp-content/uploads/2026/04/thumbnail-hfm-loyalty-1024x576.png"
  },{
    wpId:12722,locale:"vi",slug:"hoan-phi-exness-muc-hoan-cach-tinh-va-thoi-gian-nhan",group:"g006",ogImage:"https://backcom.io/wp-content/uploads/2026/07/hoan-phi-exness.png"
  },{
    wpId:12829,locale:"vi",slug:"hoan-phi-hfm-cach-tinh-chuan-xac-nhat",group:"g015",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Hoan-Phi-HFM-Muc-Hoan-Cach-Tinh-Va-Thoi-Gian-Nhan-Chuan-Xac-Nhat.png"
  },{
    wpId:12872,locale:"vi",slug:"hoan-phi-vantage-muc-hoan-cach-tinh-va-thoi-gian-nhan",group:"g057",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-2.png"
  },{
    wpId:12378,locale:"vi",slug:"hoan-phi-xm-muc-hoan-cach-tinh-thoi-gian-nhan-webp",group:"g079",ogImage:"https://backcom.io/wp-content/uploads/2026/08/hoan-phi-XM.png"
  },{
    wpId:5718,locale:"vi",slug:"huong-dan-chuyen-danh-tinh-bingx",group:"g123",ogImage:"https://backcom.io/wp-content/uploads/2025/12/huong-dan-chuyen-danh-tinh-bingx.png"
  },{
    wpId:8079,locale:"vi",slug:"huong-dan-chuyen-doi-tac-exness",group:"g124",ogImage:"https://backcom.io/wp-content/uploads/2026/01/Huong-Dan-Chuyen-Doi-Tac-Exness-3.png"
  },{
    wpId:7617,locale:"vi",slug:"huong-dan-chuyen-doi-tac-xm",group:"g125",ogImage:"https://backcom.io/wp-content/uploads/2025/12/huong-dan-chuyen-doi-tac-xm-thumbnail.png"
  },{
    wpId:12929,locale:"vi",slug:"huong-dan-dang-nhap-exness-vao-mt4-mt5",group:"g026",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-3.png"
  },{
    wpId:13076,locale:"vi",slug:"huong-dan-dang-nhap-hfm-vao-mt4-mt5-chi-tiet",group:"g027",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-6.png"
  },{
    wpId:13061,locale:"vi",slug:"huong-dan-dang-nhap-vantage-vao-mt4-mt5",group:"g028",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-5.png"
  },{
    wpId:8268,locale:"vi",slug:"huong-dan-demo-bybit-cho-nguoi-dung-moi",group:"g126",ogImage:"https://backcom.io/wp-content/uploads/2026/01/bybit_demo.png"
  },{
    wpId:10405,locale:"vi",slug:"huong-dan-giao-dich-tren-vantage",group:"g127",ogImage:"https://backcom.io/wp-content/uploads/2026/03/huong-dan-giao-dich-an-toan-tren-vantage.png"
  },{
    wpId:8371,locale:"vi",slug:"huong-dan-kich-hoat-passkey-bingx",group:"g128",ogImage:"https://backcom.io/wp-content/uploads/2026/01/Kich_hoat_Passkey_BingX.png"
  },{
    wpId:8037,locale:"vi",slug:"huong-dan-kiem-tra-ma-gioi-thieu-bingx",group:"g129",ogImage:"https://backcom.io/wp-content/uploads/2026/02/huong-dan-kiem-tra-ma-gioi-thieu-bingx-5.png"
  },{
    wpId:8953,locale:"vi",slug:"huong-dan-kiem-tra-tien-hoan-phi-bingx",group:"g130",ogImage:"https://backcom.io/wp-content/uploads/2026/02/huong-dan-kiem-tra-hoan-phi-tren-san-bingx.png"
  },{
    wpId:72,locale:"vi",slug:"huong-dan-lay-bingx-uid",group:"g131",ogImage:"https://backcom.io/wp-content/uploads/2025/05/huong-dan-lay-uid-bingx.png"
  },{
    wpId:5825,locale:"vi",slug:"huong-dan-lien-ket-uid-voi-backcom-bot",group:"g132",ogImage:"https://backcom.io/wp-content/uploads/2025/12/M2-Real-M2-Money-Stock-1.png"
  },{
    wpId:8157,locale:"vi",slug:"huong-dan-nhan-hoan-phi-san-lbank",group:"g133",ogImage:"https://backcom.io/wp-content/uploads/2026/01/hoan-phi-giao-dich-san-lbank.png"
  },{
    wpId:1636,locale:"vi",slug:"huong-dan-nhap-ma-moi-okx",group:"g134",ogImage:"https://backcom.io/wp-content/uploads/2025/10/Nhap-ma-moi-OKX-16x9-1-1024x576.png"
  },{
    wpId:8459,locale:"vi",slug:"huong-dan-tao-tai-khoan-xm",group:"g135",ogImage:"https://backcom.io/wp-content/uploads/2026/01/huong-dan-tao-tai-khoan-xm-nhan-back-com-90.png"
  },{
    wpId:13185,locale:"vi",slug:"huong-dan-trade-tin-cpi",group:"g033",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-10.png"
  },{
    wpId:13223,locale:"vi",slug:"huong-dan-trade-tin-ppi-forex-chi-tiet-cho-nguoi-moi",group:"g034",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-12.png"
  },{
    wpId:6148,locale:"vi",slug:"hypurrscan-hyperliquid-backcomio",group:"g136",ogImage:"https://backcom.io/wp-content/uploads/2025/12/hypurrscan-1024x576.png"
  },{
    wpId:15513,locale:"vi",slug:"ic-markets-bi-chan-truy-cap-dns-chrome",group:"g041",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ic-markets-bi-chan-cach-truy-cap-dns-1111-chrome.png"
  },{
    wpId:6271,locale:"vi",slug:"justin-sun-he-sinh-thai-tron",group:"g137",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Sunset-1024x576.png"
  },{
    wpId:12078,locale:"vi",slug:"khong-tim-thay-server-exness-mt5",group:"g138",ogImage:"https://backcom.io/wp-content/uploads/2026/07/loi-khong-tim-thay-server-exness-mt5-1024x576.png"
  },{
    wpId:5993,locale:"vi",slug:"lam-phat-tai-my-ha-nhiet-ro-ret",group:"g139",ogImage:"https://backcom.io/wp-content/uploads/2025/12/USA_CPI-1024x576.png"
  },{
    wpId:5971,locale:"vi",slug:"lbank-bonus-futures-2258-usdt-khong-kyc-2",group:"g140",ogImage:"https://backcom.io/wp-content/uploads/2025/12/lbank-su-kien.png"
  },{
    wpId:9256,locale:"vi",slug:"mnt-bybit-cach-dung-mnt-de-giam-phi-bybit-2026",group:"g141",ogImage:"https://backcom.io/wp-content/uploads/2026/03/MNT_Bybit-scaled.webp"
  },{
    wpId:13276,locale:"vi",slug:"nonfarm-la-gi-cach-doc-bang-luong-phi-nong-nghiep-my",group:"g071",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-13.png"
  },{
    wpId:8764,locale:"vi",slug:"okx-extension-tien-loi-hay-rui-ro-2026",group:"g142",ogImage:"https://backcom.io/wp-content/uploads/2026/01/okx-extension-1.png"
  },{
    wpId:9361,locale:"vi",slug:"orbit-okx-tim-hieu-mang-xa-hoi-orbit-moi-ra-mat",group:"g143",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Mang_Xa_Hoi_Orbit-scaled.webp"
  },{
    wpId:15714,locale:"vi",slug:"payout-quy-cach-rut-tien-ty-le-chia",group:"g144",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Payout-Quy-Cach-Rut-Tien-Ty-Le-Chia-Thue-Cho-Trader-Viet.png"
  },{
    wpId:13530,locale:"vi",slug:"pce-la-gi-fed-uu-tien-pce-hon-cpi",group:"g072",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_PCE-la-gi.png"
  },{
    wpId:8653,locale:"vi",slug:"phi-giao-dich-binance-cao-hay-thap-hoan-phi-100",group:"g145",ogImage:"https://backcom.io/wp-content/uploads/2026/01/binance-cao-hay-thap.png"
  },{
    wpId:6656,locale:"vi",slug:"phi-giao-dich-binance-cap-nhat-moi-nhat-2026",group:"g146",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Binance-1024x576.png"
  },{
    wpId:6684,locale:"vi",slug:"phi-giao-dich-bingx-cap-nhat-moi-nhat-2026",group:"g147",ogImage:"https://backcom.io/wp-content/uploads/2025/12/BingX-1024x576.png"
  },{
    wpId:7112,locale:"vi",slug:"phi-giao-dich-bitget-cap-nhat-moi-nhat-2026",group:"g148",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Bitget-1024x576.png"
  },{
    wpId:6635,locale:"vi",slug:"phi-giao-dich-bybit-cap-nhat-moi-nhat-2026",group:"g149",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Bybit-1024x576.png"
  },{
    wpId:13355,locale:"vi",slug:"phi-giao-dich-exness",group:"g008",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-16.png"
  },{
    wpId:14124,locale:"vi",slug:"phi-giao-dich-hfm",group:"g017",ogImage:"https://backcom.io/wp-content/uploads/2026/09/hfm-trading-fees.png"
  },{
    wpId:14185,locale:"vi",slug:"phi-giao-dich-ic-markets",group:"g043",ogImage:"https://backcom.io/wp-content/uploads/2026/09/phi-giao-dich-ic-markets.png"
  },{
    wpId:7352,locale:"vi",slug:"phi-giao-dich-kucoin-cap-nhat-moi-nhat-2026",group:"g150",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Kucoin-1024x576.png"
  },{
    wpId:6713,locale:"vi",slug:"phi-giao-dich-mexc-cap-nhat-moi-nhat-2026",group:"g151",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Mexc-1024x576.png"
  },{
    wpId:6648,locale:"vi",slug:"phi-giao-dich-okx-cap-nhat-moi-nhat-2026",group:"g152",ogImage:"https://backcom.io/wp-content/uploads/2025/12/OKX-1024x576.png"
  },{
    wpId:8027,locale:"vi",slug:"phi-giao-dich-okx-truoc-khi-dung-backcom",group:"g153",ogImage:"https://backcom.io/wp-content/uploads/2026/01/backcom-okx.png"
  },{
    wpId:14289,locale:"vi",slug:"phi-giao-dich-ultima-markets",group:"g054",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_Phi-Giao-Dich-Ultima-Markets-2026.png"
  },{
    wpId:13876,locale:"vi",slug:"phi-giao-dich-vantage",group:"g058",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-26.png"
  },{
    wpId:9287,locale:"vi",slug:"phi-giao-dich-xm-2026-backcom-xm",group:"g154",ogImage:"https://backcom.io/wp-content/uploads/2026/03/XM_BG-1-scaled.webp"
  },{
    wpId:14301,locale:"vi",slug:"phi-giao-dich-xm-chi-tiet",group:"g080",ogImage:"https://backcom.io/wp-content/uploads/2026/09/phi-giao-dich-xm.png"
  },{
    wpId:13198,locale:"vi",slug:"ppi-la-gi-chi-so-ppi-anh-huong-thi-truong-nhu-the-nao",group:"g076",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-11.png"
  },{
    wpId:15596,locale:"vi",slug:"quan-ly-rui-ro-trade-quy",group:"g047",ogImage:"https://backcom.io/wp-content/uploads/2026/09/quan-ly-rui-ro-trade-quy-song-sot-qua-drawdown.png"
  },{
    wpId:13855,locale:"vi",slug:"quan-ly-von-forex-va-cach-tinh-lot",group:"g009",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail.png"
  },{
    wpId:15518,locale:"vi",slug:"quy-cap-von-uy-tin",group:"g049",ogImage:"https://backcom.io/wp-content/uploads/2026/09/quy-cap-von-uy-tin-2026-trader-viet.png"
  },{
    wpId:15773,locale:"vi",slug:"quy-futures-vs-quy-forex-topstep",group:"g155",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Quy-Futures-vs-Quy-Forex-Topstep-La-Gi-Chon-Huong-Nao.png"
  },{
    wpId:12212,locale:"vi",slug:"rebate-forex-la-gi-cach-tinh-so-tien-hoan-theo-lot",group:"g068",ogImage:"https://backcom.io/wp-content/uploads/2026/07/Rebate-Forex-La-Gi-Cach-Tinh-So-Tien-Hoan-Theo-Lot-Chuan-Xac-Nhat-1-1024x576.png"
  },{
    wpId:15731,locale:"vi",slug:"review-quy-fundingpips-phi-re",group:"g156",ogImage:"https://backcom.io/wp-content/uploads/2026/09/FundingPips-Review-2026-Quy-Phi-Re-Co-Dang-Thu-Khong-1.png"
  },{
    wpId:13665,locale:"vi",slug:"san-forex-spread-thap-chi-phi-giao-dich",group:"g052",ogImage:"https://backcom.io/wp-content/uploads/2026/07/Top-06-San-Forex-Spread-Thap-Va-Cach-Toi-Uu-Chi-Phi-Giao-Dich.png"
  },{
    wpId:14031,locale:"vi",slug:"san-forex-uy-tin-tieu-chi-lua-chon",group:"g048",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_San-Forex-Uy-Tin-7-Tieu-Chi-Lua-Chon-Cho-Trader-Viet-Nam.png"
  },{
    wpId:10805,locale:"vi",slug:"san-hfm-co-uy-tin-khong-su-that-100",group:"g157",ogImage:"https://backcom.io/wp-content/uploads/2026/04/HF_Markets-1-1024x576.png"
  },{
    wpId:14078,locale:"vi",slug:"scalping-la-gi-giao-dich-luot-song",group:"g073",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Thumbnail_Scalping-La-Gi-Top-3-Chien-Luoc-Luot-Song-Va-Cach-Giam-Chi-Phi.png"
  },{
    wpId:8731,locale:"vi",slug:"so-sanh-binance-futures-vs-okx-futures-nam-2026",group:"g158",ogImage:"https://backcom.io/wp-content/uploads/2026/01/futures-2026.png"
  },{
    wpId:10853,locale:"vi",slug:"so-sanh-cac-loai-tai-khoan-hfm-moi-nhat",group:"g159",ogImage:"https://backcom.io/wp-content/uploads/2026/04/so-sanh-cac-loai-tai-khoan-hfm-lua-chon-nao-tot-nhat-2026-1024x576.png"
  },{
    wpId:13701,locale:"vi",slug:"so-sanh-exness-voi-cac-san-cung-phan-khuc",group:"g003",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-20.png"
  },{
    wpId:8559,locale:"vi",slug:"so-sanh-san-exness-va-xm",group:"g160",ogImage:"https://backcom.io/wp-content/uploads/2026/01/so-sanh-san-exness-va-xm.png"
  },{
    wpId:13783,locale:"vi",slug:"spread-la-gi-trong-forex",group:"g069",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-22.png"
  },{
    wpId:12909,locale:"vi",slug:"su-khac-nhau-giua-mt4-va-mt5",group:"g046",ogImage:"https://backcom.io/wp-content/uploads/2026/08/Su-Khac-Nhau-Giua-MT4-Va-MT5-Trader-Nen-Chon-Nen-Tang-Nao.png"
  },{
    wpId:9016,locale:"vi",slug:"su-kien-airdrop-binance-spot-niem-yet-zama",group:"g161",ogImage:"https://backcom.io/wp-content/uploads/2026/02/Binance-ZAMA.png"
  },{
    wpId:9316,locale:"vi",slug:"su-kien-bybit-moi-ban-be-nhan-bonus-bybit",group:"g162",ogImage:"https://backcom.io/wp-content/uploads/2026/03/Bybit_Events-scaled.webp"
  },{
    wpId:8123,locale:"vi",slug:"tai-khoan-giao-dich-hop-nhat-bybit-la-gi",group:"g163",ogImage:"https://backcom.io/wp-content/uploads/2026/01/Bybit_UTA.png"
  },{
    wpId:6345,locale:"vi",slug:"the-white-whale-nhan-dinh-link-la-memecoin",group:"g164",ogImage:"https://backcom.io/wp-content/uploads/2025/12/the-white-whale-1024x576.png"
  },{
    wpId:15639,locale:"vi",slug:"the5ers-review",group:"g051",ogImage:"https://backcom.io/wp-content/uploads/2026/09/the5ers-review-quy-cap-von-instant-funding-2026.png"
  },{
    wpId:7908,locale:"vi",slug:"thuat-ngu-crypto-tien-dien-tu-trong-nam-2026",group:"g165",ogImage:"https://backcom.io/wp-content/uploads/2026/01/thuat-ngu-crypto.png"
  },{
    wpId:7099,locale:"vi",slug:"tim-hieu-crypto-la-gi-nam-2026",group:"g166",ogImage:"https://backcom.io/wp-content/uploads/2025/12/Crypto-1024x576.png"
  },{
    wpId:13318,locale:"vi",slug:"tin-nonfarm-anh-huong-vang-forex-bitcoin",group:"g018",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-14.png"
  },{
    wpId:15593,locale:"vi",slug:"trade-quy-la-gi-prop-trading",group:"g167",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Trade-Quy-La-Gi-Toan-Tap-Prop-Trading-Cho-Trader-Viet-2026.png"
  },{
    wpId:9423,locale:"vi",slug:"trai-nghiem-bingx-tradfi",group:"g168",ogImage:"https://backcom.io/wp-content/uploads/2026/03/BingX_TradFi_BG-1024x576.png"
  },{
    wpId:15494,locale:"vi",slug:"ultima-bi-chan-truy-cap-dns-chrome",group:"g053",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ultima-bi-chan-cach-truy-cap-dns-1111-chrome.png"
  },{
    wpId:14437,locale:"vi",slug:"ultima-markets-co-uy-tin-khong",group:"g082",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_UltimaMarkets-Co-Uy-Tin-Khong.png"
  },{
    wpId:9193,locale:"vi",slug:"usoil-la-gi-usoilusdt-mexc-2026",group:"g169",ogImage:"https://backcom.io/wp-content/uploads/2026/03/USOIL_PERP_MEXC.webp"
  },{
    wpId:15393,locale:"vi",slug:"vantage-bi-chan-truy-cap-dns-chrome",group:"g056",ogImage:"https://backcom.io/wp-content/uploads/2026/09/vantage-bi-chan-cach-truy-cap-dns-1111-chrome.png"
  },{
    wpId:14046,locale:"vi",slug:"vantage-co-uy-tin-khong",group:"g044",ogImage:"https://backcom.io/wp-content/uploads/2026/08/anh-1-27.png"
  },{
    wpId:15847,locale:"vi",slug:"vao-cac-san-bang-1-1-1-1",group:"g001",ogImage:"https://backcom.io/wp-content/uploads/2026/10/vao-cac-san-bang-1-1-1-1-khi-bi-chan.png"
  },{
    wpId:8578,locale:"vi",slug:"vay-binance-2026-xoay-von-thong-minh",group:"g170",ogImage:"https://backcom.io/wp-content/uploads/2026/01/binance-loan.png"
  },{
    wpId:14838,locale:"vi",slug:"vps-forex-la-gi-cach-dung-vps-mt5",group:"g171",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Thumbnail_VPS-Forex-La-Gi-Cach-Dung-VPS-Chay-EA-Tren-MT4-MT5-247.png"
  },{
    wpId:15166,locale:"vi",slug:"vps-forex-mien-phi-dieu-kien-dang-ky",group:"g011",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Anh-Thumbnail-1.png"
  },{
    wpId:15260,locale:"vi",slug:"vps-forex-tot-nhat-cho-mt4-mt5-ea",group:"g172",ogImage:"https://backcom.io/wp-content/uploads/2026/09/Anh-Thumbnail-2.png"
  },{
    wpId:15189,locale:"vi",slug:"xm-bi-chan-truy-cap-dns-chrome",group:"g078",ogImage:"https://backcom.io/wp-content/uploads/2026/09/xm-bi-chan-cach-truy-cap-dns-1111-chrome.png"
  },{
    wpId:10719,locale:"vi",slug:"xm-bonus-100-moi-nhat",group:"g173",ogImage:"https://backcom.io/wp-content/uploads/2026/04/xm_bonus_100-1024x576.png"
  },{
    wpId:14355,locale:"vi",slug:"xm-co-uy-tin-khong",group:"g045",ogImage:"https://backcom.io/wp-content/uploads/2026/09/xm-co-uy-tin-khong.png"
  },{
    wpId:16155,locale:"en",slug:"access-broker-sites-with-1-1-1-1-app",group:"g001",ogImage:"https://backcom.io/wp-content/uploads/2026/10/access-broker-sites-with-1-1-1-1-app.png"
  },{
    wpId:13600,locale:"en",slug:"change-vantage-trading-password",group:"g002",ogImage:"https://backcom.io/wp-content/uploads/2026/08/change-vantage-trading-password-in-5-steps.png"
  },{
    wpId:13733,locale:"en",slug:"compare-exness-with-other-brokers",group:"g003",ogImage:"https://backcom.io/wp-content/uploads/2026/08/compare-exness-with-brokers-same-segment.png"
  },{
    wpId:14307,locale:"en",slug:"exness-account-types",group:"g004",ogImage:"https://backcom.io/wp-content/uploads/2026/09/exness-account-types.png"
  },{
    wpId:14662,locale:"en",slug:"exness-blocked-access-dns-1-1-1-1-chrome",group:"g005",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-exness-blocked-dns-1111-thumbnail.png"
  },{
    wpId:12639,locale:"en",slug:"exness-rebate-rates-calculation-payout-time",group:"g006",ogImage:"https://backcom.io/wp-content/uploads/2026/08/exness-rebates-rate-calculation-payout.png"
  },{
    wpId:13516,locale:"en",slug:"exness-review",group:"g007",ogImage:"https://backcom.io/wp-content/uploads/2026/08/exness-broker-review.png"
  },{
    wpId:13386,locale:"en",slug:"exness-trading-fees",group:"g008",ogImage:"https://backcom.io/wp-content/uploads/2026/08/exness-trading-fees-by-account-type.png"
  },{
    wpId:13913,locale:"en",slug:"forex-money-management-1-percent-rule-lot-size",group:"g009",ogImage:"https://backcom.io/wp-content/uploads/2026/08/forex-money-management-1-percent-rule-thumbnail.png"
  },{
    wpId:13965,locale:"en",slug:"forex-trading-hours-utc",group:"g010",ogImage:"https://backcom.io/anh/blog/2026/11/forex-trading-hours-utc-thumbnail-v2.png"
  },{
    wpId:15219,locale:"en",slug:"free-forex-vps-requirements-how-to-get",group:"g011",ogImage:"https://backcom.io/wp-content/uploads/2026/09/free-forex-vps-requirements-thumbnail.png"
  },{
    wpId:16055,locale:"en",slug:"fundednext-review",group:"g012",ogImage:"https://backcom.io/wp-content/uploads/2026/10/fundednext-review-2026.png"
  },{
    wpId:14618,locale:"en",slug:"hfm-account-types",group:"g013",ogImage:"https://backcom.io/wp-content/uploads/2026/09/hfm-account-types.png"
  },{
    wpId:15849,locale:"en",slug:"hfm-blocked-access-dns-1-1-1-1-chrome",group:"g014",ogImage:"https://backcom.io/wp-content/uploads/2026/10/hfm-blocked-access-dns-1-1-1-1-chrome.png"
  },{
    wpId:12790,locale:"en",slug:"hfm-rebate-rates-calculation-payout-time",group:"g015",ogImage:"https://backcom.io/wp-content/uploads/2026/08/hfm-rebates-rates-calculation-payout-timing.png"
  },{
    wpId:14176,locale:"en",slug:"hfm-review",group:"g016",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-hfm-reputable.png"
  },{
    wpId:14145,locale:"en",slug:"hfm-trading-fees",group:"g017",ogImage:"https://backcom.io/wp-content/uploads/2026/09/hfm-trading-fees.png"
  },{
    wpId:13331,locale:"en",slug:"how-nonfarm-news-affects-gold-forex-bitcoin",group:"g018",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-nonfarm-news-affects-gold-forex-bitcoin.png"
  },{
    wpId:14010,locale:"en",slug:"how-to-calculate-margin-forex-xauusd",group:"g019",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-margin-how-to-calculate-margin-thumbnail.png"
  },{
    wpId:1973,locale:"en",slug:"how-to-create-a-backcom-io-account-to-start-earning-crypto-cashback",group:"g020",ogImage:"https://backcom.io/wp-content/uploads/2025/07/how-to-create-a-backcomio-account-1.png"
  },{
    wpId:80,locale:"en",slug:"how-to-find-your-hashkey-uid-setup-guide-for-cashback-integration",group:"g021",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg"
  },{
    wpId:58,locale:"en",slug:"how-to-get-your-bybit-uid-quick-guide-for-backcom-users",group:"g022",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg"
  },{
    wpId:76,locale:"en",slug:"how-to-get-your-kucoin-uid-quick-guide-for-backcom-users",group:"g023",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg"
  },{
    wpId:64,locale:"en",slug:"how-to-get-your-okx-uid",group:"g024",ogImage:"https://backcom.io/wp-content/uploads/2026/08/backcom-og-default.jpg"
  },{
    wpId:2169,locale:"en",slug:"how-to-join-binance-old-user-recall-program-get-up-to-40-cashback",group:"g025",ogImage:"https://backcom.io/wp-content/uploads/2025/07/how-to-join-binance-recall-program-1.png"
  },{
    wpId:12998,locale:"en",slug:"how-to-log-in-to-exness-mt4-mt5",group:"g026",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-log-in-to-exness-mt4-mt5.png"
  },{
    wpId:13107,locale:"en",slug:"how-to-log-in-to-hfm-mt4-mt5",group:"g027",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-log-in-to-hfm-mt4-mt5.png"
  },{
    wpId:13079,locale:"en",slug:"how-to-log-in-to-vantage-mt4-mt5",group:"g028",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-log-in-to-vantage-mt4-mt5.png"
  },{
    wpId:13045,locale:"en",slug:"how-to-log-in-to-xm-mt4-mt5",group:"g029",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-log-in-to-xm-mt4-mt5.png"
  },{
    wpId:14575,locale:"en",slug:"how-to-open-an-hfm-account",group:"g030",ogImage:"https://backcom.io/wp-content/uploads/2026/09/how-to-open-an-hfm-account.png"
  },{
    wpId:15374,locale:"en",slug:"how-to-open-an-ic-markets-account",group:"g031",ogImage:"https://backcom.io/wp-content/uploads/2026/09/how-to-open-an-ic-markets-account.png"
  },{
    wpId:16054,locale:"en",slug:"how-to-pass-a-prop-firm-challenge",group:"g032",ogImage:"https://backcom.io/wp-content/uploads/2026/10/how-to-pass-a-prop-firm-challenge.png"
  },{
    wpId:13199,locale:"en",slug:"how-to-trade-cpi-news",group:"g033",ogImage:"https://backcom.io/wp-content/uploads/2026/08/guide-to-trading-cpi-news-for-beginners.png"
  },{
    wpId:13252,locale:"en",slug:"how-to-trade-ppi-news-forex",group:"g034",ogImage:"https://backcom.io/wp-content/uploads/2026/08/guide-to-trading-ppi-forex-for-beginners.png"
  },{
    wpId:12643,locale:"en",slug:"how-to-transfer-exness-ib-partner-for-rebates",group:"g035",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-transfer-exness-ib-partner.png"
  },{
    wpId:12648,locale:"en",slug:"how-to-transfer-hfm-ib-partner-for-rebates",group:"g036",ogImage:"https://backcom.io/wp-content/uploads/2026/08/switch-hfm-ib-partner-get-trading-fee-rebates.png"
  },{
    wpId:12871,locale:"en",slug:"how-to-transfer-vantage-ib-partner-for-rebates",group:"g037",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-change-vantage-ib-partner.png"
  },{
    wpId:12769,locale:"en",slug:"how-to-transfer-xm-ib-partner-for-rebates",group:"g038",ogImage:"https://backcom.io/wp-content/uploads/2026/08/how-to-switch-xm-ib-partner.png"
  },{
    wpId:1521,locale:"en",slug:"how-to-transfer-your-identity-kyc-to-another-bybit-account-step-by-step-guide",group:"g039",ogImage:"https://backcom.io/wp-content/uploads/2025/07/how-to-transfer-your-identity-kyc-to-another-bybit-account-1.png"
  },{
    wpId:15434,locale:"en",slug:"ic-markets-account-types",group:"g040",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ic-markets-account-types.png"
  },{
    wpId:15852,locale:"en",slug:"ic-markets-blocked-access-dns-1-1-1-1-chrome",group:"g041",ogImage:"https://backcom.io/wp-content/uploads/2026/10/ic-markets-blocked-access-dns-1-1-1-1-chrome.png"
  },{
    wpId:14649,locale:"en",slug:"ic-markets-review-regulation-fees",group:"g042",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-ic-markets-reliable-review-thumbnail.png"
  },{
    wpId:14244,locale:"en",slug:"ic-markets-trading-fees",group:"g043",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ic-markets-trading-fees.png"
  },{
    wpId:14108,locale:"en",slug:"is-vantage-legit",group:"g044",ogImage:"https://backcom.io/wp-content/uploads/2026/08/is-vantage-legit.png"
  },{
    wpId:14526,locale:"en",slug:"is-xm-legit",group:"g045",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-xm-legit.png"
  },{
    wpId:13545,locale:"en",slug:"mt4-vs-mt5-differences",group:"g046",ogImage:"https://backcom.io/wp-content/uploads/2026/08/difference-between-mt4-and-mt5-which-platform-to-choose.png"
  },{
    wpId:16056,locale:"en",slug:"prop-firm-risk-management",group:"g047",ogImage:"https://backcom.io/wp-content/uploads/2026/10/prop-firm-risk-management-surviving-drawdown.png"
  },{
    wpId:14065,locale:"en",slug:"reputable-forex-broker-7-criteria",group:"g048",ogImage:"https://backcom.io/wp-content/uploads/2026/08/reputable-forex-broker-7-criteria-thumbnail.png"
  },{
    wpId:16053,locale:"en",slug:"reputable-prop-firms",group:"g049",ogImage:"https://backcom.io/wp-content/uploads/2026/10/reputable-prop-firms-2026.png"
  },{
    wpId:13559,locale:"en",slug:"signs-of-forex-broker-scam-how-to-avoid",group:"g050",ogImage:"https://backcom.io/wp-content/uploads/2026/08/12-signs-of-forex-scam-brokers-how-to-avoid.png"
  },{
    wpId:16057,locale:"en",slug:"the5ers-review",group:"g051",ogImage:"https://backcom.io/wp-content/uploads/2026/10/the5ers-review-2026-instant-funding.png"
  },{
    wpId:13802,locale:"en",slug:"top-low-spread-forex-brokers-optimize-trading-costs",group:"g052",ogImage:"https://backcom.io/wp-content/uploads/2026/08/top-6-low-spread-forex-brokers-thumbnail.png"
  },{
    wpId:15851,locale:"en",slug:"ultima-markets-blocked-access-dns-1-1-1-1-chrome",group:"g053",ogImage:"https://backcom.io/wp-content/uploads/2026/10/ultima-markets-blocked-access-dns-1-1-1-1-chrome.png"
  },{
    wpId:14653,locale:"en",slug:"ultima-markets-fees-spread-commission-swap",group:"g054",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ultima-markets-trading-fees-thumbnail.png"
  },{
    wpId:14467,locale:"en",slug:"vantage-account-types",group:"g055",ogImage:"https://backcom.io/wp-content/uploads/2026/09/vantage-account-types.png"
  },{
    wpId:15848,locale:"en",slug:"vantage-blocked-access-dns-1-1-1-1-chrome",group:"g056",ogImage:"https://backcom.io/wp-content/uploads/2026/10/vantage-blocked-access-dns-1-1-1-1-chrome.png"
  },{
    wpId:12913,locale:"en",slug:"vantage-rebate-rates-calculation-payout-time",group:"g057",ogImage:"https://backcom.io/wp-content/uploads/2026/08/vantage-rebate-rates-calculation-payout.png"
  },{
    wpId:13949,locale:"en",slug:"vantage-trading-fees",group:"g058",ogImage:"https://backcom.io/wp-content/uploads/2026/08/vantage-trading-fees.png"
  },{
    wpId:13878,locale:"en",slug:"what-are-bid-and-ask",group:"g059",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-are-bid-and-ask.png"
  },{
    wpId:12456,locale:"en",slug:"what-are-hfm-rebates",group:"g060",ogImage:"https://backcom.io/wp-content/uploads/2026/09/what-are-hfm-rebates-thumbnail.png"
  },{
    wpId:12635,locale:"en",slug:"what-is-backcom-exness-how-to-get-exness-rebate",group:"g061",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-backcom-exness.png"
  },{
    wpId:12693,locale:"en",slug:"what-is-backcom-forex-how-traders-get-fees-back",group:"g062",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-backcom-forex.png"
  },{
    wpId:12798,locale:"en",slug:"what-is-backcom-vantage",group:"g063",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-backcom-vantage.png"
  },{
    wpId:12720,locale:"en",slug:"what-is-backcom-xm-how-to-get-xm-rebate",group:"g064",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-backcom-xm.png"
  },{
    wpId:13785,locale:"en",slug:"what-is-cfd-trading",group:"g065",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-cfd-trading.png"
  },{
    wpId:13145,locale:"en",slug:"what-is-cpi-impact-on-forex-gold-crypto",group:"g066",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-cpi-impact-on-forex-gold-crypto.png"
  },{
    wpId:13577,locale:"en",slug:"what-is-fomc-meeting-schedule-2026",group:"g067",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-fomc-meeting-schedule-2026.png"
  },{
    wpId:12592,locale:"en",slug:"what-is-forex-rebate-how-to-calculate-cashback-per-lot",group:"g068",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-forex-rebate-calculate-per-lot.png"
  },{
    wpId:13815,locale:"en",slug:"what-is-forex-spread",group:"g069",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-spread-in-forex.png"
  },{
    wpId:13667,locale:"en",slug:"what-is-gdp-us-gdp-financial-markets",group:"g070",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-gdp-how-us-gdp-affects-financial-markets.png"
  },{
    wpId:13303,locale:"en",slug:"what-is-nonfarm-payrolls-how-to-read-nfp",group:"g071",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-nonfarm-payrolls-nfp.png"
  },{
    wpId:13616,locale:"en",slug:"what-is-pce-index-fed-prefers-over-cpi",group:"g072",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-pce-why-fed-prefers-pce-over-cpi.png"
  },{
    wpId:14129,locale:"en",slug:"what-is-scalping-strategies",group:"g073",ogImage:"https://backcom.io/wp-content/uploads/2026/09/scalping-strategies-reduce-costs-thumbnail.png"
  },{
    wpId:13595,locale:"en",slug:"what-is-the-fed-interest-rate-gold-usd",group:"g074",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-the-fed-interest-rate-gold-usd.png"
  },{
    wpId:13174,locale:"en",slug:"what-is-us-cpi-how-to-read-cpi-report",group:"g075",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-us-cpi.png"
  },{
    wpId:13222,locale:"en",slug:"what-is-us-ppi-how-ppi-affects-markets",group:"g076",ogImage:"https://backcom.io/wp-content/uploads/2026/08/what-is-us-ppi-and-market-impact.png"
  },{
    wpId:13702,locale:"en",slug:"xm-account-types",group:"g077",ogImage:"https://backcom.io/wp-content/uploads/2026/08/xm-account-types-comparison.png"
  },{
    wpId:15846,locale:"en",slug:"xm-blocked-access-dns-1-1-1-1-chrome",group:"g078",ogImage:"https://backcom.io/wp-content/uploads/2026/10/xm-blocked-access-dns-1-1-1-1-chrome.png"
  },{
    wpId:12746,locale:"en",slug:"xm-rebate-rates-calculation-payout-time",group:"g079",ogImage:"https://backcom.io/wp-content/uploads/2026/08/xm-rebates-rates-calculation-payout.png"
  },{
    wpId:14353,locale:"en",slug:"xm-trading-fees",group:"g080",ogImage:"https://backcom.io/wp-content/uploads/2026/09/xm-trading-fees.png"
  },{
    wpId:14645,locale:"ko",slug:"%ec%8a%a4%ec%ba%98%ed%95%91%ec%9d%b4%eb%9e%80-top-3-%ec%a0%84%eb%9e%b5",group:"g073",ogImage:"https://backcom.io/wp-content/uploads/2026/09/scalping-top-3-strategies-thumbnail-ko.png"
  },{
    wpId:14663,locale:"ko",slug:"exness-%ec%b0%a8%eb%8b%a8-dns-1-1-1-1-%ed%81%ac%eb%a1%ac-%ec%a0%91%ec%86%8d",group:"g005",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-exness-blocked-dns-1111-thumbnail-ko.png"
  },{
    wpId:14650,locale:"ko",slug:"ic-markets-%eb%a6%ac%eb%b7%b0-%ea%b7%9c%ec%a0%9c-%ec%88%98%ec%88%98%eb%a3%8c",group:"g042",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-ic-markets-reliable-review-thumbnail-ko.png"
  },{
    wpId:14746,locale:"ko",slug:"ultima-markets-%ea%b3%84%ec%a2%8c-%ec%a2%85%eb%a5%98-%eb%b9%84%ea%b5%90",group:"g081",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ultima-markets-account-types-thumbnail-ko.png"
  },{
    wpId:14661,locale:"ko",slug:"ultima-markets-%ec%88%98%ec%88%98%eb%a3%8c-%ec%8a%a4%ed%94%84%eb%a0%88%eb%93%9c-%ec%bb%a4%eb%af%b8%ec%85%98",group:"g054",ogImage:"https://backcom.io/wp-content/uploads/2026/09/ultima-markets-trading-fees-thumbnail-ko.png"
  },{
    wpId:14687,locale:"ko",slug:"ultima-markets-%ec%95%88%ec%a0%84%ec%84%b1-%ea%b7%9c%ec%a0%9c-%ec%82%ac%ea%b8%b0-%eb%a6%ac%eb%b7%b0",group:"g082",ogImage:"https://backcom.io/wp-content/uploads/2026/09/is-ultima-markets-trustworthy-thumbnail-ko.png"
  }]){
    let o=`${e.locale}|${_(e.slug)}`,t=M.get(o);
    if(t)throw Error(`blogRoutes: tr\xf9ng (locale, slug) = ${o} — wpId ${t.wpId} v\xe0 ${e.wpId}.`);
    M.set(o,e);
    let a=E.get(e.group);
    a?a.push(e):E.set(e.group,[e])
  }var P=e.i(86500),S=e.i(63091);
  let $="https://backcom.io/wp-content/uploads",F=`${$}/2026/09/gio-giao-dich-forex-backcom.jpg`,O=`${$}/2026/09/forex-market-hours-backcom.jpg`,q=`${$}/2026/08/tinh-lot-theo-quy-tac-1-phan-tram.jpg`,R=`${$}/2026/08/position-size-calculator-1-percent-rule.jpg`,A=`${$}/2026/08/lich-kinh-te-forex-hom-nay.jpg`,B=`${$}/2026/09/forex-candlestick-patterns-flashcards.jpg`,U=`${$}/2026/08/backcom-og-default.jpg`,D=[{
    id:"forex-sessions",placement:"tools",order:1,image:"forex-market-hours-sessions-clock",ogImages:{
      vi:F,en:O,ko:null
    },koContentFrom:"en",slugs:{
      vi:"gio-giao-dich-forex",en:"forex-market-hours",ko:f.KO_FULL?"forex-market-hours":"gio-giao-dich-forex"
    },seo:{
      vi:{
        title:"Giờ Giao Dịch Forex Hôm Nay: Đồng Hồ 4 Phiên Trực Tiếp",description:"Thị trường forex đang mở hay đóng? Đồng hồ trực tiếp 4 phiên Sydney, Tokyo, London, New York theo giờ của bạn, đếm ngược giờ mở cửa, tự đổi giờ mùa hè.",h1:"Giờ Giao Dịch Forex Hôm Nay: 4 Phiên Trực Tiếp"
      },en:{
        title:"Forex Market Hours: Is The Forex Market Open Right Now?",description:"Is the forex market open right now? Live clock for the Sydney, Tokyo, London and New York sessions in your time zone, with countdowns, overlaps and gold hours.",h1:"Forex Market Hours: Live Session Clock"
      },ko:null
    }
  },{
    id:"position-size-calculator",placement:"tools",order:2,image:"forex-position-size-calculator-lot-risk",ogImages:{
      vi:q,en:R,ko:null
    },koContentFrom:"en",slugs:{
      vi:"position-size-calculator",en:"position-size-calculator",ko:"position-size-calculator"
    },seo:{
      vi:{
        title:"Công Cụ Tính Lot Forex Và Vàng Theo Quy Tắc 1% Rủi Ro",description:"Nhập số dư, % rủi ro và điểm cắt lỗ để ra ngay số lot cho EURUSD, USDJPY, vàng XAUUSD và các cặp chính, kèm giá trị pip và mức lỗ khi chạm SL. Miễn phí.",h1:"Tính Khối Lượng Vào Lệnh — Quy Tắc 1%"
      },en:{
        title:"Position Size Calculator: Lot Size & Pip Risk (1% Rule)",description:"Free position size calculator: enter balance, risk % and stop loss to get the exact lot size, pip value and loss at stop for EURUSD, USDJPY, gold and majors.",h1:"Position Size Calculator — 1% Risk Rule"
      },ko:null
    }
  },{
    id:"economic-calendar",placement:"tools",order:3,image:"forex-economic-calendar-news-events",ogImages:{
      vi:A,en:"https://backcom.io/media/2026/11/forex-economic-calendar-today-utc-time.webp",ko:null
    },koContentFrom:"en",slugs:{
      vi:"economic-calendar",en:"economic-calendar",ko:"economic-calendar"
    },seo:{
      vi:{
        title:"Lịch Kinh Tế Hôm Nay Theo Giờ Việt Nam: NFP, CPI, FOMC",description:"Lịch kinh tế hôm nay và 30 ngày tới theo giờ Việt Nam: NFP, CPI, FOMC, GDP. Lọc theo tác động, đồng tiền; xem Thực tế so với Dự báo, đối chiếu giờ MT4.",h1:"Lịch Kinh Tế Forex Hôm Nay — Giờ Việt Nam"
      },en:{
        title:"Forex Economic Calendar Today: NFP, CPI And FOMC Times",description:"Today's forex economic calendar in your local time, 30 days back and ahead: NFP, CPI, FOMC, GDP. Filter by impact and currency, compare actual vs forecast.",h1:"Forex Economic Calendar Today — In Your Local Time"
      },ko:null
    }
  },{
    id:"candlestick-patterns",placement:"tools",order:4,image:"forex-candlestick-patterns-flashcards",ogImages:{
      vi:B,en:B,ko:null
    },koContentFrom:"en",slugs:{
      vi:"candlestick-patterns",en:"candlestick-patterns",ko:"candlestick-patterns"
    },seo:{
      vi:{
        title:"Mô Hình Nến Nhật: Cách Đọc 44 Mẫu Nến + 9 Mô Hình Giá",description:"Cách đọc 44 mô hình nến Nhật và 9 mô hình giá bằng flashcard: nến búa, pinbar, nhấn chìm, mẹ bồng con (Harami)… kèm biểu đồ ví dụ, điểm vào lệnh và cắt lỗ.",h1:"Mô Hình Nến Nhật — Cách Đọc 44 Mẫu Nến + 9 Mô Hình Giá (Flashcard)"
      },en:{
        title:"Candlestick Patterns Cheat Sheet: 44 Candles, 9 Charts",description:"Learn to read 44 Japanese candlestick patterns and 9 chart patterns with flashcards: example charts, entry, stop loss and take profit for each one.",h1:"Candlestick Patterns — 44 Candlestick & 9 Chart Pattern Flashcards"
      },ko:null
    }
  },{
    id:"rebate-comparison",placement:"root",order:6,image:"compare-forex-broker-rebates",ogImages:{
      vi:U,en:U,ko:null
    },koContentFrom:"vi",slugs:{
      vi:"so-sanh-hoan-phi-cac-san",en:"so-sanh-hoan-phi-cac-san",ko:"so-sanh-hoan-phi-cac-san"
    },seo:{
      vi:{
        title:"So Sánh Hoàn Phí Các Sàn Forex 2026 | Backcom.io",description:"So sánh mức hoàn phí tối đa mỗi lot của Exness, XM, HFM, Vantage, IC Markets, ECMarkets. Xem tần suất trả và chi phí thực sau hoàn trước khi chọn sàn.",h1:"So Sánh Hoàn Phí Các Sàn Forex 2026 — Mức Hoàn Mỗi Lot"
      },en:{
        title:"Forex Rebate Comparison 2026: Rebate Per Lot By Broker",description:"Compare forex broker rebates per lot — Exness, XM, HFM, Vantage, IC Markets and more — then check payout timing and real cost after rebate before choosing.",h1:"Forex Rebate Comparison 2026 — Rebates Per Lot By Broker"
      },ko:null
    }
  },{
    id:"fear-greed",placement:"tools",order:5,image:"crypto-fear-greed-index-gauge",ogImages:{
      vi:U,en:U,ko:null
    },koContentFrom:"en",slugs:{
      vi:"chi-so-so-hai-tham-lam",en:"fear-greed-index",ko:f.KO_FULL?"fear-greed-index":"chi-so-so-hai-tham-lam"
    },seo:{
      vi:{
        title:"Chỉ Số Sợ Hãi Và Tham Lam Crypto Hôm Nay (Fear & Greed)",description:"Chỉ số Sợ hãi và Tham lam (Fear & Greed) crypto hôm nay: đồng hồ 0–100 cập nhật mỗi ngày, so với hôm qua, 30 ngày trước và bảng lịch sử từ 2018.",h1:"Chỉ Số Sợ Hãi Và Tham Lam Crypto Hôm Nay"
      },en:{
        title:"Crypto Fear & Greed Index Today: Live Gauge & History",description:"See today's crypto Fear & Greed Index on a live 0–100 gauge, compare it with yesterday and 30 days ago, and check the yearly history since 2018.",h1:"Crypto Fear & Greed Index Today"
      },ko:null
    }
  },{
    id:"account-check",placement:"tools",order:7,image:null,ogImages:{
      vi:U,en:U,ko:null
    },koContentFrom:"en",slugs:{
      vi:"kiem-tra-tai-khoan",en:"account-checker",ko:f.KO_FULL?"account-checker":null
    },seo:{
      vi:{
        title:"Kiểm Tra Tài Khoản Exness, XM, Vantage, HFM Đã Về Backcom.io",description:"Nhập email, UID hoặc số tài khoản để kiểm tra miễn phí tài khoản Exness, XM, Vantage, HFM và sàn crypto đã nằm dưới mã đối tác Backcom.io chưa.",h1:"Kiểm Tra Tài Khoản Đã Về Backcom.io Chưa"
      },en:{
        title:"Rebate Account Checker — Exness, XM, Vantage, HFM & Crypto",description:"Enter your email, UID or account number to check for free whether your Exness, XM, Vantage, HFM or crypto exchange account is under the Backcom.io partner code.",h1:"Check If Your Account Is Under Backcom.io"
      },ko:null
    }
  }],H=S.ACCOUNT_CHECK_ON?D:D.filter(e=>"account-check"!==e.id);
  H.map(e=>[e.id,e]);
  let G=new Map;
  for(let e of H)for(let o of g.locales){
    let t=e.slugs[o];
    t&&G.set(`${o}|${e.placement}|${t}`,e)
  }H.filter(function(e){
    return"account-check"!==e.id
  });
  let K=[{
    vi:"chinh-sach-cookie",en:"cookie-policy",ko:f.KO_FULL?"cookie-policy":"chinh-sach-cookie"
  },{
    vi:"canh-bao-rui-ro",en:"risk-warning",ko:f.KO_FULL?"risk-warning":null
  },{
    vi:"brand-assets",en:"brand-assets",ko:f.KO_FULL?"brand-assets":null
  },{
    vi:"cong-dong",en:"community",ko:f.KO_FULL?"community":null
  },{
    vi:"exness-turbo",en:"exness-turbo",ko:f.KO_FULL?"exness-turbo":null
  },{
    vi:"lamboea",en:"lamboea",ko:f.KO_FULL?"lamboea":null
  },{
    vi:"dang-ky-hoan-phi",en:"rebate-signup",ko:f.KO_FULL?"rebate-signup":null
  },{
    vi:"dang-ky-hoan-phi-giao-dich-thanh-cong",en:"rebate-signup-success",ko:f.KO_FULL?"rebate-signup-success":null
  },{
    vi:"chuong-trinh-gioi-thieu",en:"refer-a-friend",ko:f.KO_FULL?"refer-a-friend":null
  }];
  function z(e){
    let o={
    };
    for(let t of g.locales){
      let a=function(e,o){
        let t=e.slugs[o];
        return t?"tools"===e.placement?`/tools/${t}`:`/${t}`:null
      }(e,t);
      o[t]=null===a?null:`/${t}${a}`
    }return o
  }let V=["en","vi","ko"];
  function X({
    locale:e,name:t,target:a,isCurrent:n,plain:i,compact:c=!1
  }){
    let l=c?"rounded-lg px-2 py-1":"flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm",s=c?t:(0,o.jsxs)(o.Fragment,{
      children:[(0,o.jsx)(Q,{
        locale:e
      }),t]
    });
    return a&&i?(0,o.jsx)("a",{
      href:a,lang:e,...n?{
      }:{
        hrefLang:e
      },...n?{
        "aria-current":"page"
      }:{
      },className:n?`${l} bg-accent-soft font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`:`${l} text-ink-4 transition-colors hover:bg-surface-3 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`,children:s
    }):n&&a?(0,o.jsx)(p,{
      href:W(a),locale:(0,g.legacyBase)(e),lang:e,"aria-current":"page",prefetch:!1,className:`${l} bg-accent-soft font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`,children:s
    }):n?(0,o.jsx)("span",{
      "aria-current":"true",className:`${l} bg-accent-soft font-medium text-accent`,lang:e,children:s
    }):a?(0,o.jsx)(p,{
      href:W(a),locale:(0,g.legacyBase)(e),lang:e,prefetch:!1,className:`${l} text-ink-4 transition-colors hover:bg-surface-3 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`,children:s
    }):(0,o.jsx)("span",{
      className:`${l} text-ink-dim`,lang:e,title:t,children:s
    })
  }function W(e){
    for(let o of g.routedLocales){
      if(e===`/${o}`)return"/";
      if(e.startsWith(`/${o}/`))return e.slice(o.length+1)
    }return e
  }let J=["fr","id","th","ja","ms","ar","pt","uz","hi","ur","bn","am"];
  function Q({
    locale:e
  }){
    return(0,g.isExpansionLocale)(e)&&!J.includes(e)?(0,o.jsx)("span",{
      "aria-hidden":!0,className:"inline-grid h-3 w-4 shrink-0 place-items-center rounded-[2px] bg-surface-3 text-[7px] leading-none font-bold tracking-tight text-ink-2 ring-1 ring-hairline",children:k.EXPANSION[e].badge
    }):(0,o.jsx)("span",{
      "aria-hidden":!0,className:"inline-block h-3 w-4 shrink-0 rounded-[2px] bg-cover bg-center ring-1 ring-hairline",style:{
        backgroundImage:`url(/brand/lang/${e}.svg)`
      }
    })
  }e.s(["LocaleSwitcher",0,function({
    current:e,localeNames:a,label:n,variant:i="menu",className:c
  }){
    var l,s,r;
    let u,p=d(),h=(0,g.legacyBase)(e),m=(0,k.xBlogEnRest)(e,p||"/"),b=(0,k.isUnknownXAppPost)(e,p||"/"),x=b?(l=e,(u=p||"/").startsWith("/")||(u=`/${u}`),u.length>1&&(u=u.replace(/\/+$/,"")),"/"===u?`/${l}`:`/${l}${u}`):null,L=(s=h,r=function(e,o){
      let t,a=(!o.startsWith("/")?"/"+o:o.length>1?o.replace(/\/+$/,""):o).replace(RegExp(`^/${P.APP_NEW_SEGMENT}(?=/[^/]+$)`),""),n=/^\/tools\/([^/]+)$/.exec(a);
      if(n?.[1]){
        let o=(c=n[1],G.get(`${e}|tools|${c}`));
        if(o)return z(o)
      }let i=/^\/([^/]+)$/.exec(a);
      if(i?.[1]){
        let o=(l=i[1],G.get(`${e}|root|${l}`));
        if(o)return z(o)
      }if(i?.[1]){
        let o=(s=i[1],M.get(`${e}|${_(s)}`));
        if(o){
          var c,l,s,r;
          let e={
          };
          for(let o of g.locales)e[o]=null;
          for(let t of(r=o.group,E.get(r)??[]))e[t.locale]=`/${t.locale}/${t.slug}`;
          return e
        }
      }if(i?.[1]){
        let o=i[1];
        try{
          o=decodeURIComponent(o)
        }catch{
        }let t=I[`/${e}/${o}`.toLowerCase()];
        if(t)return{
          vi:t[0],en:t[1],ko:t[2]
        }
      }if(i?.[1]){
        let o=K.find(o=>o[e]===i[1]);
        if(o){
          let e={
          };
          for(let t of g.locales)e[t]=null===o[t]?null:`/${t}/${o[t]}`;
          return e
        }
      }let u=/^\/lamboea\/([^/]+)$/.exec(a);
      if(u?.[1])return{
        vi:`/vi${a}`,en:`/en${a}`,ko:f.KO_FULL?`/ko${a}`:null
      };
      let p=/^\/author\/([^/]+)(?:\/page\/(\d+))?$/.exec(a);
      if(p?.[1]&&(t=p[1],C.includes(t))){
        let o=p[1],t={
        };
        for(let n of g.locales)t[n]=N(n)?n===e?`/${n}${a}`:function(e,o,t=1){
          return t>1?`/${e}/author/${o}/page/${t}`:`/${e}/author/${o}`
        }(n,o):null;
        return t
      }if((0,j.taxonomyOn)()){
        let o=(0,j.taxonomyPair)(`/${e}${a}`);
        if(o)return{
          vi:o[0],en:o[1],ko:o[2]
        }
      }let h=/^\/blog\/([^/]+)$/.exec(a);
      if(h?.[1]){
        let o=T[`/${e}/blog/${h[1]}`];
        if(o)return{
          vi:o[0],en:o[1],ko:o[2]
        }
      }if(i?.[1]&&!P.STATIC_ROOT_SEGMENTS.has(i[1])){
        let o={
          vi:null,en:null,ko:null
        };
        return o[e]=`/${e}${a}`,o
      }let d={
      };
      for(let e of g.locales)d[e]=`/${e}${"/"===a?"":a}`;
      return d
    }(h,m??(p||"/")),"ko"!==s&&null!==r.ko&&(0,f.isRetiredKoUrl)(r.ko)?{
      ...r,ko:null
    }:r),S=b?{
    }:{
      ...L,...(0,k.expansionPathsFor)(L.en)
    },$=function(e,o,a){
      let[n,i]=(0,t.useState)({
        key:"",map:{
        }
      }),c=a?.locale,l=a?.path,s=c?`${e}|${o??""}|${c}|${l??""}`:`${e}|${o??""}`;
      return(0,t.useEffect)(()=>{
        if(!o&&!c)return;
        let t=()=>{
          let t=[...document.head.querySelectorAll('link[rel="alternate"][hreflang]')].map(e=>({
            hreflang:e.getAttribute("hreflang")??"",href:e.getAttribute("href")??""
          })),a=c&&l?y(t,e,o??"",{
            locale:c,path:l
          }):y(t,e,o??"");
          i(e=>e.key===s&&JSON.stringify(e.map)===JSON.stringify(a)?e:{
            key:s,map:a
          })
        };
        t();
        let a=new MutationObserver(t);
        return a.observe(document.head,{
          childList:!0,subtree:!0,attributes:!0,attributeFilter:["href","hreflang"]
        }),()=>a.disconnect()
      },[e,o,s,c,l]),n.key===s?n.map:{
      }
    }(h,b?null:(0,g.isExpansionLocale)(e)?m?L.en:null:L[h],x?{
      locale:e,path:x
    }:void 0),F=e=>V.includes(e)?V.indexOf(e):V.length,O=[...[...g.locales].sort((e,o)=>F(e)-F(o)).map(o=>({
      locale:o,name:a[o]??o,target:function(e){
        let o;
        return null===e?null:v[o=(e.length>1?e.replace(/\/+$/,""):e).toLowerCase()]??w[o]??null??e
      }(S[o]??$[o]??null),isCurrent:o===e,plain:(0,g.isExpansionLocale)(e)
    })),...g.EXPANSION_ENABLED.filter(o=>o===e||!!S[o]).map(o=>({
      locale:o,name:a[o]??k.EXPANSION[o].name,target:S[o]??(x&&o===e?x:null),isCurrent:o===e,plain:!0
    }))],q=O.length>4;
    return"inline"===i?(0,o.jsx)("nav",{
      "aria-label":n,className:"flex flex-wrap items-center gap-1 text-xs",children:O.map(e=>(0,o.jsx)(X,{
        ...e,compact:!0
      },e.locale))
    }):(0,o.jsxs)("details",{
      "data-bcnav":!0,className:`group relative${void 0===c?"":` ${
        c
      }`}`,children:[(0,o.jsxs)("summary",{
        "aria-label":`${n}: ${a[e]}`,className:"flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-hairline px-2.5 text-xs font-medium text-ink-3 transition-colors hover:border-accent-edge hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden",children:[(0,o.jsx)(Q,{
          locale:e
        }),(0,o.jsx)("span",{
          className:"hidden sm:inline lg:hidden xl:inline",children:a[e]
        }),(0,o.jsx)("svg",{
          "aria-hidden":!0,viewBox:"0 0 16 16",width:"12",height:"12",className:"shrink-0 text-ink-dim transition-transform group-open:rotate-180 motion-reduce:transition-none",fill:"none",stroke:"currentColor",strokeWidth:"2",strokeLinecap:"round",strokeLinejoin:"round",children:(0,o.jsx)("path",{
            d:"M4 6l4 4 4-4"
          })
        })]
      }),(0,o.jsx)("ul",{
        className:q?"z-50 mt-1 grid grid-cols-2 gap-0.5 rounded-xl border border-hairline bg-surface-2 p-1.5 shadow-2xl shadow-shade/60 max-sm:fixed max-sm:inset-x-3 sm:absolute sm:top-full sm:right-0 sm:w-[33rem] sm:grid-cols-3 [&_a]:whitespace-nowrap":"absolute top-full right-0 z-50 mt-1 w-40 rounded-xl border border-hairline bg-surface-2 p-1 shadow-2xl shadow-shade/60",children:O.map(e=>(0,o.jsx)("li",{
          children:(0,o.jsx)(X,{
            ...e
          })
        },e.locale))
      })]
    })
  }],28876)
},59102,e=>{
  "use strict";
  var o=e.i(43476),t=e.i(71645);
  e.s(["SupportToggle",0,function({
    label:e,closeLabel:a
  }){
    let[n,i]=(0,t.useState)(!1),c=(0,t.useRef)(null);
    return(0,t.useEffect)(()=>{
      let e=c.current?.closest(".bc-support");
      if(!e||(e.toggleAttribute("data-open",n),!n))return;
      let o=o=>{
        e.contains(o.target)||i(!1)
      },t=e=>{
        "Escape"===e.key&&(i(!1),c.current?.focus())
      };
      return document.addEventListener("pointerdown",o),document.addEventListener("keydown",t),()=>{
        document.removeEventListener("pointerdown",o),document.removeEventListener("keydown",t)
      }
    },[n]),(0,o.jsx)("button",{
      ref:c,type:"button","aria-expanded":n,"aria-controls":"bc-support-links","aria-label":n?a:e,title:n?a:e,onClick:()=>i(e=>!e),className:"bc-glass pointer-events-auto relative flex size-11 items-center justify-center rounded-full border border-edge text-accent shadow-lg shadow-shade-glow transition-colors active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:hidden",children:n?(0,o.jsx)("svg",{
        "aria-hidden":!0,viewBox:"0 0 24 24",width:"18",height:"18",fill:"none",stroke:"currentColor",strokeWidth:"2.2",strokeLinecap:"round",children:(0,o.jsx)("path",{
          d:"M6 6l12 12M18 6 6 18"
        })
      }):(0,o.jsxs)(o.Fragment,{
        children:[(0,o.jsxs)("svg",{
          "aria-hidden":!0,viewBox:"0 0 24 24",width:"21",height:"21",fill:"none",stroke:"currentColor",strokeWidth:"1.9",strokeLinecap:"round",strokeLinejoin:"round",children:[(0,o.jsx)("path",{
            d:"M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1.1-3.3A7.9 7.9 0 0 1 4 12Z"
          }),(0,o.jsx)("path",{
            d:"M8.5 11h.01M12 11h.01M15.5 11h.01",strokeWidth:"2.6"
          })]
        }),(0,o.jsx)("span",{
          "aria-hidden":!0,className:"absolute top-1.5 right-1.5 size-2.5 rounded-full bg-accent ring-2 ring-page"
        })]
      })
    })
  }])
},2790,e=>{
  "use strict";
  var o=e.i(43476);
  e.s(["ThemeToggle",0,function({
    label:e,className:t=""
  }){
    return(0,o.jsxs)("button",{
      type:"button","aria-label":e,title:e,onClick:()=>{
        let e=document.documentElement,o="light"===e.getAttribute("data-theme")?"dark":"light";
        e.setAttribute("data-theme",o);
        try{
          localStorage.setItem("bc-theme",o)
        }catch{
        }let t=document.querySelector('meta[name="theme-color"]');
        t&&t.setAttribute("content","light"===o?"#eff1ea":"#08090b")
      },className:`bc-press flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${t}`,children:[(0,o.jsxs)("svg",{
        "aria-hidden":!0,className:"bc-theme-sun",viewBox:"0 0 20 20",width:"17",height:"17",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",children:[(0,o.jsx)("circle",{
          cx:"10",cy:"10",r:"3.6"
        }),(0,o.jsx)("path",{
          d:"M10 1.8v1.7M10 16.5v1.7M1.8 10h1.7M16.5 10h1.7M4.4 4.4l1.2 1.2M14.4 14.4l1.2 1.2M15.6 4.4l-1.2 1.2M5.6 14.4l-1.2 1.2"
        })]
      }),(0,o.jsx)("svg",{
        "aria-hidden":!0,className:"bc-theme-moon",viewBox:"0 0 20 20",width:"17",height:"17",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round",children:(0,o.jsx)("path",{
          d:"M16.2 12.6A6.9 6.9 0 0 1 7.4 3.8a6.9 6.9 0 1 0 8.8 8.8Z"
        })
      })]
    })
  }],2790)
},91785,e=>{
  "use strict";
  var o=e.i(71645);
  e.s(["MenuBehaviour",0,function(){
    return(0,o.useEffect)(()=>{
      function e(){
        return Array.from(document.querySelectorAll("details[data-bcnav][open]"))
      }function o(o){
        if("Escape"!==o.key)return;
        let t=e();
        if(0===t.length)return;
        for(let e of t)e.open=!1;
        let a=document.activeElement,n=(a instanceof HTMLElement?a.closest("details[data-bcnav]"):null)??t[t.length-1];
        n?.querySelector("summary")?.focus()
      }function t(o){
        let t=o.target;
        if(t instanceof Node)for(let o of e()){
          if(o.contains(t))continue;
          let e=o.parentElement?.closest("details[data-bcnav][open]");
          e&&e.contains(t)||(o.open=!1)
        }
      }function a(o){
        let t=o.target;
        if(t instanceof HTMLDetailsElement&&t.open&&t.hasAttribute("data-bcnav"))for(let o of e())o===t||o.contains(t)||t.contains(o)||(o.open=!1)
      }let n=window.matchMedia("(hover: hover) and (pointer: fine)"),i=0;
      function c(e){
        if(!n.matches||!(e.target instanceof Element))return;
        let o=e.target.closest("details[data-bcnav-bar]");
        o&&(window.clearTimeout(i),o.open||(o.open=!0))
      }function l(e){
        if(!n.matches||!(e.target instanceof Element))return;
        let o=e.target.closest("details[data-bcnav-bar]");
        if(!o)return;
        let t=e.relatedTarget;
        t instanceof Node&&o.contains(t)||(window.clearTimeout(i),i=window.setTimeout(()=>{
          o.matches(":hover")||o.contains(document.activeElement)||(o.open=!1)
        },180))
      }let s=0;
      function r(e){
        if(!(e.target instanceof Element))return;
        let o=e.target.closest("[data-sub]"),t=o?.closest(".bc-mega");
        if(!o||!t||!o.dataset.sub||t.dataset.active===o.dataset.sub)return;
        let a=()=>{
          ("focusin"===e.type||o.matches(":hover"))&&(t.dataset.active=o.dataset.sub)
        };
        window.clearTimeout(s),"focusin"!==e.type&&t.dataset.active?s=window.setTimeout(a,150):a()
      }return document.addEventListener("mouseover",r),document.addEventListener("focusin",r),document.addEventListener("mouseover",c),document.addEventListener("mouseout",l),document.addEventListener("keydown",o),document.addEventListener("pointerdown",t),document.addEventListener("toggle",a,!0),()=>{
        document.removeEventListener("keydown",o),document.removeEventListener("mouseover",r),document.removeEventListener("focusin",r),window.clearTimeout(s),document.removeEventListener("mouseover",c),document.removeEventListener("mouseout",l),window.clearTimeout(i),document.removeEventListener("pointerdown",t),document.removeEventListener("toggle",a,!0)
      }
    },[]),null
  }])
},75696,e=>{
  "use strict";
  var o=e.i(61745),t=e.i(43476);
  e.s(["default",0,function({
    locale:e,...a
  }){
    if(!e)throw Error(void 0);
    return(0,t.jsx)(o.IntlProvider,{
      locale:e,...a
    })
  }])
},90317,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  });
  var a={
    bindSnapshot:function(){
      return r
    },createAsyncLocalStorage:function(){
      return s
    },createSnapshot:function(){
      return g
    }
  };
  for(var n in a)Object.defineProperty(t,n,{
    enumerable:!0,get:a[n]
  });
  let i=Object.defineProperty(Error("Invariant: AsyncLocalStorage accessed in runtime where it is not available"),"__NEXT_ERROR_CODE",{
    value:"E504",enumerable:!1,configurable:!0
  });
  class c{
    disable(){
      throw i
    }getStore(){
    }run(){
      throw i
    }exit(){
      throw i
    }enterWith(){
      throw i
    }static bind(e){
      return e
    }
  }let l="u">typeof globalThis&&globalThis.AsyncLocalStorage;
  function s(){
    return l?new l:new c
  }function r(e){
    return l?l.bind(e):c.bind(e)
  }function g(){
    return l?l.snapshot():function(e,...o){
      return e(...o)
    }
  }
},42344,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"workAsyncStorageInstance",{
    enumerable:!0,get:function(){
      return a
    }
  });
  let a=(0,e.r(90317).createAsyncLocalStorage)()
},63599,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"workAsyncStorage",{
    enumerable:!0,get:function(){
      return a.workAsyncStorageInstance
    }
  });
  let a=e.r(42344)
},9885,(e,o,t)=>{
  "use strict";
  function a(e){
    return e.split("/").map(e=>encodeURIComponent(e)).join("/")
  }Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"encodeURIPath",{
    enumerable:!0,get:function(){
      return a
    }
  })
},67585,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"BailoutToCSR",{
    enumerable:!0,get:function(){
      return n
    }
  });
  let a=e.r(32061);
  function n({
    reason:e,children:o
  }){
    if("u"<typeof window)throw Object.defineProperty(new a.BailoutToCSRError(e),"__NEXT_ERROR_CODE",{
      value:"E394",enumerable:!1,configurable:!0
    });
    return o
  }
},52157,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"PreloadChunks",{
    enumerable:!0,get:function(){
      return s
    }
  });
  let a=e.r(43476),n=e.r(74080),i=e.r(63599),c=e.r(9885),l=e.r(43369);
  function s({
    moduleIds:e
  }){
    if("u">typeof window)return null;
    let o=i.workAsyncStorage.getStore();
    if(void 0===o)return null;
    let t=[];
    if(o.reactLoadableManifest&&e){
      let a=o.reactLoadableManifest;
      for(let o of e){
        if(!a[o])continue;
        let e=a[o].files;
        t.push(...e)
      }
    }if(0===t.length)return null;
    let r=(0,l.getAssetTokenQuery)();
    return(0,a.jsx)(a.Fragment,{
      children:t.map(e=>{
        let t=`${o.assetPrefix}/_next/${(0,c.encodeURIPath)(e)}${r}`;
        return e.endsWith(".css")?(0,a.jsx)("link",{
          precedence:"dynamic",href:t,rel:"stylesheet",as:"style",nonce:o.nonce
        },e):((0,n.preload)(t,{
          as:"script",fetchPriority:"low",nonce:o.nonce
        }),null)
      })
    })
  }
},69093,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"default",{
    enumerable:!0,get:function(){
      return r
    }
  });
  let a=e.r(43476),n=e.r(71645),i=e.r(67585),c=e.r(52157);
  function l(e){
    return{
      default:e&&"default"in e?e.default:e
    }
  }let s={
    loader:()=>Promise.resolve(l(()=>null)),loading:null,ssr:!0
  },r=function(e){
    let o={
      ...s,...e
    },t=(0,n.lazy)(()=>o.loader().then(l)),r=o.loading;
    function g(e){
      let l=r?(0,a.jsx)(r,{
        isLoading:!0,pastDelay:!0,error:null
      }):null,s=!o.ssr||!!o.loading,g=s?n.Suspense:n.Fragment,u=o.ssr?(0,a.jsxs)(a.Fragment,{
        children:["u"<typeof window?(0,a.jsx)(c.PreloadChunks,{
          moduleIds:o.modules
        }):null,(0,a.jsx)(t,{
          ...e
        })]
      }):(0,a.jsx)(i.BailoutToCSR,{
        reason:"next/dynamic",children:(0,a.jsx)(t,{
          ...e
        })
      });
      return(0,a.jsx)(g,{
        ...s?{
          fallback:l
        }:{
        },children:u
      })
    }return g.displayName="LoadableComponent",g
  }
},70703,(e,o,t)=>{
  "use strict";
  Object.defineProperty(t,"__esModule",{
    value:!0
  }),Object.defineProperty(t,"default",{
    enumerable:!0,get:function(){
      return n
    }
  });
  let a=e.r(55682)._(e.r(69093));
  function n(e,o){
    let t={
    };
    "function"==typeof e&&(t.loader=e);
    let n={
      ...t,...o
    };
    return(0,a.default)({
      ...n,modules:n.loadableGenerated?.modules
    })
  }("function"==typeof t.default||"object"==typeof t.default&&null!==t.default)&&void 0===t.default.__esModule&&(Object.defineProperty(t.default,"__esModule",{
    value:!0
  }),Object.assign(t.default,t),o.exports=t.default)
},18566,(e,o,t)=>{
  o.exports=e.r(76562)
}]);
