// PAL_APP=parent|attend|place 로 윈도우 설치 파일(EXE)을 만들어요.  예) PAL_APP=attend APP_VERSION=1.0.7 npx electron-builder --win nsis --config electron-builder.config.cjs
//  · APP_VERSION: 설치 파일 · 자동 업데이트 버전 (워크플로가 1.0.<실행 번호> 로 넣어요. 숫자가 커져야 "새 버전"으로 봐요)
//  · 자동 업데이트: 앱이 https://www.ramalok.kr/api/app-update/<parent|attend>/latest.yml 을 확인해요 (lib/app-update-core.js)
const pkg = require('./package.json');
const kind = ['attend', 'place'].includes(process.env.PAL_APP) ? process.env.PAL_APP : 'parent';
const version = /^\d+\.\d+\.\d+$/.test(process.env.APP_VERSION || '') ? process.env.APP_VERSION : pkg.version;
const P = {
  parent: { id: 'kr.ramalok.palparents.desktop', product: 'PALParents', title: 'PAL edu 패런츠', exe: 'PAL-parents-setup', guid: 'b7d2a6a4-6f4c-4a0e-9c1b-5e0d1f3a7c01' },
  attend: { id: 'kr.ramalok.palattend.desktop', product: 'PALAttend', title: 'PALAttend 출결', exe: 'PAL-attend-setup', guid: 'c3e1f8b2-2d7a-4b95-8a64-1a9e5d6b4f02' },
  place: { id: 'kr.ramalok.palplace.desktop', product: 'PALPlace', title: 'PAL플레이스', exe: 'PAL-place-setup', guid: 'e5a9c3d7-8b1f-4c26-9d40-7f3b2a1c6e03' },
}[kind];
const icon = `build/icon-${kind}.ico`;
module.exports = {
  appId: P.id, productName: P.product, copyright: 'PAL',
  directories: { output: 'dist/' + kind, buildResources: 'build' },
  files: ['main.js', 'preload.js', 'package.json', 'build/icon-*.png'],
  extraMetadata: { palApp: kind, version, name: P.product.toLowerCase() }, // name 은 설치 폴더 · 앱 데이터 폴더 이름에 써요
  publish: [{ provider: 'generic', url: `https://www.ramalok.kr/api/app-update/${kind}` }],
  win: { icon, target: [{ target: 'nsis', arch: ['x64'] }], artifactName: P.exe + '-${version}.${ext}', legalTrademarks: 'PAL' },
  nsis: {
    oneClick: true, // 마법사(폴더 · 사용자 고르기) 없이 한 번에 설치하고 바로 실행해요
    perMachine: false, runAfterFinish: true, guid: P.guid,
    installerIcon: icon, uninstallerIcon: icon, installerHeaderIcon: icon,
    createDesktopShortcut: 'always', createStartMenuShortcut: true, shortcutName: P.title, uninstallDisplayName: P.title,
    deleteAppDataOnUninstall: false, installerLanguages: ['ko_KR'], language: '1042', displayLanguageSelector: false,
  },
};
