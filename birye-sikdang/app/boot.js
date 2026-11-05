// PAL 비례식당 부팅: vinext(RSC) 런타임 없이 React 로 바로 마운트합니다.
// (하위 경로 /birye-sikdang/ 에서도 경로 충돌이 없도록 하기 위해서예요.)
//
// 주소 파라미터 (폴란드 퀴즈처럼 홈페이지 주소 뒤에 붙여 씁니다)
//   ?view=teacher | weeding | house | extra-practice   (원래 앱이 지원하는 값)
//   ?teacher  ?weeding  ?house  ?practice              (짧은 별칭)
//   ?tab=restaurant | recipes | wardrobe | ranking | weeding | house     해당 메뉴를 바로 열기
//   ?code=학급코드  (또는 ?class=)                      학생 입장 창을 열고 학급 코드를 채워 둠
//   ?admin                                              교사 메뉴 → "최종 관리자 현황" 바로 열기
//   ?teacherPlay=학급ID                                 교사 셰프로 플레이 (원래 앱 기능)
import { i as getReact, t as getReactDomClient } from "./chunks/framework-D_rUT4EX.js";
import Page from "./chunks/page-8qK6bXju.js";

const React = getReact();
const { createRoot } = getReactDomClient();
const root = document.getElementById("root");

function fail(err) {
  console.error(err);
  root.innerHTML =
    '<div class="boot-loading" role="alert"><b>화면을 불러오지 못했어요</b>' +
    "<span>잠시 후 다시 시도해 주세요.</span>" +
    '<button onclick="location.reload()" style="padding:10px 18px;border-radius:12px;border:2px solid #5b43a3;background:#fff;font:inherit">다시 불러오기</button></div>';
}

// ---- 주소 파라미터 해석 -------------------------------------------------
const TABS = ["kitchen", "restaurant", "recipes", "wardrobe", "ranking", "weeding", "house"]; // 메뉴 버튼 순서
const params = new URLSearchParams(location.search);
const wants = { tab: params.get("tab"), code: params.get("code") || params.get("class"), admin: params.has("admin") };

(function normalize() {
  const p = new URLSearchParams(location.search);
  const viewAlias = { teacher: "teacher", weeding: "weeding", house: "house", practice: "extra-practice", admin: "teacher" };
  let changed = false;
  for (const [k, v] of Object.entries(viewAlias)) {
    if (!p.has(k)) continue;
    if (!p.get("view")) p.set("view", v);
    p.delete(k);
    changed = true;
  }
  if (changed) history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p.toString() : "") + location.hash);
})();

function waitFor(find, ms = 20000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    (function tick() {
      const el = find();
      if (el) return resolve(el);
      if (Date.now() - t0 > ms) return resolve(null);
      setTimeout(tick, 150);
    })();
  });
}
function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function afterMount() {
  if (wants.tab && TABS.includes(wants.tab)) {
    const btn = await waitFor(() => document.querySelectorAll("header nav button")[TABS.indexOf(wants.tab)]);
    if (btn) btn.click();
  }
  if (wants.code) {
    const open = await waitFor(() => document.querySelector(".account-button"));
    if (open) open.click();
    const input = await waitFor(() => document.querySelector(".login-form input"));
    if (input) { setInputValue(input, String(wants.code).slice(0, 16)); const next = document.querySelectorAll(".login-form input")[1]; if (next) next.focus(); }
  }
  if (wants.admin) {
    const btn = await waitFor(() => [...document.querySelectorAll("button")].find((b) => /최종 관리자 현황/.test(b.textContent)));
    if (btn) btn.click();
  }
}

// 테마(색·아이콘)가 정해진 뒤 화면을 그립니다 (app/theme.js, 설정은 app/css/birye.css 맨 위)
Promise.resolve(window.__birye_theme).catch(() => null).then(() => {
  try {
    createRoot(root, { onUncaughtError: fail }).render(React.createElement(Page));
    if (wants.tab || wants.code || wants.admin) afterMount();
  } catch (e) {
    fail(e);
  }
});
